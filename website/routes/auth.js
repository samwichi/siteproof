// UC1: sign in with a role-based account.
const express = require('express');
const bcrypt = require('bcryptjs');
const { setLoginCookie, HOME_PAGES } = require('../lib/auth');
const limit = require('../lib/loginLimit');
const demo = require('../lib/demo');
const app = express.Router();

// The messages of the login page are in locales/*.json (login.errors.*). The text of a rejection comes from the administrator (a signed cookie keeps it for one request).
// 登入頁的錯誤代碼 / The error codes of the login page
const ERRORS = ['wrong', 'inactive', 'pending', 'rejected', 'userPending', 'userRejected'];

// The login form (a fragment shown inside main#main).
app.get('/login', (req, res) => {
    const minutes = Math.max(1, Math.min(15, Number(req.query.minutes) || 15));
    // 用使用者選的語言顯示 / In the language that the user chose
    const error = req.query.error === 'locked'
        ? req.t(minutes === 1 ? 'login.errors.lockedOne' : 'login.errors.lockedMany', { minutes: minutes })
        : (ERRORS.includes(req.query.error) ? req.t('login.errors.' + req.query.error) : undefined);
    const note = req.signedCookies.loginNote;
    if (note) res.clearCookie('loginNote');
    // 示範模式時，介紹頁的「用這個帳號登入」帶 ?email= 過來，先填好帳號（只填示範帳號，密碼不放在網址裡）
    // In demo mode the button of the intro page comes with ?email=: the e-mail is filled in (only a demo account; the password is never in the address)
    res.render('login', { error: error, note: req.query.error === 'rejected' ? note : null, registered: req.query.registered, demoEmail: demo.loginEmail(req.query.email) });
});

// Check the e-mail and password (stored as a bcrypt hash in user_account).
app.post('/login', async (req, res) => {
    const email = String(req.body.email || '').trim();
    const minutes = limit.lockedMinutes(email, req.ip);
    if (minutes) return res.redirect('/login?error=locked&minutes=' + minutes);
    const SQL = `SELECT u.user_id, u.org_id, u.full_name, u.password, u.role, u.active, u.status AS user_status, u.must_change_password, o.status, o.review_note
                 FROM user_account u LEFT JOIN organization o ON o.org_id = u.org_id
                 WHERE u.email = ?`;
    const [rows] = await app.connection.promise().execute(SQL, [email]);

    const ok = rows.length === 1 && await bcrypt.compare(String(req.body.password || ''), rows[0].password);
    if (!ok) {
        limit.recordFailure(email, req.ip);
        return res.redirect('/login?error=wrong');
    }
    limit.recordSuccess(email);

    // The password is right. Now: is the account allowed to work? (The administrator belongs to no company.)
    const u = rows[0];
    if (u.user_status === 'PENDING') return res.redirect('/login?error=userPending');
    if (u.user_status === 'REJECTED') return res.redirect('/login?error=userRejected');
    if (u.active !== 1) return res.redirect('/login?error=inactive');
    if (u.role !== 'ADMIN' && u.status === 'PENDING') return res.redirect('/login?error=pending');
    if (u.role !== 'ADMIN' && u.status === 'REJECTED') {
        if (u.review_note) res.cookie('loginNote', u.review_note, { signed: true, maxAge: 60000, httpOnly: true, sameSite: 'lax' });
        return res.redirect('/login?error=rejected');
    }

    setLoginCookie(res, u);
    if (u.must_change_password === 1) return res.redirect('/account');   // signed in with a temporary password: change it first
    res.redirect(HOME_PAGES[u.role] || '/');         // each role starts on its own page
});

app.post('/logout', (req, res) => {
    res.clearCookie('user');
    res.redirect('/');
});

module.exports = app;
