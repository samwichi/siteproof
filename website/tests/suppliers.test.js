// Supplier Ratings, the page of the contractor project manager (routes/suppliers.js): the list of the suppliers that delivered
// to the projects of his company, with his company's rating, the rating of all contractors and the accepted value;
// and the detail of one supplier (master-detail).
// Uses the test database siteproof_test like the other system tests. Without MySQL the tests are skipped.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const testDatabase = require('./helpers/testDatabase');
const { Browser } = require('./helpers/browser');

let skip = null;
let app, server, db, world, baseUrl;
const users = {};

const OTHER = '90000606';               // a second supplier of Test Contractor
const SECOND = '90000707';              // a second contractor, with its own project

before(async () => {
    skip = await testDatabase.available();
    if (skip) return;
    world = await testDatabase.create();
    process.env.DB_NAME = testDatabase.NAME;
    app = require('../app');
    db = app.db;
    await db.query(`INSERT INTO organization (org_id, org_name, org_type, status) VALUES
        ('${OTHER}', 'Other Supplier', 'SUPPLIER', 'APPROVED'), ('${SECOND}', 'Second Contractor', 'CONTRACTOR', 'APPROVED')`);
    await db.query(`INSERT INTO project (org_id, project_name, retention_rate) VALUES ('${SECOND}', 'Second Tower', 0.050)`);
    const [[second]] = await db.query(`SELECT project_id FROM project WHERE org_id = '${SECOND}'`);
    const [[pm]] = await db.execute("SELECT user_id, password FROM user_account WHERE email = 'pm@test.example.com'");
    const [[inspector]] = await db.execute("SELECT user_id FROM user_account WHERE email = 'inspector@test.example.com'");
    await db.execute(`INSERT INTO user_account (org_id, full_name, email, password, role) VALUES ('${SECOND}', 'Second PM', 'pm2@test.example.com', ?, 'CONTRACTOR_PM')`, [pm.password]);
    const [[pm2]] = await db.execute("SELECT user_id FROM user_account WHERE email = 'pm2@test.example.com'");

    // Deliveries (ordered 10, value NT$ 1,000 or 2,000):
    //   1. Test Supplier -> Test Contractor, completed: received 10, accepted 5 (half of the value), rated 4
    //   2. Test Supplier -> Test Contractor, scheduled
    //   3. Other Supplier -> Test Contractor, completed: all accepted, rated 2
    //   4. Test Supplier -> Second Contractor, completed: all accepted, rated 2 (counts only in "all contractors")
    const at = (project, org, value, days, status, by) => `(${project}, '${org}', '${world.materialId}', ${by}, 10, ${value},
        CURDATE() + INTERVAL ${days} DAY + INTERVAL 9 HOUR, CURDATE() + INTERVAL ${days} DAY + INTERVAL 12 HOUR, '${status}')`;
    await db.query(`INSERT INTO delivery (project_id, org_id, material_id, created_by, ordered_quantity, delivery_value, slot_start, slot_end, status) VALUES
        ${at(world.projectId, world.supplierId, 1000, -5, 'COMPLETED', pm.user_id)}, ${at(world.projectId, world.supplierId, 1000, 3, 'SCHEDULED', pm.user_id)},
        ${at(world.projectId, OTHER, 2000, -4, 'COMPLETED', pm.user_id)}, ${at(second.project_id, world.supplierId, 1000, -3, 'COMPLETED', pm2.user_id)}`);
    const [d] = await db.query('SELECT delivery_id FROM delivery ORDER BY delivery_id');
    await db.query(`INSERT INTO inspection (delivery_id, inspector_id, received_quantity, accepted_quantity, retention_rate) VALUES
        (${d[0].delivery_id}, ${inspector.user_id}, 10, 5, 0.050), (${d[2].delivery_id}, ${inspector.user_id}, 10, 10, 0.050),
        (${d[3].delivery_id}, ${inspector.user_id}, 10, 10, 0.050)`);
    await db.query(`INSERT INTO supplier_rating (delivery_id, rated_by, score) VALUES
        (${d[0].delivery_id}, ${pm.user_id}, 4), (${d[2].delivery_id}, ${pm.user_id}, 2), (${d[3].delivery_id}, ${pm2.user_id}, 2)`);
    world.deliveries = d.map(x => x.delivery_id);

    await new Promise(resolve => { server = app.listen(0, resolve); });
    baseUrl = 'http://127.0.0.1:' + server.address().port;
    for (const [name, email] of [['pm', 'pm'], ['pm2', 'pm2'], ['supplier', 'supplier']]) {
        users[name] = new Browser(baseUrl);
        await users[name].login(email + '@test.example.com', testDatabase.PASSWORD);
    }
});

after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    if (db) await db.end();
});

const guard = t => { if (skip) { t.skip(skip); return true; } return false; };
// The text of the table row (<tr>) that contains this name, without the HTML tags.
const rowOf = (body, name) => {
    const row = body.split('<tr').find(part => part.includes(name));
    assert.ok(row, 'row of ' + name);
    return row.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
};

