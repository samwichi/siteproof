// UC5: the supplier sees the deliveries assigned to its company and updates their status step by step:
// SCHEDULED -> PREPARING -> IN_TRANSIT -> DELIVERED.
// A supplier only sees the deliveries of its own company (d.org_id = the company of the logged-in user).
// Rules: one step forward at a time (no skipping, no going back); the supplier cannot set INSPECTED or COMPLETED
// (the inspector and the contractor do that). The button sends the status that the user saw ("from"), so a double click
// or a change made meanwhile cannot move the delivery two steps.
const express = require('express');
const { fail, sqlMessage } = require('../lib/respond');
const { readList } = require('../lib/listing');
const notify = require('../lib/notify');
const { inTransaction } = require('../lib/transaction');
const events = require('../lib/events');
const app = express.Router();

const db = () => app.connection.promise();

const BADGES = {
    SCHEDULED: 'secondary', PREPARING: 'info', IN_TRANSIT: 'primary',
    DELIVERED: 'warning', INSPECTED: 'dark', COMPLETED: 'success'
};

const NEXT = { SCHEDULED: 'PREPARING', PREPARING: 'IN_TRANSIT', IN_TRANSIT: 'DELIVERED' };
// 按鈕文字在 locales 的 assigned.next.<目前狀態> / The button texts are assigned.next.<current status> in the locales
// One delivery as the supplier sees it. The caller adds the rest of the WHERE condition and the ORDER BY.
const SELECT_ASSIGNED = `
    SELECT d.delivery_id                               AS ID,
           c.org_name                                  AS contractor,
           p.project_name                              AS project,
           m.material_name                             AS material,
           m.unit                                      AS unit,
           CAST(d.ordered_quantity AS DOUBLE)          AS quantity,
           DATE_FORMAT(d.slot_start, '%Y-%m-%d %H:%i') AS slotStart,
           IF(DATE(d.slot_end) = DATE(d.slot_start),
              DATE_FORMAT(d.slot_end, '%H:%i'),
              DATE_FORMAT(d.slot_end, '%Y-%m-%d %H:%i')) AS slotEnd,
           d.status                                    AS status,
           d.declined_at                               AS declinedAt,
           d.decline_reason                            AS declineReason,
           (SELECT COUNT(*) FROM delivery_document x WHERE x.delivery_id = d.delivery_id) AS documents
    FROM delivery d
    JOIN project p      ON p.project_id = d.project_id
    JOIN organization c ON c.org_id = p.org_id
    JOIN material m     ON m.material_id = d.material_id
    WHERE d.org_id = ?`;

// Add the values that the template needs (Handlebars cannot compare values, so we do it here).
function prepare(row) {
    row.badge = BADGES[row.status];
    row.isDeclined = Boolean(row.declinedAt);
    row.nextStatus = row.isDeclined ? undefined : NEXT[row.status];      // undefined when the supplier has nothing (more) to do
    row.canDecline = (row.status === 'SCHEDULED' && !row.isDeclined);
    return row;
}

async function findAssigned(id, orgId) {
    const [rows] = await db().execute(SELECT_ASSIGNED + ' AND d.delivery_id = ?', [orgId, id]);
    return rows.length === 1 ? prepare(rows[0]) : null;
}

// Search, status filter and sorting of the list (see lib/listing.js).
const LIST = {
    search: ['CAST(d.delivery_id AS CHAR)', 'c.org_name', 'p.project_name', 'm.material_name'],
    statuses: Object.keys(BADGES),
    statusColumn: 'd.status',
    sorts: {
        ID: 'd.delivery_id', contractor: 'c.org_name', material: 'm.material_name', quantity: 'd.ordered_quantity',
        slot: 'd.slot_start', documents: 'documents', status: "FIELD(d.status, 'SCHEDULED', 'PREPARING', 'IN_TRANSIT', 'DELIVERED', 'INSPECTED', 'COMPLETED')"
    },
    tieBreak: 'd.delivery_id DESC',
    // the deliveries that still need work first, the nearest time slot first
    defaultOrder: "d.status IN ('INSPECTED', 'COMPLETED'), d.slot_start, d.delivery_id"
};

// ---------- R: list ----------
app.get('/', async (req, res) => {
    res.render('assigned/index', await readList(db(), req, LIST, SELECT_ASSIGNED, [req.user.orgId], prepare));
});

