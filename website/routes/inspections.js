// UC8, UC9, UC10: the site inspector checks the quality documents of a delivery and records the received and accepted quantity.
// The system calculates the accepted value and the retention (Business Plan v3, section 5.4).
// An inspector sees the deliveries of the projects of his own company (a contractor's own inspector) and of the contractors that appointed
// his company as third-party inspection company (table inspection_appointment). Nothing else (see SCOPE).
// Rules: a delivery can be inspected only when its status is DELIVERED; the inspection can be changed or deleted
// only while the status is INSPECTED (after the contractor completes the delivery it is closed).
const express = require('express');
const { fail, sqlMessage } = require('../lib/respond');
const { readList } = require('../lib/listing');
const { inTransaction } = require('../lib/transaction');
const events = require('../lib/events');
const notify = require('../lib/notify');
const app = express.Router();

const db = () => app.connection.promise();

const BADGES = { DELIVERED: 'warning', INSPECTED: 'dark', COMPLETED: 'success' };

// Which projects the inspector may work on. It needs the company of the user twice (see scope()).
const SCOPE = `(p.org_id = ? OR p.org_id IN (SELECT a.contractor_id FROM inspection_appointment a WHERE a.inspection_id = ?))`;
const scope = orgId => [orgId, orgId];

// One row of the inspection list. Accepted value = delivery value x accepted / ordered; retention = accepted value x rate.
const SELECT_ROWS = `
    SELECT d.delivery_id                         AS ID,
           p.project_name                        AS project,
           s.org_name                            AS supplier,
           m.material_name                       AS material,
           m.unit                                AS unit,
           CAST(d.ordered_quantity AS DOUBLE)    AS ordered,
           d.status                              AS status,
           (SELECT GROUP_CONCAT(CONCAT(dd.document_id, '\u001f', dd.stored_name IS NOT NULL, '\u001f', dd.doc_type, '\u001f', dd.file_name) ORDER BY dd.document_id SEPARATOR '\u001e')
            FROM delivery_document dd WHERE dd.delivery_id = d.delivery_id) AS documentList,
           CAST(i.received_quantity AS DOUBLE)   AS received,
           CAST(i.accepted_quantity AS DOUBLE)   AS accepted,
           FORMAT(d.delivery_value * i.accepted_quantity / d.ordered_quantity, 0)                    AS acceptedValue,
           FORMAT(d.delivery_value * i.accepted_quantity / d.ordered_quantity * i.retention_rate, 0) AS retention
    FROM delivery d
    JOIN project p         ON p.project_id = d.project_id
    JOIN organization s    ON s.org_id = d.org_id
    JOIN material m        ON m.material_id = d.material_id
    LEFT JOIN inspection i ON i.delivery_id = d.delivery_id
    WHERE ${SCOPE} AND d.status IN ('DELIVERED', 'INSPECTED', 'COMPLETED')`;

// Add the values that the template needs (Handlebars cannot compare values, so we do it here).
function prepare(row) {
    row.badge = BADGES[row.status];
    // UC8: the quality documents that the supplier added to this delivery. The fields are separated by the control characters
    // U+001F and U+001E, which a file name cannot contain (lib/upload.js removes them).
    // Each one is "id, hasFile, type, name"; the inspector opens the file by its link.
    // 類型分開帶出來，畫面才能翻譯（docTypes）/ The type comes separately so that the page can translate it (docTypes)
    row.documents = row.documentList ? row.documentList.split('\u001e').map(text => {
        const [id, hasFile, type, name] = text.split('\u001f');
        return { ID: id, hasFile: hasFile === '1', type: type, name: name };
    }) : [];
    row.canInspect = (row.status === 'DELIVERED');
    row.canChange = (row.status === 'INSPECTED');
    if (row.received !== null) {
        if (row.accepted === 0) row.decision = 'Rejected';
        else if (row.accepted === row.received) row.decision = 'Accepted';
        else row.decision = 'Partially accepted';
        // 畫面用代碼翻譯；上面的英文 decision 還給提示訊息與通知用（第 7、8 步再翻）
        // The page translates the code; the English decision above is still used by the messages and notifications (translated in steps 7 and 8)
        row.decisionKey = row.accepted === 0 ? 'rejected' : row.accepted === row.received ? 'accepted' : 'partial';
    }
    return row;
}

async function findRow(id, orgId) {
    const [rows] = await db().execute(SELECT_ROWS + ' AND d.delivery_id = ?', [...scope(orgId), id]);
    return rows.length === 1 ? prepare(rows[0]) : null;
}

