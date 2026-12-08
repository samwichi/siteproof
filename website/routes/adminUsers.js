// The administrator sees all users and the company of each one (mounted at /admin/users).
const express = require('express');
const { readList } = require('../lib/listing');
const { ROLE_NAMES } = require('../lib/auth');
const app = express.Router();

const SELECT_USERS = `
    SELECT u.user_id AS ID, u.full_name AS name, u.email AS email, u.role AS role, u.active AS active, u.status AS approval,
           u.org_id AS orgId, o.org_name AS company, DATE_FORMAT(u.created_at, '%Y-%m-%d') AS registered
    FROM user_account u LEFT JOIN organization o ON o.org_id = u.org_id
    WHERE 1 = 1`;

const LIST = {
    search: ['u.full_name', 'u.email', 'o.org_name'],
    statuses: Object.keys(ROLE_NAMES),
    statusColumn: 'u.role',
    sorts: { name: 'u.full_name', email: 'u.email', role: 'u.role', company: 'o.org_name', status: 'u.active', registered: 'u.created_at' },
    tieBreak: 'u.user_id',
    defaultOrder: 'o.org_name, u.full_name',
    statusPrefix: 'roles'           // 這個清單的「狀態」其實是角色 / The "statuses" of this list are the roles
};

function prepare(row) {
    row.isActive = (row.active === 1);
    row.isWaiting = (row.approval === 'PENDING');
    row.isRejected = (row.approval === 'REJECTED');
    return row;
}

app.get('/', async (req, res) => {
    // 篩選選單的文字依使用者的語言 / The texts of the filter in the language of the user
    const list = Object.assign({}, LIST, { filterLabel: req.t('admin.users.roleFilter'), allLabel: req.t('admin.users.allRoles') });
    res.render('admin/users', await readList(app.connection.promise(), req, list, SELECT_USERS, [], prepare));
});

module.exports = app;
