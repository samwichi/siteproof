// Helpers to answer HTMX requests with a message in div#toast (see views/toast.hbs).

// Error: the main swap is skipped (HX-Reswap: none), so the form or table row that the user is working on stays on the screen.
function fail(res, message, status = 400) {
    res.status(status).set('HX-Reswap', 'none').render('toast', { message: message, kind: 'danger', seconds: 10 });
}

// Turn a MySQL error into a short message for the user. The technical text of the database stays in the log only
// (it can show table and column names, and the user cannot do anything with it).
// 訊息在 locales/*.json 的 sql.*，依使用者的語言顯示；沒傳 req 就用英文 / The messages are sql.* of locales/*.json, in the language of the user; without req, in English
const i18n = require('./i18n');
const SQL_KEYS = {
    1062: 'sql.1062', 1264: 'sql.1264', 1292: 'sql.1292', 1366: 'sql.1366', 1406: 'sql.1406', 1451: 'sql.1451', 1452: 'sql.1452',
    3819: 'sql.range',      // CHECK rule (MySQL)
    4025: 'sql.range'       // CHECK rule (MariaDB)
};
function sqlMessage(err, req) {
    console.log('SQL error: ', err);
    const key = SQL_KEYS[err.errno] || 'sql.other';
    return req && req.t ? req.t(key) : i18n.translate(i18n.DEFAULT, key);
}

module.exports = { fail, sqlMessage };
