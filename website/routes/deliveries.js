// UC2 / UC3: the contractor creates, lists, edits and deletes delivery records, and opens the detail page of one delivery.
// A contractor only sees the deliveries of the projects of his own company (p.org_id = the company of the logged-in user).
// A delivery can be edited or deleted only while its status is SCHEDULED (before the supplier starts to work on it).
const express = require('express');
const { fail, sqlMessage } = require('../lib/respond');
const { readList, like } = require('../lib/listing');
const { fromEnglish } = require('../lib/i18n');
const { findMaterials } = require('../lib/materials');
const notify = require('../lib/notify');
const { inTransaction } = require('../lib/transaction');
const events = require('../lib/events');
const { nextStep } = require('../lib/nextStep');
const app = express.Router();

// The promise version of the connection pool injected by app.js (same mysql2 package as in the laboratory, but with async/await).
const db = () => app.connection.promise();

const BADGES = {
    SCHEDULED: 'secondary', PREPARING: 'info', IN_TRANSIT: 'primary',
    DELIVERED: 'warning', INSPECTED: 'dark', COMPLETED: 'success'
};

// The life of a delivery, in order (used for the progress line on the detail page).
const STEPS = ['SCHEDULED', 'PREPARING', 'IN_TRANSIT', 'DELIVERED', 'INSPECTED', 'COMPLETED'];

// One delivery as the user sees it. The caller adds the rest of the WHERE condition and the ORDER BY.
const SELECT_DELIVERIES = `
    SELECT d.delivery_id                              AS ID,
           p.project_name                             AS project,
           s.org_name                                 AS supplier,
           m.material_name                            AS material,
           m.unit                                     AS unit,
           CAST(d.ordered_quantity AS DOUBLE)         AS quantity,
           CAST(d.delivery_value AS DOUBLE)           AS valueRaw,
           FORMAT(d.delivery_value, 0)                AS value,
           DATE_FORMAT(d.slot_start, '%Y-%m-%d %H:%i') AS slotStart,
           IF(DATE(d.slot_end) = DATE(d.slot_start),
              DATE_FORMAT(d.slot_end, '%H:%i'),
              DATE_FORMAT(d.slot_end, '%Y-%m-%d %H:%i')) AS slotEnd,
           DATE_FORMAT(d.slot_start, '%Y-%m-%dT%H:%i') AS slotStartInput,
           DATE_FORMAT(d.slot_end, '%Y-%m-%dT%H:%i')   AS slotEndInput,
           d.status                                   AS status,
           d.declined_at                              AS declinedAt,
           d.decline_reason                           AS declineReason,
           (d.status = 'SCHEDULED')                   AS canEdit
    FROM delivery d
    JOIN project p      ON p.project_id = d.project_id
    JOIN organization s ON s.org_id = d.org_id
    JOIN material m     ON m.material_id = d.material_id
    WHERE p.org_id = ?`;

function prepare(row) {
    row.badge = BADGES[row.status];
    row.unitPrice = row.quantity > 0 ? Math.round(row.valueRaw / row.quantity * 100) / 100 : 0;     // for the edit form
    row.isDeclined = Boolean(row.declinedAt);
    return row;
}

async function findDelivery(id, orgId) {
    const [rows] = await db().execute(SELECT_DELIVERIES + ' AND d.delivery_id = ?', [orgId, id]);
    return rows.length === 1 ? prepare(rows[0]) : null;
}

// Search, status filter and sorting of the list (see lib/listing.js).
const LIST = {
    search: ['CAST(d.delivery_id AS CHAR)', 'p.project_name', 's.org_name', 'm.material_name'],
    statuses: STEPS,
    statusColumn: 'd.status',
    sorts: {
        ID: 'd.delivery_id', project: 'p.project_name', supplier: 's.org_name', material: 'm.material_name',
        quantity: 'd.ordered_quantity', value: 'd.delivery_value', slot: 'd.slot_start',
        status: "FIELD(d.status, 'SCHEDULED', 'PREPARING', 'IN_TRANSIT', 'DELIVERED', 'INSPECTED', 'COMPLETED')"
    },
    tieBreak: 'd.delivery_id DESC',
    defaultOrder: 'd.slot_start DESC, d.delivery_id DESC'
};

// Show the page of the list that the user asked for (?q=&status=&sort=&dir=&page=) in main#main, with an optional message in the toast.
async function showList(req, res, message) {
    const data = await readList(db(), req, LIST, SELECT_DELIVERIES, [req.user.orgId], prepare);
    res.render('deliveries/index', Object.assign(data, { message: message, kind: 'success' }));
}

