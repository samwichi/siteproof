// The company account (role COMPANY): sees and manages the users of its own company, and
//   - a contractor appoints third-party inspection companies (their inspectors can then inspect the deliveries of the contractor's projects);
//   - an inspection company sees which contractors appointed it.
// Every query uses req.user.orgId, so a company account can never see or change the users of another company.
const express = require('express');
const { fail, sqlMessage } = require('../lib/respond');
const { readList, like } = require('../lib/listing');
const { resetPassword } = require('../lib/password');
const app = express.Router();

const db = () => app.connection.promise();

// ---------- the users of the company ----------
// The state of a user as the company account sees it: a new registration WAITING for a decision, ACTIVE, SWITCHED OFF or REJECTED.
const USER_STATE = "CASE WHEN u.status = 'PENDING' THEN 'WAITING' WHEN u.status = 'REJECTED' THEN 'REJECTED' "
                 + "WHEN u.active = 1 THEN 'ACTIVE' ELSE 'SWITCHED OFF' END";

const SELECT_USERS = `
    SELECT u.user_id AS ID, u.full_name AS name, u.email AS email, u.role AS role, u.active AS active, u.status AS approval,
           DATE_FORMAT(u.created_at, '%Y-%m-%d') AS registered
    FROM user_account u
    WHERE u.org_id = ? AND u.role <> 'COMPANY'`;

const LIST = {
    search: ['u.full_name', 'u.email'],
    statuses: ['WAITING', 'ACTIVE', 'SWITCHED OFF', 'REJECTED'],
    statusColumn: USER_STATE,
    sorts: { name: 'u.full_name', email: 'u.email', role: 'u.role', status: "FIELD(" + USER_STATE + ", 'WAITING', 'ACTIVE', 'SWITCHED OFF', 'REJECTED')",
             registered: 'u.created_at' },
    tieBreak: 'u.user_id',
    defaultOrder: "u.status = 'PENDING' DESC, u.full_name"       // the registrations that wait for a decision first
};

function prepare(row) {
    row.isWaiting = (row.approval === 'PENDING');
    row.isRejected = (row.approval === 'REJECTED');
    row.isActive = (row.approval === 'APPROVED' && row.active === 1);
    row.isOff = (row.approval === 'APPROVED' && row.active !== 1);
    return row;
}

async function findUser(id, orgId) {
    const [rows] = await db().execute(SELECT_USERS + ' AND u.user_id = ?', [orgId, id]);
    return rows.length === 1 ? prepare(rows[0]) : null;
}

app.get('/', async (req, res) => {
    // 「所有使用者」依使用者的語言 / "All users" in the language of the user
    const list = Object.assign({}, LIST, { allLabel: req.t('company.users.all') });
    res.render('company/index', await readList(db(), req, list, SELECT_USERS, [req.user.orgId], prepare));
});

// Make a temporary password for a user of the company who forgot his password (shown once, for the company account to pass on).
app.put('/users/:id/password', async (req, res) => {
    const user = await findUser(req.params.id, req.user.orgId);
    if (!user) return fail(res, req.t('msg.company.userNotFound'), 404);
    if (!user.isActive) return fail(res, req.t('msg.company.onlyActive'), 409);
    const temporary = await resetPassword(db(), user.ID, "org_id = ? AND role <> 'COMPANY' AND status = 'APPROVED' AND active = 1", [req.user.orgId]);
    if (!temporary) return fail(res, req.t('msg.company.notReset', { name: user.name }), 409);
    res.render('company/rowToast', Object.assign(user, {
        message: req.t('msg.company.temporary', { name: user.name, password: temporary }),
        kind: 'warning', seconds: 120
    }));
});

