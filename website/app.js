const express = require('express');
const mysql = require('mysql2');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const { engine } = require('express-handlebars');

const configs = require('./config');
const { loadUser, requireRole } = require('./lib/auth');
const { fail } = require('./lib/respond');
const { cookieSecret } = require('./lib/secret');
const i18n = require('./lib/i18n');
const { breakable } = require('./lib/breakable');   // 電子郵件只在 @ 和 . 換行 / E-mail wraps only at @ and .

const app = express();

// ---- Template engine (same options as the HTMX laboratory) ----
// {{t "key"}} 翻譯介面文字（lib/i18n.js）/ {{t "key"}} translates a text of the interface (lib/i18n.js)
app.engine('hbs', engine({
    extname: '.hbs',
    defaultLayout: false,
    partialsDir: 'views',
    helpers: { t: i18n.helper, statusLabel: i18n.statusHelper, breakable: breakable }
}));
app.set('view engine', 'hbs');
app.set('views', './views');

// ---- Middleware ----
// 壓縮文字回應（HTML、CSS、JS），Bootstrap 的 CSS 約從 230 KB 降到 30 KB；圖片、PDF 本來就壓縮過，會自動略過
// Compress the text responses (HTML, CSS, JS): the CSS of Bootstrap goes from about 230 KB to 30 KB; images and PDFs are already compressed and are skipped
app.use(compression());
app.use(express.urlencoded({ extended: true }));
// Express 5 leaves req.body undefined when a request has no body; an empty object lets the routes read req.body.x without an error.
app.use((req, res, next) => { req.body = req.body || {}; next(); });
app.use(cookieParser(cookieSecret(configs.cookieSecret)));      // never the public example (lib/secret.js)
app.use(express.static('public'));
// 套件檔（htmx、Bootstrap、圖示字型）只有升級套件時才會變，瀏覽器可以直接用快取一天，不用每次回伺服器確認；
// public/ 裡我們自己的 CSS、JS 常常改，維持每次確認（max-age=0 加 ETag）
// The package files (htmx, Bootstrap, the icon font) change only when a package is upgraded, so the browser may use its copy for a day
// without asking the server again; our own CSS and JS in public/ change often and are still checked every time (max-age=0 with an ETag)
const PACKAGE_FILES = { maxAge: '1d' };
app.use(express.static('node_modules/htmx.org/dist', PACKAGE_FILES));
app.use(express.static('node_modules/bootstrap/dist/css', PACKAGE_FILES));
app.use(express.static('node_modules/bootstrap/dist/js', PACKAGE_FILES));
app.use(express.static('node_modules/bootstrap-icons/font', PACKAGE_FILES));

// ---- 介面語言（cookie "lang"，預設英文）/ Language of the interface (cookie "lang", English by default) ----
app.use(i18n.middleware);
// 導覽列的「EN｜中」是一般表單（POST，不是 GET，因為它會改 cookie）；存好後重新載入原本那一頁，整頁連同導覽列一起換語言
// The "EN | 中" of the navbar is a normal form (POST, not GET, because it changes a cookie); then the same page is loaded again, with the navbar, in the new language
app.post('/lang', (req, res) => {
    i18n.remember(res, req.body.lang);
    // 只接受本站的路徑，避免被拿來轉址到別的網站 / Only a path of this website, so that it cannot send the user to another website
    let back = '/';
    try {
        const from = new URL(req.get('Referer') || '/', 'http://' + req.get('Host'));
        if (from.host === req.get('Host')) back = from.pathname + from.search;
    }
    catch (err) { /* 看不懂的 Referer 就回首頁 / A Referer that cannot be read: the home page */ }
    res.redirect(back.startsWith('/') && !back.startsWith('//') ? back : '/');
});

// ---- Database: a connection pool (laboratory section 9.4) ----
// The MySQL container runs on UTC, but the users are in Taiwan: every connection uses Taiwan time (UTC+8, no summer time),
// so NOW(), CURDATE() and the stored times are the times that the users see on their clock.
const TIME_ZONE = '+08:00';
// DB_NAME (optional) chooses another database, e.g. siteproof_test for the automated tests (tests/closedLoop.test.js).
const dbConfig = Object.assign({ timezone: TIME_ZONE }, configs.db, process.env.DB_NAME ? { database: process.env.DB_NAME } : {});
const connection = mysql.createPool(dbConfig);
connection.on('connection', conn => conn.query("SET time_zone = '" + TIME_ZONE + "'"));
app.use(loadUser(connection.promise()));   // who is logged in? (req.user)
connection.query('SELECT 1', (err) => {
    if (err) {
        console.log('Error connecting to database: ', err);
        process.exit();
    }
    else {
        console.log('Connected to database');
    }
});

// ---- A normal link (not HTMX), so it must be before the wildcard route: the administrator opens a proof document of a company ----
const adminDocuments = require('./routes/adminDocuments');
adminDocuments.connection = connection;
app.use('/admin/documents', requireRole('ADMIN'), adminDocuments);

// ---- The same for the file of a quality document (supplier, contractor, inspector) ----
const files = require('./routes/files');
files.connection = connection;
app.use('/files/document', requireRole('CONTRACTOR_PM', 'SUPPLIER', 'INSPECTOR'), files);

