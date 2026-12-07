// The website administrator (role ADMIN): checks the companies that registered, sees all companies and their users.
// The administrator sees the public data (companies, their proof documents, users) but none of the deliveries.
// Passwords are never read here.
const express = require('express');
const { fail, sqlMessage } = require('../lib/respond');
const { readList } = require('../lib/listing');
const { ROLE_NAMES } = require('../lib/auth');
const { resetPassword } = require('../lib/password');
const app = express.Router();

const db = () => app.connection.promise();

const TYPE_NAMES = { CONTRACTOR: 'Contractor', SUPPLIER: 'Supplier', INSPECTION: 'Inspection company' };
const BADGES = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger' };

// ---------- the list of all companies (waiting companies first) ----------
const SELECT_COMPANIES = `
    SELECT o.org_id AS ID, o.org_name AS name, o.org_type AS type, o.status AS status,
           o.phone AS phone, o.email AS email, o.address AS address,
           (SELECT COUNT(*) FROM organization x WHERE x.org_name = o.org_name AND x.org_id <> o.org_id) AS sameName,
           DATE_FORMAT(o.created_at, '%Y-%m-%d') AS registered,
           (SELECT COUNT(*) FROM user_account u WHERE u.org_id = o.org_id AND u.role <> 'COMPANY') AS users,
           (SELECT COUNT(*) FROM org_document d WHERE d.org_id = o.org_id) AS documents
    FROM organization o
    WHERE 1 = 1`;

// A company "has an account" when somebody registered for it. The 500 companies of the given data have none until somebody does.
const HAS_ACCOUNT = 'EXISTS (SELECT 1 FROM user_account u WHERE u.org_id = o.org_id)';
const HAS_SAME_NAME = 'EXISTS (SELECT 1 FROM organization x WHERE x.org_name = o.org_name AND x.org_id <> o.org_id)';

const LIST = {
    search: ['o.org_id', 'o.org_name', 'o.email', 'o.phone', 'o.address'],
    filters: [
        { name: 'type', label: 'type', allLabel: 'All types', options: [
            { value: 'CONTRACTOR', label: TYPE_NAMES.CONTRACTOR, sql: "o.org_type = 'CONTRACTOR'" },
            { value: 'SUPPLIER', label: TYPE_NAMES.SUPPLIER, sql: "o.org_type = 'SUPPLIER'" },
            { value: 'INSPECTION', label: TYPE_NAMES.INSPECTION, sql: "o.org_type = 'INSPECTION'" }] },
        // The normal view: the companies that are in use (they have an account) and the ones that wait for the approval.
        { name: 'scope', label: 'accounts', default: 'registered', options: [
            { value: 'registered', label: 'With an account', sql: "o.status = 'PENDING' OR " + HAS_ACCOUNT },
            { value: 'all', label: 'All companies' },
            { value: 'none', label: 'Without an account', sql: 'NOT ' + HAS_ACCOUNT },
            { value: 'samename', label: 'Same name as another', sql: HAS_SAME_NAME }] }
    ],
    statuses: Object.keys(BADGES),
    statusColumn: 'o.status',
    sorts: { ID: 'o.org_id', name: 'o.org_name', type: 'o.org_type', status: "FIELD(o.status, 'PENDING', 'REJECTED', 'APPROVED')",
             registered: 'o.created_at', users: 'users' },
    tieBreak: 'o.org_id',
    defaultOrder: "FIELD(o.status, 'PENDING', 'REJECTED', 'APPROVED'), o.created_at DESC, o.org_name"
};

function prepare(row) {
    row.typeName = TYPE_NAMES[row.type];
    row.badge = BADGES[row.status];
    row.encodedName = encodeURIComponent(row.name || '');      // for the link "more with this name"
    return row;
}

app.get('/', async (req, res) => {
    const result = await readList(db(), req, LIST, SELECT_COMPANIES, [], prepare);
    const [[waiting]] = await db().execute("SELECT COUNT(*) AS n FROM organization WHERE status = 'PENDING'");
    result.pending = Number(waiting.n);
    result.pendingMany = result.pending > 1;
    // In the normal view the companies without an account are not shown: tell how many they are, so that nobody thinks they are lost.
    const scope = result.list.filters.find(f => f.name === 'scope');
    if (scope.value === 'registered') {
        const [[hidden]] = await db().execute("SELECT COUNT(*) AS n FROM organization o WHERE o.status <> 'PENDING' AND NOT " + HAS_ACCOUNT);
        result.hidden = Number(hidden.n);
    }
    res.render('admin/index', result);
});