// ---------- U: move the delivery one step forward ----------
app.put('/:id', async (req, res) => {
    const id = req.params.id;
    const orgId = req.user.orgId;
    const from = req.body.from;

    const to = NEXT[from];
    if (!to) return fail(res, req.t('msg.assigned.cannotChange'));

    const row = await findAssigned(id, orgId);
    if (!row) return fail(res, req.t('msg.delivery.notFound'), 404);
    if (row.isDeclined) return fail(res, req.t('msg.assigned.declinedFirst', { id: id }), 409);

    try {
        // The condition status = from makes sure that the delivery is still in the status that the user saw.
        // The new status and its line in the history are saved together.
        const result = await inTransaction(db(), async conn => {
            const [r] = await conn.execute(
                'UPDATE delivery SET status = ? WHERE delivery_id = ? AND org_id = ? AND status = ? AND declined_at IS NULL',
                [to, id, orgId, from]);
            if (r.affectedRows === 1) await events.record(conn, id, to, req.user.id);
            return r;
        });

        const fresh = await findAssigned(id, orgId);
        if (result.affectedRows === 0) {
            // The status was already different: show the row as it is now, with a warning, instead of changing anything.
            return res.render('assigned/rowToast', Object.assign(fresh, {
                // 狀態用使用者的語言 / The status in the language of the user
                message: req.t('msg.assigned.changedMeanwhile', { id: id, status: req.label(fresh.status) }),
                kind: 'warning'
            }));
        }
        const about = await notify.aboutDelivery(db(), id);
        const words = { PREPARING: 'is being prepared', IN_TRANSIT: 'is on the way', DELIVERED: 'has arrived at the site' };
        await notify.toCompany(db(), about.contractorId, 'CONTRACTOR_PM',
            'Delivery #' + id + ' (' + about.material + ', ' + about.supplier + ') ' + words[to] + '.', notify.pages.contractor(id), req.user.id);
        if (to === 'DELIVERED') {
            await notify.toInspectors(db(), about.contractorId,
                'Delivery #' + id + ' (' + about.material + ') arrived at ' + about.project + ': ready to inspect.', notify.pages.inspector(id), req.user.id);
        }
        res.render('assigned/rowToast', Object.assign(fresh, {
            message: req.t('msg.assigned.nowStatus', { id: id, status: req.label(to) }),
            kind: 'success'
        }));
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

// ---------- decline a SCHEDULED delivery (the supplier cannot deliver it as asked), or take the decline back ----------
// The delivery stays SCHEDULED; the contractor sees the reason, then changes the delivery (which asks the supplier again) or deletes it.
app.get('/:id/decline', async (req, res) => {
    const row = await findAssigned(req.params.id, req.user.orgId);
    if (!row) return fail(res, req.t('msg.delivery.notFound'), 404);
    if (!row.canDecline) return fail(res, req.t('msg.assigned.onlyScheduled'), 409);
    res.render('assigned/decline', row);
});

app.put('/:id/decline', async (req, res) => {
    const row = await findAssigned(req.params.id, req.user.orgId);
    if (!row) return fail(res, req.t('msg.delivery.notFound'), 404);
    if (req.body.action !== 'decline') return res.render('assigned/row', row);       // cancel
    const reason = String(req.body.reason || '').trim();
    if (!reason) return fail(res, req.t('msg.assigned.enterReason'));
    if (reason.length > 200) return fail(res, req.t('msg.assigned.reasonLong'));
    const result = await inTransaction(db(), async conn => {
        const [r] = await conn.execute(
            "UPDATE delivery SET declined_at = NOW(), decline_reason = ? WHERE delivery_id = ? AND org_id = ? AND status = 'SCHEDULED' AND declined_at IS NULL",
            [reason, req.params.id, req.user.orgId]);
        if (r.affectedRows === 1) await events.record(conn, req.params.id, 'DECLINED', req.user.id, reason);
        return r;
    });
    if (result.affectedRows === 0) return fail(res, req.t('msg.assigned.onlyScheduled'), 409);
    const about = await notify.aboutDelivery(db(), req.params.id);
    await notify.toCompany(db(), about.contractorId, 'CONTRACTOR_PM',
        about.supplier + ' declined delivery #' + about.ID + ' (' + about.material + '): "' + reason + '". Please change or delete it.',
        notify.pages.contractor(about.ID), req.user.id);
    const fresh = await findAssigned(req.params.id, req.user.orgId);
    res.render('assigned/rowToast', Object.assign(fresh, { message: req.t('msg.assigned.declined', { id: fresh.ID }), kind: 'success' }));
});

app.delete('/:id/decline', async (req, res) => {
    const result = await inTransaction(db(), async conn => {
        const [r] = await conn.execute(
            "UPDATE delivery SET declined_at = NULL, decline_reason = NULL WHERE delivery_id = ? AND org_id = ? AND status = 'SCHEDULED' AND declined_at IS NOT NULL",
            [req.params.id, req.user.orgId]);
        if (r.affectedRows === 1) await events.record(conn, req.params.id, 'ACCEPTED_AGAIN', req.user.id);
        return r;
    });
    if (result.affectedRows === 0) return fail(res, req.t('msg.assigned.notDeclined'), 409);
    const about = await notify.aboutDelivery(db(), req.params.id);
    await notify.toCompany(db(), about.contractorId, 'CONTRACTOR_PM',
        about.supplier + ' accepted delivery #' + about.ID + ' (' + about.material + ') after all.', notify.pages.contractor(about.ID), req.user.id);
    const fresh = await findAssigned(req.params.id, req.user.orgId);
    res.render('assigned/rowToast', Object.assign(fresh, { message: req.t('msg.assigned.acceptedAgain', { id: fresh.ID }), kind: 'success' }));
});

module.exports = app;