test('only the contractor project manager can open Supplier ratings', async t => {
    if (guard(t)) return;
    assert.equal((await users.pm.get('/suppliers')).status, 200);
    assert.equal((await users.supplier.get('/suppliers')).status, 403);
    assert.equal((await new Browser(baseUrl).get('/suppliers')).hxRedirect, '/login');
});

test('the list: the rating of the company, of all contractors and the accepted value', async t => {
    if (guard(t)) return;
    const body = (await users.pm.get('/suppliers')).body;
    const mine = rowOf(body, 'Test Supplier');
    assert.ok(mine.includes(' 2 '), 'two deliveries to Test Contractor (not the one to Second Contractor)');
    assert.ok(mine.includes('4.0') && mine.includes('1 rating'), 'the company rated it 4');
    assert.ok(mine.includes('3.0 / 5'), 'all contractors: (4 + 2) / 2');
    assert.ok(mine.includes('50%'), 'accepted 5 of 10: half of the value');
    const other = rowOf(body, 'Other Supplier');
    assert.ok(other.includes('2.0') && other.includes('100%'));
    assert.ok(body.indexOf('Test Supplier') < body.indexOf('Other Supplier'), 'the best rated first');
});

test('another contractor sees only the suppliers of its own projects', async t => {
    if (guard(t)) return;
    const body = (await users.pm2.get('/suppliers')).body;
    assert.ok(!body.includes('Other Supplier'));
    const row = rowOf(body, 'Test Supplier');
    assert.ok(row.includes('2.0') && row.includes('3.0 / 5'), 'its own rating 2, all contractors 3');
});

test('search and sorting of the list', async t => {
    if (guard(t)) return;
    const found = (await users.pm.get('/suppliers?q=other')).body;
    assert.ok(found.includes('Other Supplier') && !found.includes('Test Supplier'));
    const sorted = (await users.pm.get('/suppliers?sort=average&dir=asc')).body;
    assert.ok(sorted.indexOf('Other Supplier') < sorted.indexOf('Test Supplier'), 'the lowest rating first');
});

test('the detail: the cards count all contractors, the table only the deliveries to the company', async t => {
    if (guard(t)) return;
    const body = (await users.pm.get('/suppliers/' + world.supplierId)).body;
    assert.ok(body.includes('Number of ratings: 2'), 'both ratings, also the one of Second Contractor');
    assert.ok(body.includes('3.0'));
    const [mine1, mine2, , theirs] = world.deliveries;
    assert.ok(body.includes('href="/deliveries/' + mine1 + '"') && body.includes('href="/deliveries/' + mine2 + '"'));
    assert.ok(!body.includes('href="/deliveries/' + theirs + '"'), 'not the delivery to Second Contractor');
    assert.ok(body.includes('Partially accepted'));
});

test('a company that is not a supplier, or an id that does not exist, is not found', async t => {
    if (guard(t)) return;
    assert.equal((await users.pm.get('/suppliers/90000101')).status, 404, 'a contractor');
    assert.equal((await users.pm.get('/suppliers/99999999')).status, 404);
    assert.equal((await users.pm.get('/suppliers/abc')).status, 404);
});

test('the RFQ invite list shows the ratings and puts the suppliers that the company rated best first', async t => {
    if (guard(t)) return;
    // Both suppliers offer the material of the RFQ, so only the ratings decide the order: Test Supplier (4 from the company) first.
    await db.query(`INSERT INTO supplier_product (org_id, material_id, price_min, price_max) VALUES
        ('${world.supplierId}', '${world.materialId}', 100, 120), ('${OTHER}', '${world.materialId}', 90, 110)`);
    const [[pm]] = await db.execute("SELECT user_id FROM user_account WHERE email = 'pm@test.example.com'");
    const [rfq] = await db.query(`INSERT INTO rfq (project_id, created_by, title, slot_start, slot_end, due_date) VALUES
        (${world.projectId}, ${pm.user_id}, 'Rebar for the slab', CURDATE() + INTERVAL 20 DAY + INTERVAL 8 HOUR,
         CURDATE() + INTERVAL 20 DAY + INTERVAL 10 HOUR, CURDATE() + INTERVAL 10 DAY)`);
    await db.query(`INSERT INTO rfq_item (rfq_id, material_id, quantity) VALUES (${rfq.insertId}, '${world.materialId}', 5)`);
    const body = (await users.pm.get('/rfqs/' + rfq.insertId + '/suppliers?q=Supplier')).body;
    const mine = body.split('<option').find(o => o.includes('Test Supplier'));
    const other = body.split('<option').find(o => o.includes('Other Supplier'));
    assert.ok(mine.includes('your rating ★ 4.0') && mine.includes('all contractors ★ 3.0'), mine);
    assert.ok(other.includes('your rating ★ 2.0'), other);
    assert.ok(body.indexOf('Test Supplier') < body.indexOf('Other Supplier'), 'the best rated by the company first');
    // Remove the RFQ again (the list of RFQs is not part of these tests).
    await db.execute('DELETE FROM rfq_item WHERE rfq_id = ?', [rfq.insertId]);
    await db.execute('DELETE FROM rfq WHERE rfq_id = ?', [rfq.insertId]);
});