// Check the two quantities. Returns an error message (in the language of the user / 使用者的語言), or null when they are fine.
function checkQuantities(req, received, accepted, ordered) {
    if (!(received >= 0)) return req.t('msg.inspection.receivedNegative');
    if (!(accepted >= 0)) return req.t('msg.inspection.acceptedNegative');
    if (accepted > received) return req.t('msg.inspection.moreThanReceived');
    if (accepted > ordered) return req.t('msg.inspection.moreThanOrdered');
    return null;
}

// Search, status filter and sorting of the list (see lib/listing.js).
const LIST = {
    search: ['CAST(d.delivery_id AS CHAR)', 'p.project_name', 's.org_name', 'm.material_name'],
    statuses: Object.keys(BADGES),
    statusColumn: 'd.status',
    sorts: {
        ID: 'd.delivery_id', project: 'p.project_name', supplier: 's.org_name', material: 'm.material_name',
        ordered: 'd.ordered_quantity', status: "FIELD(d.status, 'SCHEDULED', 'PREPARING', 'IN_TRANSIT', 'DELIVERED', 'INSPECTED', 'COMPLETED')"
    },
    tieBreak: 'd.delivery_id DESC',
    defaultOrder: "d.status = 'DELIVERED' DESC, d.slot_start DESC"
};

// ---------- R: the list (deliveries waiting for inspection first) ----------
app.get('/', async (req, res) => {
    res.render('inspections/index', await readList(db(), req, LIST, SELECT_ROWS, scope(req.user.orgId), prepare));
});

// ---------- C: the form to inspect a delivery ----------
app.get('/:id/new', async (req, res) => {
    const row = await findRow(req.params.id, req.user.orgId);
    if (!row) return fail(res, req.t('msg.delivery.notFound'), 404);
    if (!row.canInspect) return fail(res, req.t('msg.inspection.onlyDelivered'), 409);
    row.isNew = true;
    row.received = row.ordered;      // usually the full quantity arrives
    row.accepted = row.ordered;
    res.render('inspections/form', row);
});

