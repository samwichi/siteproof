// UC3 (Supplier Ratings): the contractor project manager compares the suppliers that delivered to the projects of his company.
// The list (R) shows one row per supplier: the deliveries to his company, the average rating that his company gave,
// the average rating of all contractors and the share of the delivered value that was accepted at the inspection.
// A click on a supplier opens its detail (master-detail): the summary over all contractors (lib/supplierStats.js, the same
// numbers that the supplier sees on "My rating and history") and the deliveries of his company with this supplier.
// A contractor only sees the deliveries of the projects of his own company (p.org_id = the company of the logged-in user).
const express = require('express');
const { fail } = require('../lib/respond');
const { readList } = require('../lib/listing');
const supplierStats = require('../lib/supplierStats');
const app = express.Router();

const db = () => app.connection.promise();
const stars = supplierStats.stars;

const BADGES = {
    SCHEDULED: 'secondary', PREPARING: 'info', IN_TRANSIT: 'primary',
    DELIVERED: 'warning', INSPECTED: 'dark', COMPLETED: 'success'
};

const MAX_ROWS = 100;       // the detail lists the latest deliveries; the summary always counts all of them

// One row per supplier that delivered to a project of the company.
// The inner SELECT groups the deliveries by supplier. The outer SELECT is there because lib/listing.js adds the search
// with "AND ..." at the end, and that cannot come after a GROUP BY.
// Accepted value = delivery value x accepted quantity / ordered quantity (Business Plan v3, section 5.4); the share is
// counted only over the inspected deliveries (NULLIF: no inspected delivery gives NULL instead of a division by zero).
const SELECT_ROWS = `
    SELECT * FROM (
        SELECT s.org_id                                                    AS id,
               s.org_name                                                  AS supplier,
               COUNT(*)                                                    AS deliveries,
               COUNT(r.score)                                              AS rated,
               CAST(AVG(r.score) AS DOUBLE)                                AS average,
               (SELECT CAST(AVG(r2.score) AS DOUBLE)
                FROM supplier_rating r2
                JOIN delivery d2 ON d2.delivery_id = r2.delivery_id
                WHERE d2.org_id = s.org_id)                                AS allAverage,
               CAST(SUM(d.delivery_value * i.accepted_quantity / d.ordered_quantity) * 100
                    / NULLIF(SUM(IF(i.inspection_id IS NULL, 0, d.delivery_value)), 0) AS DOUBLE) AS acceptedPercent,
               DATE_FORMAT(MAX(d.slot_start), '%Y-%m-%d')                  AS lastDelivery
        FROM delivery d
        JOIN project p              ON p.project_id = d.project_id
        JOIN organization s         ON s.org_id = d.org_id
        LEFT JOIN inspection i      ON i.delivery_id = d.delivery_id
        LEFT JOIN supplier_rating r ON r.delivery_id = d.delivery_id
        WHERE p.org_id = ?
        GROUP BY s.org_id, s.org_name
    ) AS t
    WHERE 1 = 1`;

// Search and sorting of the list (see lib/listing.js). There is no status filter: a supplier has no status here.
const LIST = {
    search: ['t.supplier', 't.id'],
    sorts: {
        supplier: 't.supplier', deliveries: 't.deliveries', average: 't.average',
        allAverage: 't.allAverage', accepted: 't.acceptedPercent', last: 't.lastDelivery'
    },
    tieBreak: 't.supplier',
    // The best rated suppliers first; the ones without a rating of the company at the end.
    defaultOrder: 't.average IS NULL, t.average DESC, t.deliveries DESC, t.supplier'
};

// Add the values that the template needs (Handlebars cannot calculate, so we do it here).
function prepare(row) {
    if (row.average !== null) {
        row.averageText = row.average.toFixed(1);
        row.averageStars = stars(Math.round(row.average));
    }
    if (row.allAverage !== null) row.allAverageText = row.allAverage.toFixed(1);
    if (row.acceptedPercent !== null) row.acceptedText = Math.round(row.acceptedPercent) + '%';
    return row;
}

// ---------- R: the list of the suppliers of the company ----------
app.get('/', async (req, res) => {
    res.render('suppliers/index', await readList(db(), req, LIST, SELECT_ROWS, [req.user.orgId], prepare));
});

// ---------- R: the detail of one supplier ----------
app.get('/:id', async (req, res) => {
    const orgId = req.params.id;
    if (!/^\d{8}$/.test(orgId)) return fail(res, req.t('suppliers.notFound'), 404);

    // Any supplier company can be opened (the shop shows the rating of every supplier too), not only the ones of the company.
    const [found] = await db().execute(
        "SELECT org_id AS id, org_name AS name FROM organization WHERE org_id = ? AND org_type = 'SUPPLIER'", [orgId]);
    if (found.length === 0) return fail(res, req.t('suppliers.notFound'), 404);

    // The summary over the deliveries to all contractors (the same numbers as in "My rating and history" of the supplier).
    const summary = await supplierStats.summary(db(), orgId);

    // How many deliveries got each score (5 to 1), over all contractors.
    const [counts] = await db().execute(
        `SELECT r.score AS score, COUNT(*) AS n
         FROM supplier_rating r JOIN delivery d ON d.delivery_id = r.delivery_id
         WHERE d.org_id = ? GROUP BY r.score`, [orgId]);
    const distribution = [5, 4, 3, 2, 1].map(score => {
        const one = counts.find(c => c.score === score);
        const n = one ? Number(one.n) : 0;
        return { score: score, n: n, percent: summary.rated > 0 ? Math.round(n * 100 / summary.rated) : 0 };
    });

    // The deliveries of this supplier to the projects of the company, newest first.
    // The limit is written in the SQL text because it is a fixed number.
    const [rows] = await db().execute(
        `SELECT d.delivery_id                         AS ID,
                p.project_name                        AS project,
                m.material_name                       AS material,
                m.unit                                AS unit,
                CAST(d.ordered_quantity AS DOUBLE)    AS quantity,
                DATE_FORMAT(d.slot_start, '%Y-%m-%d') AS date,
                d.status                              AS status,
                CAST(i.received_quantity AS DOUBLE)   AS received,
                CAST(i.accepted_quantity AS DOUBLE)   AS accepted,
                r.score                               AS score
         FROM delivery d
         JOIN project p              ON p.project_id = d.project_id
         JOIN material m             ON m.material_id = d.material_id
         LEFT JOIN inspection i      ON i.delivery_id = d.delivery_id
         LEFT JOIN supplier_rating r ON r.delivery_id = d.delivery_id
         WHERE p.org_id = ? AND d.org_id = ?
         ORDER BY d.slot_start DESC, d.delivery_id DESC
         LIMIT ${MAX_ROWS}`, [req.user.orgId, orgId]);

    for (const row of rows) {
        row.badge = BADGES[row.status];
        if (row.received !== null) {
            // The texts are history.decision.<code> in the locales (the same words as "My rating and history").
            if (row.accepted === 0) row.decision = 'rejected';
            else if (row.accepted === row.received) row.decision = 'accepted';
            else row.decision = 'partial';
        }
        if (row.score) row.stars = stars(row.score);
    }

    res.render('suppliers/detail', {
        supplier: found[0],
        summary: summary,
        distribution: distribution,
        rows: rows,
        limited: rows.length === MAX_ROWS,
        maxRows: MAX_ROWS
    });
});

module.exports = app;