// ---- Homepage and the wildcard route (partial page updates, see laboratory section 5) ----
// The Home page of a contractor project manager is the shop (routes/shop.js); the other roles (except the supplier) get the short welcome text.
const shop = require('./routes/shop');
shop.connection = connection;
// The Home page of a supplier is the seller center (routes/seller.js).
const seller = require('./routes/seller');
seller.connection = connection;
const demo = require('./lib/demo');
app.get('/', (req, res, next) => {
    // 沒登入時的介紹頁在示範模式（DEMO_MODE）列出示範帳號（lib/demo.js）/ The intro page lists the demo accounts in demo mode (lib/demo.js)
    if (!res.locals.user) res.locals.demoAccounts = demo.accounts();
    if (req.get('HX-Request') && res.locals.isContractor) {
        shop.showHome(req, res).catch(next);
    }
    else if (req.get('HX-Request') && res.locals.isSupplier) {
        seller.showCenter(req, res).catch(next);
    }
    else if (req.get('HX-Request')) {
        res.render('home');
    }
    // 承包商、供應商重新整理或直接打開首頁：跟其他頁一樣，外框載入後再用 HTMX 拿商城／供應商中心（上面的分支），不然會看到別的角色用的歡迎文字
    // A contractor or a supplier reloads or opens the Home page: like every other page, the shell then asks HTMX for the shop / seller center
    // (the branches above); otherwise they would see the welcome text of the other roles
    else if (res.locals.isContractor || res.locals.isSupplier) {
        res.render('index', { title: 'SiteProof', where: '/' });
    }
    else {
        res.render('index', { title: 'SiteProof' });
    }
});

// A normal browser request (reload, bookmark) gets the full page; the page then asks HTMX for the missing content (where).
app.get(/.*/, (req, res, next) => {
    if (req.get('HX-Request')) {
        next();
    }
    else {
        res.render('index', { title: 'SiteProof', where: req.url });
    }
});

// ---- Routers. Each router gets the database connection from here. ----
const auth = require('./routes/auth');
auth.connection = connection;
app.use('/', auth);

const deliveries = require('./routes/deliveries');
deliveries.connection = connection;
app.use('/deliveries', requireRole('CONTRACTOR_PM'), deliveries);

app.use('/shop', requireRole('CONTRACTOR_PM'), shop);

const rfqs = require('./routes/rfqs');
rfqs.connection = connection;
app.use('/rfqs', requireRole('CONTRACTOR_PM'), rfqs);

const catalog = require('./routes/catalog');
catalog.connection = connection;
app.use('/catalog', requireRole('CONTRACTOR_PM'), catalog);

const inspections = require('./routes/inspections');
inspections.connection = connection;
app.use('/inspections', requireRole('INSPECTOR'), inspections);

const ratings = require('./routes/ratings');
ratings.connection = connection;
app.use('/ratings', requireRole('CONTRACTOR_PM'), ratings);

const suppliers = require('./routes/suppliers');
suppliers.connection = connection;
app.use('/suppliers', requireRole('CONTRACTOR_PM'), suppliers);

const assigned = require('./routes/assigned');
assigned.connection = connection;
app.use('/assigned', requireRole('SUPPLIER'), assigned);

app.use('/seller', requireRole('SUPPLIER'), seller);

const quotations = require('./routes/quotations');
quotations.connection = connection;
app.use('/quotations', requireRole('SUPPLIER'), quotations);

const messages = require('./routes/messages');
messages.connection = connection;
app.use('/messages', requireRole('CONTRACTOR_PM', 'SUPPLIER', 'INSPECTOR'), messages);

const account = require('./routes/account');
account.connection = connection;
app.use('/account', requireRole('ADMIN', 'COMPANY', 'CONTRACTOR_PM', 'SUPPLIER', 'INSPECTOR'), account);

const notifications = require('./routes/notifications');
notifications.connection = connection;
app.use('/notifications', requireRole('ADMIN', 'COMPANY', 'CONTRACTOR_PM', 'SUPPLIER', 'INSPECTOR'), notifications);

const products = require('./routes/products');
products.connection = connection;
app.use('/products', requireRole('SUPPLIER'), products);

const history = require('./routes/history');
history.connection = connection;
app.use('/history', requireRole('SUPPLIER'), history);

const documents = require('./routes/documents');
documents.connection = connection;
app.use('/documents', requireRole('SUPPLIER'), documents);

const register = require('./routes/register');
register.connection = connection;
app.use('/register', register);

const projects = require('./routes/projects');
projects.connection = connection;
app.use('/projects', requireRole('COMPANY'), projects);          // only the company account of a contractor (checked in the router)

const company = require('./routes/company');
company.connection = connection;
// The overview of the company is mounted before /company, so /company/orders is not taken by the company router.
const companyOrders = require('./routes/companyOrders');
companyOrders.connection = connection;
app.use('/company/orders', requireRole('COMPANY'), companyOrders);
app.use('/company', requireRole('COMPANY'), company);

const adminUsers = require('./routes/adminUsers');
adminUsers.connection = connection;
app.use('/admin/users', requireRole('ADMIN'), adminUsers);       // before /admin, so that /admin does not catch it

const adminProducts = require('./routes/adminProducts');
adminProducts.connection = connection;
app.use('/admin/products', requireRole('ADMIN'), adminProducts); // before /admin, so that /admin does not catch it

const admin = require('./routes/admin');
admin.connection = connection;
app.use('/admin', requireRole('ADMIN'), admin);

// ---- Errors that nobody handled (for example a failed query inside an async route) ----
app.use((err, req, res, next) => {
    console.log('Unhandled error: ', err);
    fail(res, req.t('msg.common.serverError'), 500);
});

// Listen only when the file is started (node app.js, nodemon -L app.js); a test that loads it with require('../app')
// starts its own server on a free port (testing laboratory, section 3).
if (require.main === module) {
    const port = process.env.PORT || 80;
    app.listen(port, function () {
        console.log('Web server listening on port ' + port + '!');
    });
}
app.db = connection.promise();
module.exports = app;