// Switch a user of the company off or on. A switched off user cannot sign in, and the pages stop working at his next click.
app.put('/users/:id', async (req, res) => {
    const user = await findUser(req.params.id, req.user.orgId);
    if (!user) return fail(res, req.t('msg.company.userNotFound'), 404);
    if (user.approval !== 'APPROVED') return fail(res, req.t('msg.company.decideFirst', { name: user.name }), 409);
    const active = (req.body.active === '1') ? 1 : 0;
    try {
        await db().execute("UPDATE user_account SET active = ? WHERE user_id = ? AND org_id = ? AND role <> 'COMPANY' AND status = 'APPROVED'",
            [active, req.params.id, req.user.orgId]);
        const fresh = await findUser(req.params.id, req.user.orgId);
        fresh.message = active ? req.t('msg.company.switchedOn', { name: fresh.name }) : req.t('msg.company.switchedOff', { name: fresh.name });
        fresh.kind = 'success';
        res.render('company/rowToast', fresh);
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

// ---------- U: approve or reject a new registration (PENDING -> APPROVED or REJECTED; a rejected person can still be approved later) ----------
app.put('/users/:id/approval', async (req, res) => {
    const user = await findUser(req.params.id, req.user.orgId);
    if (!user) return fail(res, req.t('msg.company.userNotFound'), 404);
    const decision = req.body.decision;
    if (decision !== 'APPROVED' && decision !== 'REJECTED') return fail(res, req.t('msg.company.decide'));
    if (decision === 'REJECTED' && user.approval !== 'PENDING') return fail(res, req.t('msg.company.onlyWaiting'), 409);
    if (decision === 'APPROVED' && user.approval === 'APPROVED') return fail(res, req.t('msg.company.alreadyApproved', { name: user.name }), 409);
    try {
        // The condition on the old status makes sure that a double click or a decision made meanwhile does not change anything.
        const [result] = await db().execute(
            "UPDATE user_account SET status = ?, active = 1 WHERE user_id = ? AND org_id = ? AND role <> 'COMPANY' AND status = ?",
            [decision, req.params.id, req.user.orgId, user.approval]);
        const fresh = await findUser(req.params.id, req.user.orgId);
        if (result.affectedRows === 0) {
            return res.render('company/rowToast', Object.assign(fresh, { message: req.t('msg.company.changedMeanwhile', { name: fresh.name }), kind: 'warning' }));
        }
        fresh.message = decision === 'APPROVED'
            ? req.t('msg.company.approved', { name: fresh.name })
            : req.t('msg.company.rejected', { name: fresh.name });
        fresh.kind = 'success';
        // The new number of waiting registrations, for the badge in the menu (company/rowToast sends it with an <hx-partial>).
        const [[w]] = await db().execute("SELECT COUNT(*) AS n FROM user_account WHERE org_id = ? AND status = 'PENDING'", [req.user.orgId]);
        fresh.waitingUsers = Number(w.n);
        res.render('company/rowToast', fresh);
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

// ---------- appointments of third-party inspection companies ----------
// A contractor chooses the inspection companies; an inspection company only sees the contractors that chose it.
async function showAppointments(req, res, message) {
    const orgId = req.user.orgId;
    if (req.user.orgType === 'CONTRACTOR') {
        const [appointed] = await db().execute(
            `SELECT o.org_id AS ID, o.org_name AS name, DATE_FORMAT(a.appointed_at, '%Y-%m-%d') AS since
             FROM inspection_appointment a JOIN organization o ON o.org_id = a.inspection_id
             WHERE a.contractor_id = ? ORDER BY o.org_name`, [orgId]);
        const options = await findInspectionCompanies(orgId, '');
        return res.render('company/appointments', Object.assign({ isContractor: true, appointed: appointed, message: message, kind: 'success' }, options));
    }
    if (req.user.orgType === 'INSPECTION') {
        const [appointed] = await db().execute(
            `SELECT o.org_id AS ID, o.org_name AS name, DATE_FORMAT(a.appointed_at, '%Y-%m-%d') AS since
             FROM inspection_appointment a JOIN organization o ON o.org_id = a.contractor_id
             WHERE a.inspection_id = ? ORDER BY o.org_name`, [orgId]);
        return res.render('company/appointments', { isContractor: false, appointed: appointed });
    }
    fail(res, req.t('msg.company.appointmentsOnly'), 404);
}

// The approved inspection companies (not appointed yet) whose name or ID contains the text. The first 50 are sent.
const LIMIT = 50;
async function findInspectionCompanies(contractorId, textToFind) {
    const q = String(textToFind || '').trim().slice(0, 100);
    const where = ` WHERE o.org_type = 'INSPECTION' AND o.status = 'APPROVED'
                    AND o.org_id NOT IN (SELECT inspection_id FROM inspection_appointment WHERE contractor_id = ?)`
                  + (q ? ' AND (o.org_name LIKE ? OR o.org_id LIKE ?)' : '');
    const args = [contractorId].concat(q ? [like(q), like(q)] : []);
    const [[counted]] = await db().execute('SELECT COUNT(*) AS n FROM organization o' + where, args);
    const [companies] = await db().execute('SELECT o.org_id, o.org_name FROM organization o' + where + ' ORDER BY o.org_name LIMIT ' + LIMIT, args);
    const total = Number(counted.n);
    return { companies: companies, total: total, shown: companies.length, more: total > companies.length };
}

app.get('/appointments', async (req, res) => {
    await showAppointments(req, res);
});

app.get('/appointments/search', async (req, res) => {
    if (req.user.orgType !== 'CONTRACTOR') return fail(res, req.t('msg.company.onlyContractorAppoints'), 403);
    res.render('company/inspectionOptions', await findInspectionCompanies(req.user.orgId, req.query.q));
});

app.post('/appointments', async (req, res) => {
    if (req.user.orgType !== 'CONTRACTOR') return fail(res, req.t('msg.company.onlyContractorAppoints'), 403);
    const id = String(req.body.inspection_id || '').trim();
    if (!id) return fail(res, req.t('msg.company.chooseInspection'));
    try {
        const [orgs] = await db().execute("SELECT org_name FROM organization WHERE org_id = ? AND org_type = 'INSPECTION' AND status = 'APPROVED'", [id]);
        if (orgs.length === 0) return fail(res, req.t('msg.company.inspectionFromList'), 404);
        await db().execute('INSERT IGNORE INTO inspection_appointment (contractor_id, inspection_id) VALUES (?, ?)', [req.user.orgId, id]);
        await showAppointments(req, res, req.t('msg.company.appointed', { name: orgs[0].org_name }));
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

app.delete('/appointments/:id', async (req, res) => {
    if (req.user.orgType !== 'CONTRACTOR') return fail(res, req.t('msg.company.onlyContractorChanges'), 403);
    try {
        const [result] = await db().execute('DELETE FROM inspection_appointment WHERE contractor_id = ? AND inspection_id = ?', [req.user.orgId, req.params.id]);
        if (result.affectedRows === 0) return fail(res, req.t('msg.company.notAppointed'), 404);
        // Nothing except the message: hx-swap="delete" of the button removes the row (HTMX 4 does not swap an empty response next to a partial) and the message goes to #toast.
        res.render('toast', { message: req.t('msg.company.appointmentRemoved'), kind: 'success' });
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

module.exports = app;