// ---------- C: save the inspection ----------
app.post('/:id', async (req, res) => {
    const row = await findRow(req.params.id, req.user.orgId);
    if (!row) return fail(res, req.t('msg.delivery.notFound'), 404);
    if (req.body.action !== 'save') return res.render('inspections/row', row);     // cancel

    const received = Number(req.body.received_quantity);
    const accepted = Number(req.body.accepted_quantity);
    const message = checkQuantities(req, received, accepted, row.ordered);
    if (message) return fail(res, message);

    try {
        // The retention rate is copied from the project, so a later change of the project rate does not change this delivery.
        // One transaction: the record and the new status of the delivery are saved together, or not at all.
        const result = await inTransaction(db(), async conn => {
            const [r] = await conn.execute(
                `INSERT INTO inspection (delivery_id, inspector_id, received_quantity, accepted_quantity, retention_rate)
                 SELECT d.delivery_id, ?, ?, ?, p.retention_rate
                 FROM delivery d JOIN project p ON p.project_id = d.project_id
                 WHERE d.delivery_id = ? AND ${SCOPE} AND d.status = 'DELIVERED'`,
                [req.user.id, received, accepted, req.params.id, ...scope(req.user.orgId)]);
            if (r.affectedRows === 1) {
                await conn.execute("UPDATE delivery SET status = 'INSPECTED' WHERE delivery_id = ? AND status = 'DELIVERED'", [req.params.id]);
                await events.record(conn, req.params.id, 'INSPECTED', req.user.id, 'received ' + received + ', accepted ' + accepted);
            }
            return r;
        });
        if (result.affectedRows === 0) return fail(res, req.t('msg.inspection.onlyDelivered'), 409);

        const fresh = await findRow(req.params.id, req.user.orgId);
        const about = await notify.aboutDelivery(db(), req.params.id);
        const result2 = 'Delivery #' + req.params.id + ' (' + about.material + ') inspected: ' + fresh.decision + ', ' + accepted + ' of ' + received + ' ' + fresh.unit + ' accepted.';
        await notify.toCompany(db(), about.contractorId, 'CONTRACTOR_PM', result2, notify.pages.contractor(req.params.id), req.user.id);
        await notify.toCompany(db(), about.supplierId, 'SUPPLIER', result2, '/history', req.user.id);
        // 驗收結果用使用者的語言（通知的英文 decision 留到第 8 步）/ The decision in the language of the user (the English decision of the notification waits for step 8)
        fresh.message = req.t('msg.inspection.inspected', { id: req.params.id, decision: req.t('contractor.deliveries.decisions.' + fresh.decisionKey) });
        fresh.kind = 'success';
        res.render('inspections/rowToast', fresh);
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

// ---------- U: the form to change an inspection ----------
app.get('/:id/edit', async (req, res) => {
    const row = await findRow(req.params.id, req.user.orgId);
    if (!row) return fail(res, req.t('msg.delivery.notFound'), 404);
    if (!row.canChange) return fail(res, req.t('msg.inspection.onlyInspected'), 409);
    row.isNew = false;
    res.render('inspections/form', row);
});

// ---------- U: save the changes ----------
app.put('/:id', async (req, res) => {
    const row = await findRow(req.params.id, req.user.orgId);
    if (!row) return fail(res, req.t('msg.delivery.notFound'), 404);
    if (req.body.action !== 'save') return res.render('inspections/row', row);     // cancel
    if (!row.canChange) return fail(res, req.t('msg.inspection.onlyInspected'), 409);

    const received = Number(req.body.received_quantity);
    const accepted = Number(req.body.accepted_quantity);
    const message = checkQuantities(req, received, accepted, row.ordered);
    if (message) return fail(res, message);

    try {
        const result = await inTransaction(db(), async conn => {
            const [u] = await conn.execute(
                `UPDATE inspection i
                 JOIN delivery d ON d.delivery_id = i.delivery_id
                 JOIN project p  ON p.project_id = d.project_id
                 SET i.received_quantity = ?, i.accepted_quantity = ?, i.inspector_id = ?
                 WHERE d.delivery_id = ? AND ${SCOPE} AND d.status = 'INSPECTED'`,
                [received, accepted, req.user.id, req.params.id, ...scope(req.user.orgId)]);
            if (u.affectedRows === 1) await events.record(conn, req.params.id, 'INSPECTION_CHANGED', req.user.id, 'received ' + received + ', accepted ' + accepted);
            return u;
        });

        const fresh = await findRow(req.params.id, req.user.orgId);
        // 驗收數量改了，接受金額與保留款也跟著變：通知承包商與供應商 / The accepted value and the retention change: tell the contractor and the supplier
        if (result.affectedRows === 1) {
            const about = await notify.aboutDelivery(db(), req.params.id);
            const text = 'Inspection of delivery #' + req.params.id + ' (' + about.material + ') changed: ' + fresh.decision + ', ' +
                accepted + ' of ' + received + ' ' + fresh.unit + ' accepted.';
            await notify.toCompany(db(), about.contractorId, 'CONTRACTOR_PM', text, notify.pages.contractor(req.params.id), req.user.id);
            await notify.toCompany(db(), about.supplierId, 'SUPPLIER', text, '/history', req.user.id);
        }
        fresh.message = req.t('msg.inspection.updated', { id: req.params.id, decision: req.t('contractor.deliveries.decisions.' + fresh.decisionKey) });
        fresh.kind = 'success';
        res.render('inspections/rowToast', fresh);
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

// ---------- D: delete the inspection (the delivery goes back to DELIVERED) ----------
app.delete('/:id', async (req, res) => {
    try {
        // One transaction: the record and the new status of the delivery are saved together, or not at all.
        const result = await inTransaction(db(), async conn => {
            const [r] = await conn.execute(
                `DELETE i FROM inspection i
                 JOIN delivery d ON d.delivery_id = i.delivery_id
                 JOIN project p  ON p.project_id = d.project_id
                 WHERE d.delivery_id = ? AND ${SCOPE} AND d.status = 'INSPECTED'`,
                [req.params.id, ...scope(req.user.orgId)]);
            if (r.affectedRows === 1) {
                await conn.execute("UPDATE delivery SET status = 'DELIVERED' WHERE delivery_id = ? AND status = 'INSPECTED'", [req.params.id]);
                await events.record(conn, req.params.id, 'INSPECTION_DELETED', req.user.id);
            }
            return r;
        });
        if (result.affectedRows === 0) return fail(res, req.t('msg.inspection.onlyInspectedDelete'), 409);

        // 交貨退回 DELIVERED：通知承包商、供應商，以及可再次驗收的檢驗員 / Back to DELIVERED: tell the contractor, the supplier and the inspectors
        const about = await notify.aboutDelivery(db(), req.params.id);
        const text = 'Inspection of delivery #' + req.params.id + ' (' + about.material + ') was deleted: the delivery waits for inspection again.';
        await notify.toCompany(db(), about.contractorId, 'CONTRACTOR_PM', text, notify.pages.contractor(req.params.id), req.user.id);
        await notify.toCompany(db(), about.supplierId, 'SUPPLIER', text, '/history', req.user.id);
        await notify.toInspectors(db(), about.contractorId, text, notify.pages.inspector(req.params.id), req.user.id);

        const fresh = await findRow(req.params.id, req.user.orgId);
        fresh.message = req.t('msg.inspection.deleted', { id: req.params.id });
        fresh.kind = 'success';
        res.render('inspections/rowToast', fresh);
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

module.exports = app;