// The browser sends 2026-11-24T08:00 (datetime-local); MySQL wants a space.
const toDatetime = (text) => String(text).replace('T', ' ');

// Check the fields that the create form and the edit form have in common. Returns an error message (in the language of the user / 使用者的語言), or null when everything is fine.
function checkFields(req, quantity, price, start, end) {
    if (!(quantity > 0)) return req.t('msg.delivery.quantity');
    if (!(price >= 0)) return req.t('msg.delivery.price');
    if (!start || !end) return req.t('msg.delivery.enterSlot');
    if (String(end) <= String(start)) return req.t('msg.delivery.slotOrder');
    return null;
}

// A new time slot cannot start in the past. "Now" comes from the database (the same clock everywhere).
async function slotInPast(start) {
    const [[clock]] = await db().execute("SELECT DATE_FORMAT(NOW(), '%Y-%m-%dT%H:%i') AS now");
    return String(start).slice(0, 16) <= clock.now;
}

// ---------- R: list ----------
app.get('/', async (req, res) => {
    await showList(req, res);
});

// The suppliers whose name contains the text (500 suppliers are too many for a normal <select>, so only the first 50 are sent).
const SUPPLIER_LIMIT = 50;
async function findSuppliers(text) {
    const q = String(text || '').trim().slice(0, 100);
    const where = q ? ' AND org_name LIKE ?' : '';
    const args = q ? [like(q)] : [];
    const [[counted]] = await db().execute("SELECT COUNT(*) AS n FROM organization WHERE org_type = 'SUPPLIER' AND status = 'APPROVED'" + where, args);
    const [suppliers] = await db().execute(
        "SELECT org_id, org_name FROM organization WHERE org_type = 'SUPPLIER' AND status = 'APPROVED'" + where + ' ORDER BY org_name LIMIT ' + SUPPLIER_LIMIT, args);
    const total = Number(counted.n);
    return { suppliers: suppliers, total: total, shown: suppliers.length, more: total > suppliers.length };
}

// ---------- C: the <option>s of the supplier <select> while the user types in the search box (must be before /:id routes) ----------
app.get('/suppliers', async (req, res) => {
    res.render('deliveries/supplierOptions', await findSuppliers(req.query.q));
});

// The material picker (category buttons, search box, <select>) is shared with the product catalog of the suppliers: see lib/materials.js.

// ---------- C: the <option>s of the material <select> and the category buttons, while the user types or clicks a category (must be before /:id routes) ----------
app.get('/materials', async (req, res) => {
    res.render('deliveries/materialResponse', await findMaterials(db(), req.query.material_q, req.query.category));
});

// A listed product of an approved supplier (routes/catalog.js shows them), with the values that the new delivery form needs.
async function findCatalogProduct(id) {
    const [rows] = await db().execute(
        `SELECT sp.org_id AS supplierId, s.org_name AS supplier, sp.material_id AS materialId, m.material_name AS material, m.unit AS unit,
                CAST(sp.price_min AS DOUBLE) AS priceMin, CAST(sp.price_max AS DOUBLE) AS priceMax,
                CAST(sp.min_order_qty AS DOUBLE) AS minOrder, sp.lead_time_days AS leadTime, sp.note AS note
         FROM supplier_product sp
         JOIN organization s ON s.org_id = sp.org_id
         JOIN material m     ON m.material_id = sp.material_id
         WHERE sp.product_id = ? AND sp.active = 1 AND s.org_type = 'SUPPLIER' AND s.status = 'APPROVED'`, [id]);
    if (rows.length !== 1) return null;
    const p = rows[0];
    p.samePrice = (p.priceMin === p.priceMax);
    p.priceMid = Math.round((p.priceMin + p.priceMax) / 2 * 100) / 100;
    p.priceMinText = p.priceMin.toLocaleString('en-US');          // 2400 -> 2,400 (the form shows the range as a help)
    p.priceMaxText = p.priceMax.toLocaleString('en-US');
    return p;
}

// ---------- C: the form to create a delivery (must be before /:id routes) ----------
app.get('/new', async (req, res) => {
    const [projects] = await db().execute(
        'SELECT project_id, project_name FROM project WHERE org_id = ? ORDER BY project_name', [req.user.orgId]);
    const suppliers = await findSuppliers('');
    const materials = await findMaterials(db(), '', 0);
    // Opened from "Find products" (?product=ID): the supplier and the material of that listed product are chosen already.
    const product = req.query.product ? await findCatalogProduct(req.query.product) : null;
    res.render('deliveries/new', Object.assign(suppliers, materials,
        { projects: projects, product: product, productMissing: Boolean(req.query.product) && !product }));
});