// ---------- the page of one company ----------
const USERS_SHOWN = 200;
const PRODUCTS_SHOWN = 10;
async function showCompany(req, res, message, kind, seconds) {
    // 註冊日期由 MySQL 以台灣時間（連線時區 +08:00）格式化，與公司列表一致 / The date of registration is formatted by MySQL in Taiwan time (connection time zone +08:00), as in the list of companies
    const [orgs] = await db().execute("SELECT *, DATE_FORMAT(created_at, '%Y-%m-%d') AS registered FROM organization WHERE org_id = ?", [req.params.id]);
    if (orgs.length === 0) return fail(res, 'Company not found.', 404);
    const org = prepare({ ID: orgs[0].org_id, name: orgs[0].org_name, type: orgs[0].org_type, status: orgs[0].status });
    Object.assign(org, {
        address: orgs[0].address, phone: orgs[0].phone, email: orgs[0].email, note: orgs[0].review_note,
        registered: orgs[0].registered,
        isPending: orgs[0].status === 'PENDING', isApproved: orgs[0].status === 'APPROVED', isRejected: orgs[0].status === 'REJECTED'
    });

    // Other companies with the same name (the administrator can check before the approval that it is not a second registration of one company).
    const [sameName] = await db().execute(
        `SELECT o.org_id AS ID, o.org_type AS type, o.status AS status, o.phone AS phone, o.email AS email, o.address AS address,
                (SELECT COUNT(*) FROM user_account u WHERE u.org_id = o.org_id AND u.role <> 'COMPANY') AS users
         FROM organization o WHERE o.org_name = ? AND o.org_id <> ? ORDER BY o.org_id LIMIT 20`, [orgs[0].org_name, req.params.id]);
    sameName.forEach(prepare);

    const [accounts] = await db().execute(
        "SELECT user_id AS ID, full_name AS name, email, active FROM user_account WHERE org_id = ? AND role = 'COMPANY' ORDER BY user_id", [req.params.id]);
    const [documents] = await db().execute(
        'SELECT document_id AS id, file_name AS name, file_type AS type, file_size AS size, DATE_FORMAT(uploaded_at, \'%Y-%m-%d\') AS uploaded FROM org_document WHERE org_id = ? ORDER BY document_id', [req.params.id]);
    documents.forEach(d => { d.kb = Math.max(1, Math.round(d.size / 1024)); });
    const [users] = await db().execute(
        "SELECT full_name AS name, email, role, active, status FROM user_account WHERE org_id = ? AND role <> 'COMPANY' ORDER BY full_name LIMIT " + USERS_SHOWN, [req.params.id]);
    users.forEach(u => {
        u.roleName = ROLE_NAMES[u.role]; u.isActive = (u.active === 1);
        u.isWaiting = (u.status === 'PENDING'); u.isRejected = (u.status === 'REJECTED');
    });
    const [[counted]] = await db().execute("SELECT COUNT(*) AS n FROM user_account WHERE org_id = ? AND role <> 'COMPANY'", [req.params.id]);

    // A supplier: its products (the first ones here, all of them with search and paging at /admin/products/company/:id).
    let products = null;
    if (orgs[0].org_type === 'SUPPLIER') {
        const [[n]] = await db().execute('SELECT COUNT(*) AS total, COALESCE(SUM(active), 0) AS listed FROM supplier_product WHERE org_id = ?', [req.params.id]);
        const [rows] = await db().execute(
            `SELECT m.material_name AS material, m.unit AS unit, sp.active AS active,
                    IF(sp.price_min = ROUND(sp.price_min), FORMAT(sp.price_min, 0), FORMAT(sp.price_min, 2)) AS priceMin,
                    IF(sp.price_max = ROUND(sp.price_max), FORMAT(sp.price_max, 0), FORMAT(sp.price_max, 2)) AS priceMax,
                    sp.price_min = sp.price_max AS samePrice
             FROM supplier_product sp JOIN material m ON m.material_id = sp.material_id
             WHERE sp.org_id = ? ORDER BY sp.active DESC, m.material_name LIMIT ` + PRODUCTS_SHOWN, [req.params.id]);
        rows.forEach(r => { r.isListed = (r.active === 1); r.samePrice = (Number(r.samePrice) === 1); });
        products = { rows: rows, total: Number(n.total), listed: Number(n.listed), unlisted: Number(n.total) - Number(n.listed),
                     more: Number(n.total) > rows.length };
    }

    res.render('admin/company', { org: org, products: products, sameName: sameName, sameNameMany: sameName.length > 1, accounts: accounts, documents: documents, users: users,
                                  userTotal: Number(counted.n), moreUsers: Number(counted.n) > users.length, message: message, kind: kind, seconds: seconds });
}

// A temporary password for a company account that forgot its password (shown once, for the administrator to pass on).
app.put('/companies/:id/accounts/:userId/password', async (req, res) => {
    const temporary = await resetPassword(db(), req.params.userId, "org_id = ? AND role = 'COMPANY'", [req.params.id]);
    if (!temporary) return fail(res, 'Company account not found.', 404);
    await showCompany(req, res, 'Temporary password of the company account: ' + temporary + ' . Give it to the company now (it is shown only once); '
        + 'it must be changed after the sign in.', 'warning', 120);
});

app.get('/companies/:id', async (req, res) => {
    await showCompany(req, res);
});

// Approve (also possible after a rejection) or reject a company. A company that is not approved cannot be used: nobody of it can sign in,
// and it is not in the lists of the registration.
app.post('/companies/:id/approve', async (req, res) => {
    try {
        const [result] = await db().execute("UPDATE organization SET status = 'APPROVED', review_note = NULL WHERE org_id = ?", [req.params.id]);
        if (result.affectedRows === 0) return fail(res, 'Company not found.', 404);
        await showCompany(req, res, 'The company is approved. Its users can sign in.', 'success');
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

app.post('/companies/:id/reject', async (req, res) => {
    const note = String(req.body.note || '').trim();
    if (note.length > 200) return fail(res, 'The reason can have at most 200 characters.');
    try {
        const [result] = await db().execute("UPDATE organization SET status = 'REJECTED', review_note = ? WHERE org_id = ?", [note || null, req.params.id]);
        if (result.affectedRows === 0) return fail(res, 'Company not found.', 404);
        await showCompany(req, res, 'The company is rejected. Nobody of it can sign in.', 'success');
    }
    catch (err) {
        fail(res, sqlMessage(err, req));
    }
});

module.exports = app;