// ---------- C: create ----------
app.post('/', async (req, res) => {
    const b = req.body;
    const quantity = Number(b.ordered_quantity);
    const price = Number(b.unit_price);
    const value = Math.round(quantity * price * 100) / 100;       // delivery value = quantity x agreed unit price

    const message = checkFields(req, quantity, price, b.slot_start, b.slot_end);
    if (message) return fail(res, message);
    if (await slotInPast(b.slot_start)) return fail(res, req.t('msg.delivery.slotPast'));
    if (!b.org_id) return fail(res, req.t('msg.delivery.chooseSupplier'));
    if (!b.material_id) return fail(res, req.t('msg.delivery.chooseMaterial'));

    try {
        // The project must belong to the company of the logged-in user.
        const [own] = await db().execute(
            'SELECT project_id FROM project WHERE project_id = ? AND org_id = ?', [b.project_id, req.user.orgId]);
        if (own.length === 0) return fail(res, req.t('msg.delivery.chooseProject'), 404);

        // The supplier must be an approved supplier (a company that is not approved yet cannot get deliveries).
        const [sup] = await db().execute("SELECT org_id FROM organization WHERE org_id = ? AND org_type = 'SUPPLIER' AND status = 'APPROVED'", [b.org_id]);
        if (sup.length === 0) return fail(res, req.t('msg.delivery.supplierFromList'), 404);

        const result = await inTransaction(db(), async conn => {
            const [r] = await conn.execute(
                `INSERT INTO delivery (project_id, org_id, material_id, created_by, ordered_quantity, delivery_value, slot_start, slot_end)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [b.project_id, b.org_id, b.material_id, req.user.id, quantity, value,
                 toDatetime(b.slot_start), toDatetime(b.slot_end)]);
            await events.record(conn, r.insertId, 'CREATED', req.user.id);
            return r;
        });
        const about = await notify.aboutDelivery(db(), result.insertId);
        await notify.toCompany(db(), about.supplierId, 'SUPPLIER',
            notify.text('newDelivery', { id: about.ID, contractor: about.contractor, material: about.material, project: about.project }), notify.pages.supplier(about.ID), req.user.id);
        await showList(req, res, req.t('msg.delivery.created', { id: result.insertId }));
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

// ---------- R: the detail page of one delivery (status, documents, inspection, retention and rating in one place) ----------
// Must be after /new (a GET /new would otherwise match /:id). Same company check as everywhere: p.org_id = the user's company.
app.get('/:id', async (req, res) => {
    const row = await findDelivery(req.params.id, req.user.orgId);
    if (!row) return fail(res, req.t('msg.delivery.notFound'), 404);

    // The history: every step and change with its time and user (table delivery_event, written by lib/events.js).
    const [history] = await db().execute(
        `SELECT ev.event, ev.note, DATE_FORMAT(ev.created_at, '%Y-%m-%d %H:%i') AS time, u.full_name AS person, o.org_name AS company
         FROM delivery_event ev JOIN user_account u ON u.user_id = ev.user_id LEFT JOIN organization o ON o.org_id = u.org_id
         WHERE ev.delivery_id = ? ORDER BY ev.created_at, ev.event_id`, [row.ID]);
    // 事件名稱與系統備註依使用者的語言（events.<代碼>、eventNotes）；退單原因是使用者寫的，照原文
    // The event names and the system notes in the language of the user (events.<code>, eventNotes); the reason of a decline is written by the user and stays as it is
    row.history = history.map(h => Object.assign(h, { label: req.label(h.event, 'events'),
        note: h.event === 'DECLINED' ? h.note : fromEnglish(req.lang, h.note, 'eventNotes') }));

    // The progress line: every status up to the current one is done, with the time when it was reached (the last time, if a step was undone).
    const STEP_EVENTS = { SCHEDULED: 'CREATED', PREPARING: 'PREPARING', IN_TRANSIT: 'IN_TRANSIT', DELIVERED: 'DELIVERED', INSPECTED: 'INSPECTED', COMPLETED: 'COMPLETED' };
    const current = STEPS.indexOf(row.status);
    row.steps = STEPS.map((name, i) => {
        const reached = history.filter(h => h.event === STEP_EVENTS[name]).pop();
        return { name: name, done: i <= current, current: i === current, time: i <= current && reached ? reached.time : null };
    });

    // On time? The last arrival (DELIVERED) compared with the agreed time slot.
    const [arrivals] = await db().execute(
        `SELECT TIMESTAMPDIFF(MINUTE, d.slot_end, ev.created_at) AS lateMinutes, TIMESTAMPDIFF(MINUTE, ev.created_at, d.slot_start) AS earlyMinutes
         FROM delivery_event ev JOIN delivery d ON d.delivery_id = ev.delivery_id
         WHERE ev.delivery_id = ? AND ev.event = 'DELIVERED' ORDER BY ev.created_at DESC, ev.event_id DESC LIMIT 1`, [row.ID]);
    const arrival = arrivals[0];
    if (arrival && current >= STEPS.indexOf('DELIVERED')) {
        const D = 'contractor.deliveries.';
        const duration = m => (m >= 60 ? req.t(D + 'hoursMinutes', { h: Math.floor(m / 60), m: m % 60 }) : req.t(D + 'minutes', { m: m }));
        row.arrival = arrival.lateMinutes > 0 ? { text: req.t(D + 'late', { time: duration(arrival.lateMinutes) }), kind: 'danger' }
            : arrival.earlyMinutes > 0 ? { text: req.t(D + 'early', { time: duration(arrival.earlyMinutes) }), kind: 'info' }
            : { text: req.t(D + 'onTime'), kind: 'success' };
    }

    const [documents] = await db().execute(
        'SELECT document_id AS ID, doc_type, file_name, stored_name IS NOT NULL AS hasFile FROM delivery_document WHERE delivery_id = ? ORDER BY document_id', [row.ID]);
    row.documents = documents;

    // The inspection (LEFT JOIN: not every delivery has one). Accepted value = delivery value x accepted / ordered; retention = accepted value x rate.
    const [inspections] = await db().execute(
        `SELECT u.full_name                          AS inspector,
                CAST(i.received_quantity AS DOUBLE)  AS received,
                CAST(i.accepted_quantity AS DOUBLE)  AS accepted,
                CAST(i.retention_rate * 100 AS DOUBLE) AS retentionPercent,
                FORMAT(d.delivery_value * i.accepted_quantity / d.ordered_quantity, 0) AS acceptedValue,
                FORMAT(d.delivery_value * i.accepted_quantity / d.ordered_quantity * i.retention_rate, 0) AS retention
         FROM inspection i
         JOIN delivery d      ON d.delivery_id = i.delivery_id
         JOIN user_account u  ON u.user_id = i.inspector_id
         WHERE i.delivery_id = ?`, [row.ID]);
    if (inspections.length === 1) {
        const i = inspections[0];
        // 驗收結果的代碼，畫面用 contractor.deliveries.decisions.<代碼> / The code of the decision; the page shows contractor.deliveries.decisions.<code>
        if (i.accepted === 0) i.decision = 'rejected';
        else if (i.accepted === i.received) i.decision = 'accepted';
        else i.decision = 'partial';
        row.inspection = i;
    }

    const [ratings] = await db().execute(
        `SELECT r.score, u.full_name AS ratedBy
         FROM supplier_rating r JOIN user_account u ON u.user_id = r.rated_by
         WHERE r.delivery_id = ?`, [row.ID]);
    if (ratings.length === 1) {
        row.rating = { stars: '★'.repeat(ratings[0].score) + '☆'.repeat(5 - ratings[0].score), score: ratings[0].score, ratedBy: ratings[0].ratedBy };
    }
    row.canRate = (row.status === 'INSPECTED');

    // A delivery that was created by accepting a quotation shows its request for quotation.
    const [source] = await db().execute(
        `SELECT r.rfq_id AS rfqId, r.title AS rfqTitle FROM delivery d JOIN quotation q ON q.quotation_id = d.quotation_id JOIN rfq r ON r.rfq_id = q.rfq_id
         WHERE d.delivery_id = ?`, [row.ID]);
    if (source.length === 1) row.source = source[0];

    // 頁首的「下一步」：等誰、要不要催供應商補品管文件、要不要完成並評分（lib/nextStep.js）
    // The "next step" at the top: who it waits for, whether to ask the supplier for the quality documents, whether to complete and rate (lib/nextStep.js)
    row.next = nextStep({ status: row.status, isDeclined: row.isDeclined, documentCount: documents.length, slot: row.slotStart + ' - ' + row.slotEnd });

    res.render('deliveries/detail', row);
});

// ---------- U: the form to edit one row ----------
app.get('/:id/edit', async (req, res) => {
    const row = await findDelivery(req.params.id, req.user.orgId);
    if (!row) return fail(res, req.t('msg.delivery.notFound'), 404);
    if (!row.canEdit) return fail(res, req.t('msg.delivery.onlyScheduled'), 409);
    res.render('deliveries/edit', row);
});

// ---------- U: save (action=update) or close the form (action=cancel) ----------
app.put('/:id', async (req, res) => {
    const id = req.params.id;
    const orgId = req.user.orgId;
    const row = await findDelivery(id, orgId);
    if (!row) return fail(res, req.t('msg.delivery.notFound'), 404);

    if (req.body.action !== 'update') {
        return res.render('deliveries/row', row);                 // cancel: show the row without changes
    }

    const b = req.body;
    const quantity = Number(b.ordered_quantity);
    const price = Number(b.unit_price);
    const value = Math.round(quantity * price * 100) / 100;       // the same as when the delivery is created: quantity x unit price
    const message = checkFields(req, quantity, price, b.slot_start, b.slot_end);
    if (message) return fail(res, message);
    if (!row.canEdit) return fail(res, req.t('msg.delivery.onlyScheduled'), 409);
    // A slot that is not changed may lie in the past (only the quantity or the price is corrected); a new slot may not.
    if (b.slot_start !== row.slotStartInput && await slotInPast(b.slot_start)) return fail(res, req.t('msg.delivery.slotPast'));

    try {
        const result = await inTransaction(db(), async conn => {
            const [r] = await conn.execute(
                `UPDATE delivery d JOIN project p ON p.project_id = d.project_id
                 SET d.ordered_quantity = ?, d.delivery_value = ?, d.slot_start = ?, d.slot_end = ?, d.declined_at = NULL, d.decline_reason = NULL
                 WHERE d.delivery_id = ? AND p.org_id = ? AND d.status = 'SCHEDULED'`,
                [quantity, value, toDatetime(b.slot_start), toDatetime(b.slot_end), id, orgId]);
            if (r.affectedRows === 1) await events.record(conn, id, 'CHANGED', req.user.id,
                events.note('changed', { quantity: quantity, unit: row.unit, price: price,
                    start: String(b.slot_start).replace('T', ' '), end: String(b.slot_end).replace('T', ' ') }));
            return r;
        });

        const fresh = await findDelivery(id, orgId);
        if (result.affectedRows === 0 && !fresh.canEdit) {
            return fail(res, req.t('msg.delivery.changedMeanwhile'), 409);
        }
        if (result.affectedRows > 0) {
            const about = await notify.aboutDelivery(db(), id);
            await notify.toCompany(db(), about.supplierId, 'SUPPLIER',
                notify.text('changed', { id: id, material: about.material, contractor: about.contractor }),
                notify.pages.supplier(id), req.user.id);
        }
        res.render('deliveries/rowToast', Object.assign(fresh, { message: req.t('msg.delivery.updated', { id: id }), kind: 'success' }));
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

// ---------- D: delete ----------
app.delete('/:id', async (req, res) => {
    try {
        const about = await notify.aboutDelivery(db(), req.params.id);        // read before it is deleted (for the notification)
        // The messages and the history of the delivery go with it (only while it is SCHEDULED, like the delivery itself).
        await db().execute(
            `DELETE ev FROM delivery_event ev JOIN delivery d ON d.delivery_id = ev.delivery_id JOIN project p ON p.project_id = d.project_id
             WHERE d.delivery_id = ? AND p.org_id = ? AND d.status = 'SCHEDULED'`, [req.params.id, req.user.orgId]);
        await db().execute(
            `DELETE msg FROM message msg JOIN delivery d ON d.delivery_id = msg.delivery_id JOIN project p ON p.project_id = d.project_id
             WHERE d.delivery_id = ? AND p.org_id = ? AND d.status = 'SCHEDULED'`, [req.params.id, req.user.orgId]);
        const [result] = await db().execute(
            `DELETE d FROM delivery d JOIN project p ON p.project_id = d.project_id
             WHERE d.delivery_id = ? AND p.org_id = ? AND d.status = 'SCHEDULED'`,
            [req.params.id, req.user.orgId]);
        if (result.affectedRows === 0) {
            return fail(res, req.t('msg.delivery.onlyScheduledDelete'), 409);
        }
        await notify.toCompany(db(), about.supplierId, 'SUPPLIER',
            notify.text('cancelled', { id: about.ID, material: about.material, project: about.project, contractor: about.contractor }), '/assigned', req.user.id);
        // Nothing except the message: hx-swap="delete" of the button removes the row (HTMX 4 does not swap an empty response next to a partial) and the message goes to #toast.
        res.render('toast', { message: req.t('msg.delivery.deleted', { id: req.params.id }), kind: 'success' });
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

module.exports = app;
