// 中英雙語的測試 / Tests of the two languages (lib/i18n.js, locales/*.json, POST /lang)
// 前半段只看檔案，不需要 MySQL；後半段走真的路由（跟 closedLoop.test.js 一樣，沒有 MySQL 就跳過）
// The first part only reads files and needs no MySQL; the second part uses the real routes (like closedLoop.test.js, skipped without MySQL)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const i18n = require('../lib/i18n');
const testDatabase = require('./helpers/testDatabase');
const { Browser } = require('./helpers/browser');

// 把巢狀物件攤平成 { "a.b": "text" } / Flatten the nested object into { "a.b": "text" }
function flat(obj, prefix = '') {
    return Object.entries(obj).reduce((all, [k, v]) =>
        Object.assign(all, typeof v === 'object' ? flat(v, prefix + k + '.') : { [prefix + k]: v }), {});
}
const en = flat(i18n.TEXTS.en);
const zh = flat(i18n.TEXTS['zh-TW']);
const placeholders = text => (text.match(/\{\w+\}/g) || []).sort();

// 所有 .hbs 與路由檔的內容 / The content of every .hbs and route file
function filesIn(dir, ext) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
        e.isDirectory() ? filesIn(path.join(dir, e.name), ext) : (e.name.endsWith(ext) ? [path.join(dir, e.name)] : []));
}

// ---------- 翻譯檔 / The translation files ----------

test('both languages have exactly the same keys', () => {
    assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
});

test('no translation is empty, and both languages use the same {placeholders}', () => {
    for (const key of Object.keys(en)) {
        assert.ok(en[key].trim() && zh[key].trim(), 'empty: ' + key);
        assert.deepEqual(placeholders(zh[key]), placeholders(en[key]), key);
    }
});

test('every key used in the templates and routes exists', () => {
    const views = filesIn(path.join(__dirname, '..', 'views'), '.hbs').map(f => fs.readFileSync(f, 'utf8')).join('\n');
    const routes = filesIn(path.join(__dirname, '..', 'routes'), '.js').map(f => fs.readFileSync(f, 'utf8')).join('\n');
    // {{t "a.b"}} 只有一段的才檢查（多段的如 {{t "roles" user.role}} 由下一個測試檢查）/ Only {{t "a.b"}} with one part
    // 也檢查子運算式 label=(t "cols.id") / Also the subexpressions label=(t "cols.id")
    const used = [...views.matchAll(/\{\{t "([\w.-]+)"(?:\s+\w+=[^}]*)?\}\}/g), ...views.matchAll(/\(t "([\w.-]+)"\)/g), ...routes.matchAll(/req\.t\('([\w.-]+)'\s*[,)]/g)].map(m => m[1]);
    // 組出來的 key（例：'login.errors.' + 代碼）不在這裡檢查 / Keys that are put together (e.g. 'login.errors.' + code) are not checked here
    assert.ok(used.length > 0);
    // 單複數的 key 只寫 xxxOne / xxxMany，用的時候給 n / A key with one and many forms has only xxxOne / xxxMany and is used with n
    for (const key of used) assert.ok(key in en || ((key + 'One') in en && (key + 'Many') in en), 'missing in en.json: ' + key);
});

test('every role has a name', () => {
    for (const role of ['CONTRACTOR_PM', 'SUPPLIER', 'INSPECTOR', 'COMPANY', 'ADMIN']) assert.ok(('roles.' + role) in en, role);
});

test('translate: the values are filled in, a missing text falls back to English, then to the key', () => {
    assert.equal(i18n.translate('zh-TW', 'login.errors.lockedMany', { minutes: 7 }), '密碼錯誤次數太多，為了安全已暫時鎖定登入，請 7 分鐘後再試。');
    assert.equal(i18n.translate('fr', 'nav.home'), 'Home', 'an unknown language gives English');
    assert.equal(i18n.translate('zh-TW', 'no.such.key'), 'no.such.key');
    assert.equal(i18n.translate('en', 'products.days', { n: 1 }), '1 day', 'n = 1 uses the One form');
    assert.equal(i18n.translate('en', 'products.days', { n: 3 }), '3 days', 'other n use the Many form');
});

// ---------- 共用元件 / Shared pieces ----------

test('status codes are shown in the language of the user, unknown codes as they are', () => {
    assert.equal(i18n.label('zh-TW', 'IN_TRANSIT'), '運送中');
    assert.equal(i18n.label('zh-TW', 'NOT CHOSEN'), '未得標', 'codes with a space');
    assert.equal(i18n.label('en', 'IN_TRANSIT'), 'On the way', 'English shows words, not the code');
    assert.equal(i18n.label('en', 'NOT CHOSEN'), 'Not chosen');
    // 英文的狀態沒有一個還是代碼本身 / No English status is still the code itself
    const en = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', 'en.json'), 'utf8')).status;
    for (const [code, name] of Object.entries(en)) assert.notEqual(name, code, code + ' needs an English name');
    assert.equal(i18n.label('zh-TW', 'SUPPLIER', 'roles'), '供應商');
    assert.equal(i18n.label('zh-TW', 'SOMETHING_NEW'), 'SOMETHING_NEW');
});

test('every status code of the routes has a name', () => {
    // 各路由 BADGES、清單 statuses 用到的代碼 / The codes of the BADGES and list statuses of the routes
    const routes = filesIn(path.join(__dirname, '..', 'routes'), '.js').map(f => fs.readFileSync(f, 'utf8')).join('\n');
    const codes = new Set();
    for (const m of routes.matchAll(/const BADGES = \{([^}]*)\}/g)) for (const c of m[1].matchAll(/'?([A-Z][A-Z_ ]+)'?\s*:/g)) codes.add(c[1].trim());
    for (const m of routes.matchAll(/statuses: \[([^\]]*)\]/g)) for (const c of m[1].matchAll(/'([^']+)'/g)) codes.add(c[1]);
    assert.ok(codes.size > 15, 'found ' + codes.size);
    for (const code of codes) assert.ok(('status.' + code) in en, 'missing status.' + code);
});

test('every document type has a name', () => {
    // routes/documents.js 的 DOC_TYPES 存在資料庫裡，畫面用 {{t "docTypes" docType}} 顯示 / The DOC_TYPES are stored in the database and shown with {{t "docTypes" docType}}
    const route = fs.readFileSync(path.join(__dirname, '..', 'routes', 'documents.js'), 'utf8');
    const types = [...route.match(/const DOC_TYPES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
    assert.ok(types.length > 3);
    for (const type of types) assert.ok(('docTypes.' + type) in en, 'missing docTypes.' + type);
});

test('every event of the delivery history has a name, and the inspection decisions too', () => {
    // lib/events.js 的代碼存在資料庫裡，明細頁用 req.label(代碼, 'events') 顯示 / The codes are stored in the database and shown with req.label(code, 'events')
    const codes = Object.keys(require('../lib/events').EVENTS);
    assert.ok(codes.length > 10);
    for (const code of codes) assert.ok(('events.' + code) in en, 'missing events.' + code);
    for (const d of ['accepted', 'partial', 'rejected']) assert.ok(('contractor.deliveries.decisions.' + d) in en, d);
    assert.equal(i18n.translate('zh-TW', 'contractor.deliveries.late', { time: i18n.translate('zh-TW', 'contractor.deliveries.hoursMinutes', { h: 1, m: 5 }) }), '晚到 1 小時 5 分');
});

test('database errors are told in the language of the user, without SQL details', () => {
    const { sqlMessage } = require('../lib/respond');
    const log = console.log;
    console.log = () => {};                          // sqlMessage 會把技術細節寫進 log / sqlMessage writes the details to the log
    try {
        const zhReq = { t: key => i18n.translate('zh-TW', key) };
        assert.equal(sqlMessage({ errno: 1062, sqlMessage: "Duplicate entry 'x' for key 'project.name'" }, zhReq), '這筆資料已經存在。');
        assert.equal(sqlMessage({ errno: 3819 }, zhReq), '有數值超出允許的範圍，請檢查數字與日期。');
        assert.equal(sqlMessage({ errno: 9999 }), 'The database could not save this. Please check the values and try again.', 'no req: English');
    }
    finally { console.log = log; }
});

// ---------- 切換語言（真的路由）/ Switching the language (the real routes) ----------

let skip = null;
let app, server, db, baseUrl;
const guard = t => { if (skip) { t.skip(skip); return true; } return false; };

before(async () => {
    skip = await testDatabase.available();
    if (skip) return;
    await testDatabase.create();
    process.env.DB_NAME = testDatabase.NAME;          // app.js 載入時就連資料庫 / app.js opens the database when it is loaded
    app = require('../app');
    db = app.db;
    await new Promise(resolve => { server = app.listen(0, resolve); });
    baseUrl = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    if (db) await db.end();
});

// 切換語言：POST /lang，從 page 這一頁按的 / Switch the language: POST /lang, clicked on the page `page`
async function choose(browser, lang, referer) {
    const res = await fetch(baseUrl + '/lang', {
        method: 'POST', redirect: 'manual', body: new URLSearchParams({ lang: lang }),
        headers: { Cookie: browser.cookie, Referer: referer }
    });
    browser.keep(res.headers.getSetCookie());
    return res;
}

test('the website is in English until the user chooses another language', async t => {
    if (guard(t)) return;
    const page = await new Browser(baseUrl).get('/login');
    assert.match(page.body, /Sign in/);
    assert.match(page.body, /E-mail/);
    assert.doesNotMatch(page.body, /登入/);
});

test('choosing Chinese keeps the choice and goes back to the same page', async t => {
    if (guard(t)) return;
    const user = new Browser(baseUrl);
    const res = await choose(user, 'zh-TW', baseUrl + '/login?error=wrong');
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), '/login?error=wrong');
    assert.equal(user.cookies.lang, 'zh-TW');

    const page = await user.get('/login?error=wrong');
    assert.match(page.body, /電子郵件/);
    assert.match(page.body, /電子郵件或密碼錯誤。/, 'the error message too');
    assert.doesNotMatch(page.body, /Sign in/);
});

test('the whole page has lang="zh-TW" and a Chinese menu', async t => {
    if (guard(t)) return;
    const user = new Browser(baseUrl);
    await choose(user, 'zh-TW', baseUrl + '/');
    // 一般的瀏覽器請求（不是 HTMX）拿到整頁外框 / A normal browser request (not HTMX) gets the whole page shell
    const res = await fetch(baseUrl + '/login', { headers: { Cookie: user.cookie } });
    const body = await res.text();
    assert.match(body, /<html lang="zh-TW">/);
    assert.match(body, /首頁/);
    assert.match(body, /跳到主要內容/);
    assert.match(body, /aria-pressed="true">中文</);
});

// 搜尋結果與分享連結的說明跟著語言；CSS 有壓縮 / The description for search results and shared links follows the language; the CSS is compressed
test('the page description is in the language of the user, and the CSS is sent compressed', async t => {
    if (guard(t)) return;
    const user = new Browser(baseUrl);
    const english = await (await fetch(baseUrl + '/', { headers: { Cookie: user.cookie } })).text();
    assert.match(english, /<meta name="description" content="SiteProof tracks construction material deliveries[^"]*">/);
    assert.match(english, /<meta property="og:description" content="SiteProof tracks/);

    await choose(user, 'zh-TW', baseUrl + '/');
    const chinese = await (await fetch(baseUrl + '/', { headers: { Cookie: user.cookie } })).text();
    assert.match(chinese, /<meta name="description" content="SiteProof 管理工程材料交貨[^"]*">/);

    const css = await fetch(baseUrl + '/bootstrap.min.css', { headers: { 'Accept-Encoding': 'gzip' } });
    assert.equal(css.headers.get('content-encoding'), 'gzip');
});

// 套件檔快取一天、我們自己的檔每次確認；三個 JS 都 defer，a11y.js 在 htmx 前面（先掛好事件）
// The package files are cached for a day, our own files are checked every time; all three scripts are deferred, a11y.js before htmx (its listeners first)
test('the package files are cached, and the scripts do not block the page', async t => {
    if (guard(t)) return;
    for (const file of ['/htmx.min.js', '/bootstrap.bundle.min.js', '/bootstrap.min.css', '/bootstrap-icons.min.css']) {
        assert.equal((await fetch(baseUrl + file)).headers.get('cache-control'), 'public, max-age=86400', file);
    }
    for (const file of ['/site.css', '/a11y.js']) {
        assert.equal((await fetch(baseUrl + file)).headers.get('cache-control'), 'public, max-age=0', file);
    }
    const page = await (await fetch(baseUrl + '/')).text();
    const scripts = [...page.matchAll(/<script src="([^"]+)"([^>]*)><\/script>/g)];
    assert.deepEqual(scripts.map(s => s[1]), ['/a11y.js', '/htmx.min.js', '/bootstrap.bundle.min.js']);
    for (const s of scripts) assert.match(s[2], /\sdefer\b/, s[1]);
});

// 重新整理首頁：承包商、供應商的外框要再用 HTMX 拿商城／供應商中心，其他角色直接是歡迎文字
// Reloading Home: for a contractor or a supplier the shell asks HTMX for the shop / seller center; the other roles get the welcome text at once
test('a reload of Home loads the shop or the seller center for a contractor or a supplier', async t => {
    if (guard(t)) return;
    const shell = async email => {
        const user = new Browser(baseUrl);
        await user.login(email, testDatabase.PASSWORD);
        return (await fetch(baseUrl + '/', { headers: { Cookie: user.cookie } })).text();
    };
    const loadsHome = /<main id="main" tabindex="-1"\s+hx-trigger="load" hx-get="\/"/;
    assert.match(await shell('pm@test.example.com'), loadsHome, 'contractor');
    assert.match(await shell('supplier@test.example.com'), loadsHome, 'supplier');
    const inspector = await shell('inspector@test.example.com');
    assert.doesNotMatch(inspector, loadsHome, 'the inspector keeps the welcome text');
    assert.match(inspector, /<h1 class="h2">Welcome, /);
});

// 沒登入的首頁是介紹頁：整頁載入與 HTMX 換頁都一樣，中英文都有一個 h1、六個步驟、註冊與登入按鈕
// Home without signing in is the intro page: the same for a full load and an HTMX swap, in both languages one h1, six steps, the register and sign-in buttons
test('Home without signing in is the intro page, in both languages', async t => {
    if (guard(t)) return;
    const user = new Browser(baseUrl);
    const check = (body, words, where) => {
        assert.equal((body.match(/<h1[ >]/g) || []).length, 1, 'one h1: ' + where);
        assert.match(body, new RegExp('<h1 id="introTitle" class="intro-title mb-3">' + words.title + '</h1>'), where);
        assert.equal((body.match(/class="intro-step /g) || []).length, 6, 'six steps: ' + where);
        assert.match(body, new RegExp(words.step6), where);
        assert.equal((body.match(/href="\/register"/g) || []).length >= 2, true, 'register twice: ' + where);
        assert.doesNotMatch(body, /home\.intro\./, 'no key without a text: ' + where);
        // 四張截圖都是這個語言的版本，而且都有替代文字 / The four screenshots are the ones of this language, each with an alt text
        const shots = [...body.matchAll(/<img class="[^"]*intro[^"]*" src="\/images\/intro\/([a-z]+)-([a-zA-Z-]+)\.webp"[^>]* alt="([^"]+)"/g)];
        assert.deepEqual(shots.map(s => s[1]), ['hero', 'contractor', 'supplier', 'inspector'], 'four screenshots: ' + where);
        for (const s of shots) assert.equal(s[2], words.lang, 'language of ' + s[1] + ': ' + where);
        // 每張截圖都能點開原圖（新分頁、不經 HTMX）/ Each screenshot opens the full-size picture (new tab, not through HTMX)
        const links = [...body.matchAll(/<a class="intro-zoom[^"]*" href="([^"]+)" target="_blank" rel="noopener" hx-boost="false"><img [^>]*src="([^"]+)"/g)];
        assert.equal(links.length, 4, 'four zoom links: ' + where);
        for (const l of links) assert.equal(l[1], l[2], 'link to the same picture: ' + where);
        return shots.map(s => s[0].match(/src="([^"]+)"/)[1]);
    };
    const english = { title: 'Every material delivery, from schedule to acceptance, in one record', step6: 'Complete and rate', lang: 'en' };
    const chinese = { title: '每一筆材料交貨，從排程到驗收，都在同一筆紀錄裡', step6: '完成並評分', lang: 'zh-TW' };

    // 整頁（外框裡有 h1 的只有介紹頁）/ The whole page (only the intro page has an h1 in the shell)
    const images = check(await (await fetch(baseUrl + '/', { headers: { Cookie: user.cookie } })).text(), english, 'en, full page');
    check((await user.get('/')).body, english, 'en, HTMX');

    await choose(user, 'zh-TW', baseUrl + '/');
    images.push(...check(await (await fetch(baseUrl + '/', { headers: { Cookie: user.cookie } })).text(), chinese, 'zh-TW, full page'));
    check((await user.get('/')).body, chinese, 'zh-TW, HTMX');

    // 八張圖都真的存在 / All eight pictures exist
    for (const src of images) {
        const res = await fetch(baseUrl + src);
        assert.equal(res.status, 200, src);
        assert.equal(res.headers.get('content-type'), 'image/webp', src);
    }
});

// 示範帳號：只有 DEMO_MODE 時介紹頁才列出（永遠不列管理員），登入頁只預填清單裡的帳號
// The demo accounts: the intro page lists them only with DEMO_MODE (never the administrator); the login page fills in only an address of the list
test('the intro page lists the demo accounts only in demo mode, never the administrator', async t => {
    if (guard(t)) return;
    const before = process.env.DEMO_MODE;
    t.after(() => { if (before === undefined) delete process.env.DEMO_MODE; else process.env.DEMO_MODE = before; });
    const user = new Browser(baseUrl);
    const PM = 'pm.lin@siteproof.example.com';
    const loginValue = async email => ((await user.get('/login?email=' + encodeURIComponent(email))).body.match(/id="email" name="email" required( value="[^"]*")?>/) || [])[1];

    // 平常：沒有示範區塊，登入頁不預填 / Normally: no demo block, and the login page fills in nothing
    delete process.env.DEMO_MODE;
    let page = (await user.get('/')).body;
    assert.doesNotMatch(page, /introDemo|siteproof123/);
    assert.equal(await loginValue(PM), undefined);

    for (const value of ['1', 'true', ' TRUE ']) {
        process.env.DEMO_MODE = value;
        page = (await user.get('/')).body;
        const emails = [...page.matchAll(/<code class="intro-demo-email[^"]*">([^<]+)<\/code>/g)].map(m => m[1]);
        assert.deepEqual(emails, [PM, 'supplier.central@siteproof.example.com', 'inspector.wang@siteproof.example.com', 'company.formosa@siteproof.example.com'], value);
        assert.equal((page.match(/href="\/login\?email=[^"]+"/g) || []).length, 4, 'one sign-in button per account: ' + value);
        assert.match(page, /<code class="intro-demo-password ms-1">siteproof123<\/code>/);
        assert.doesNotMatch(page, /admin@|SiteProofAdmin/i, 'never the administrator: ' + value);
    }
    assert.match(page, />Sign in as Contractor</);

    // 登入頁：示範帳號預填（大小寫不拘），管理員與其他地址不填 / Login: a demo account is filled in (any case), the administrator and other addresses are not
    assert.equal(await loginValue(PM), ' value="' + PM + '"');
    assert.equal(await loginValue(' PM.Lin@SiteProof.example.com '), ' value="' + PM + '"');
    assert.equal(await loginValue('admin@siteproof.example.com'), undefined);
    assert.equal(await loginValue('"><script>alert(1)</script>'), undefined);

    // 中文 / In Chinese
    await choose(user, 'zh-TW', baseUrl + '/');
    page = (await user.get('/')).body;
    assert.match(page, />試用示範帳號</);
    assert.match(page, />以承包商身分登入</);

    // 其他值不算示範模式 / Any other value is not demo mode
    process.env.DEMO_MODE = '0';
    assert.doesNotMatch((await user.get('/')).body, /introDemo/);
});

// 列表的搜尋框與篩選有看得見的標籤（浮動標籤），標籤就是欄位的名稱 / The search box and the filters of a list have a visible label (floating label), which is the name of the field
test('the search box and the status filter of a list have a visible label', async t => {
    if (guard(t)) return;
    const supplier = new Browser(baseUrl);
    await supplier.login('supplier@test.example.com', testDatabase.PASSWORD);
    await choose(supplier, 'zh-TW', baseUrl + '/assigned');
    const page = (await supplier.get('/assigned')).body;
    assert.match(page, /<div class="form-floating">\s*<input class="form-control" type="search" id="listQ"[^>]*>\s*<label for="listQ">搜尋<\/label>/);
    // 可搜尋哪些欄位寫在下方，並用 aria-describedby 連到欄位 / What can be searched is written below and tied to the field
    assert.match(page, /id="listQ"[^>]*aria-describedby="listQHint"/);
    // 手機上的列表卡片 / List cards on a phone
    assert.match(page, /<table class="[^"]*table-cards"/);
    assert.match(page, /<div class="form-text" id="listQHint">用編號、承包商、專案或材料搜尋<\/div>/);
    assert.match(page, /<select class="form-select" id="listFilterStatus" name="status">/);
    assert.match(page, /<label for="listFilterStatus">依[^<]+篩選<\/label>/);
    assert.doesNotMatch(page, /id="listQ"[^>]*aria-label=/, 'the visible label is the name, no aria-label beside it');
});

test('English can be chosen again', async t => {
    if (guard(t)) return;
    const user = new Browser(baseUrl);
    await choose(user, 'zh-TW', baseUrl + '/login');
    await choose(user, 'en', baseUrl + '/login');
    assert.match((await user.get('/login')).body, /Sign in/);
});

test('an unknown language gives English, and the switch never sends the user to another website', async t => {
    if (guard(t)) return;
    const user = new Browser(baseUrl);
    const res = await choose(user, 'xx', 'https://evil.example.com/steal');
    assert.equal(res.headers.get('location'), '/');
    assert.equal(user.cookies.lang, 'en');
    assert.match((await user.get('/login')).body, /Sign in/);
});

test('a list in Chinese: search box, filter, clear button and status names', async t => {
    if (guard(t)) return;
    const supplier = new Browser(baseUrl);
    await supplier.login('supplier@test.example.com', testDatabase.PASSWORD);
    await choose(supplier, 'zh-TW', baseUrl + '/documents');
    const page = (await supplier.get('/documents')).body;
    assert.match(page, /<div class="form-text" id="listQHint">[^<]+搜尋<\/div>/);
    assert.match(page, />所有狀態</);
    assert.match(page, /<option value="IN_TRANSIT"\s*>運送中<\/option>/);
    assert.match(page, /清除/);
    assert.doesNotMatch(page, />All statuses</);
});

// 承包商的商店與商品表（第 4a 步）/ The shop and the product table of the contractor (step 4a)
test('the shop, a material page and the product table in Chinese', async t => {
    if (guard(t)) return;
    const pm = new Browser(baseUrl);
    await pm.login('pm@test.example.com', testDatabase.PASSWORD);
    await choose(pm, 'zh-TW', baseUrl + '/shop');

    const shop = (await pm.get('/shop')).body;
    assert.match(shop, /歡迎，Test PM/);
    assert.match(shop, /熱門材料/);
    assert.match(shop, /我未完成的交貨/);
    assert.match(shop, /<div class="form-text" id="shopQHint">搜尋材料或供應商<\/div>/);
    assert.match(shop, /<div class="fw-semibold text-body">材料<\/div>/, 'the category name is translated');
    assert.match(shop, /0 項材料/, 'the count of a category, with n');
    assert.doesNotMatch(shop, /Popular materials|My open deliveries|Welcome/);

    // 類別搜尋：標題用翻譯後的類別名稱 / With a category, the heading uses the translated category name
    assert.match((await pm.get('/shop?q=rebar&category=1')).body, /「材料」中符合「rebar」的材料/);

    const material = (await pm.get('/shop/materials/90000303')).body;
    assert.match(material, /<a href="\/shop">商店<\/a>/);
    assert.match(material, /材料 90000303 · 材料 · 計價單位：ton/, 'the unit is user data and stays as it is');
    assert.match(material, /0 家供應商提供這項材料/);
    assert.match(material, /目前沒有已核准的供應商提供這項材料。/);
    assert.match(material, /Rebar SD420/, 'the material name is user data and stays as it is');

    const catalog = (await pm.get('/catalog')).body;
    assert.match(catalog, /<h1 class="h2">找商品<\/h1>/);
    assert.match(catalog, /<strong>下單<\/strong>/);
    assert.match(catalog, /id="listQHint">用材料、供應商或備註搜尋</);
    assert.match(catalog, />所有類別</);
    assert.match(catalog, /<option value="1"\s*>材料<\/option>/);
    assert.match(catalog, /供應商評分/);
    assert.doesNotMatch(catalog, /Find products|All categories|Supplier rating/);
});

// 承包商的詢價單（第 4b 步）/ The RFQs of the contractor (step 4b)
test('the RFQ list, the new form and a draft RFQ in Chinese', async t => {
    if (guard(t)) return;
    const pm = new Browser(baseUrl);
    await pm.login('pm@test.example.com', testDatabase.PASSWORD);
    await choose(pm, 'zh-TW', baseUrl + '/rfqs');

    const list = (await pm.get('/rfqs')).body;
    assert.match(list, /<h1 class="h2">詢價單<\/h1>/);
    assert.match(list, /id="listQHint">用編號、標題或工程專案搜尋</);
    assert.match(list, /交貨日/);
    assert.match(list, /目前還沒有詢價單。/);
    assert.doesNotMatch(list, /Requests for quotation|New RFQ/);

    const form = (await pm.get('/rfqs/new')).body;
    assert.match(form, /報價截止日/);
    assert.match(form, />選擇工程專案</);
    // 表單和詳細頁同一個叫法 / The form uses the same name as the detail page
    assert.match(form, />交貨時段開始</);
    assert.match(form, />交貨時段結束</);
    assert.doesNotMatch(form, /希望交貨時段/);
    assert.doesNotMatch(form, /Create draft|Choose a project/);

    // 建立草稿並加入材料，明細頁全部是中文 / Create a draft with a material: the detail page is all in Chinese
    const [[project]] = await db.query('SELECT project_id FROM project');
    const created = await pm.post('/rfqs', { title: '12F 混凝土', project_id: project.project_id,
        slot_start: '2099-01-10T08:00', slot_end: '2099-01-10T12:00', due_date: '2099-01-05', note: '' });
    const id = created.body.match(/詢價單 #(\d+)：12F 混凝土/)[1];
    const detail = (await pm.post('/rfqs/' + id + '/items', { material_id: '90000303', quantity: '5' })).body;
    assert.match(detail, /這是草稿：/);
    assert.match(detail, /材料（1）/);
    assert.match(detail, /受邀的供應商（0）/);
    assert.match(detail, /hx-confirm="確定刪除草稿詢價單 #\d+，連同它的材料和供應商嗎？"/);
    assert.match(detail, /aria-label="Rebar SD420 的數量（ton）"/, 'the material name and unit are user data');
    assert.match(detail, /至少加入一項材料、邀請一家供應商，才能送出。/);
    assert.doesNotMatch(detail, /This is a draft|Invited suppliers|General data/);
    // 欄位是兩欄，名稱不加冒號 / The fields in two columns, names without a colon
    assert.match(detail, /<dt>截止日<\/dt><dd class="detail-number">2099-01-05<\/dd>/);
    assert.doesNotMatch(detail, /<dt>[^<]*[：:]<\/dt>/);

    // 邀請供應商的下拉選單（HTMX 單獨載入的片段）/ The supplier options (a part that HTMX loads on its own)
    const options = (await pm.get('/rfqs/' + id + '/suppliers?q=Test')).body;
    assert.match(options, /選擇供應商（找到 1 家）/);
    assert.match(options, /Test Supplier - 提供 1 項材料中的 0 項/);

    // 提示訊息（第 7b 步）/ The messages (step 7b)
    assert.match(created.body, new RegExp('已建立詢價單草稿 #' + id + '。接下來請加入材料並邀請供應商。'));
    assert.match(detail, /已加入材料。/);
    assert.match((await pm.post('/rfqs', { title: '' })).body, /請輸入標題，例如「12 樓混凝土」。/);
    assert.match((await pm.post('/rfqs/' + id + '/send')).body, /發出詢價單前，請至少邀請一家供應商。/);
    assert.match((await pm.post('/rfqs/' + id + '/suppliers', { org_id: '90000202' })).body, /已邀請 Test Supplier。/);
    assert.match((await pm.post('/rfqs/' + id + '/send')).body, new RegExp('詢價單 #' + id + ' 已發給 1 家供應商，報價截止日為 2099-01-05。'));
    // 受邀的供應商看到的詢價內容：同樣的兩欄欄位 / What the invited supplier sees: the same two-column fields
    const supplier = new Browser(baseUrl);
    await supplier.login('supplier@test.example.com', testDatabase.PASSWORD);
    await choose(supplier, 'zh-TW', baseUrl + '/quotations/' + id);
    const request = (await supplier.get('/quotations/' + id)).body;
    assert.match(request, /<dt>交貨時段<\/dt><dd class="detail-number">/);
    assert.doesNotMatch(request, /<dt>[^<]*[：:]<\/dt>/);
    assert.match((await pm.post('/rfqs/' + id + '/cancel')).body, new RegExp('詢價單 #' + id + ' 已取消。'));
});

// 承包商的我的交貨（第 4c 步）/ My deliveries of the contractor (step 4c)
test('My deliveries, the new form and the detail page of a delivery in Chinese', async t => {
    if (guard(t)) return;
    const pm = new Browser(baseUrl);
    await pm.login('pm@test.example.com', testDatabase.PASSWORD);
    await choose(pm, 'zh-TW', baseUrl + '/deliveries');

    const form = (await pm.get('/deliveries/new')).body;
    assert.match(form, /<h1 class="h2">新增交貨<\/h1>/);
    assert.match(form, /議定單價（NT\$）/);
    assert.match(form, /交貨時段開始/);
    assert.doesNotMatch(form, /Create delivery|Ordered quantity/);

    const [[project]] = await db.query('SELECT project_id FROM project');
    await pm.post('/deliveries', { project_id: project.project_id, org_id: '90000202', material_id: '90000303',
        ordered_quantity: '5', unit_price: '20000', slot_start: '2099-01-10T08:00', slot_end: '2099-01-10T12:00' });
    const [[delivery]] = await db.query('SELECT MAX(delivery_id) AS id FROM delivery');

    const list = (await pm.get('/deliveries')).body;
    assert.match(list, /<h1 class="h2">我的交貨<\/h1>/);
    assert.match(list, /金額（NT\$）/);
    // 手機上的列表卡片：表格有 table-cards，每一格有欄位名稱 / List cards on a phone: the table has table-cards and each cell has its column name
    assert.match(list, /<table class="[^"]*table-cards"/);
    assert.match(list, /<td data-label="工程專案">/);
    assert.match(list, /data-label="金額（NT\$）"/);
    assert.match(list, new RegExp('title="查看交貨 #' + delivery.id + ' 的明細"'));
    assert.match(list, />已排定</, 'the status badge');
    assert.doesNotMatch(list, /My deliveries|Time slot/);

    const detail = (await pm.get('/deliveries/' + delivery.id)).body;
    assert.match(detail, new RegExp('交貨 #' + delivery.id));
    assert.match(detail, />備貨中</, 'the steps of the progress line');
    // 欄位名稱與值分成兩欄（dt／dd），名稱不帶冒號 / The field name and the value in two columns (dt / dd), the name without a colon
    assert.match(detail, /<dt>工程專案<\/dt><dd>Test Tower<\/dd>/);
    assert.doesNotMatch(detail, /<dt>[^<]*[：:]<\/dt>/);
    // 進度列：目前步驟有 aria-current / The progress line: the current step has aria-current
    assert.match(detail, /<ol class="delivery-steps" aria-label="交貨進度">/);
    assert.match(detail, /aria-current="step">[\s\S]*?<span class="delivery-step-label">已排定<\/span>/);
    // 導覽列的名稱用全形括號與逗號 / The name in the navbar uses full-width brackets and comma
    const page = await (await fetch(baseUrl + '/deliveries', { headers: { Cookie: pm.cookie } })).text();
    assert.match(page, /Test PM（承包商，Test Contractor）<\/span>/);       // 在導覽列的帳號選單裡 / in the account menu of the navbar
    assert.match(detail, /還沒有驗收。/);
    assert.match(detail, /供應商還沒有加入任何文件。/);
    assert.match(detail, /<strong>建立<\/strong>/, 'the event of the history');
    assert.match(detail, /由 Test PM（/);
    assert.doesNotMatch(detail, /Inspection and retention|Quality documents|History<|Created</);
});

// 承包商的完成並評分（第 4d 步）/ Complete and rate of the contractor (step 4d)
test('Complete and rate in Chinese: the list, the form and a rated delivery', async t => {
    if (guard(t)) return;
    const pm = new Browser(baseUrl);
    await pm.login('pm@test.example.com', testDatabase.PASSWORD);
    await choose(pm, 'zh-TW', baseUrl + '/ratings');

    // 一筆部分合格的已驗收交貨（5 進場、3 合格）/ An inspected delivery that is partially accepted (5 received, 3 accepted)
    const [[project]] = await db.query('SELECT project_id FROM project');
    await pm.post('/deliveries', { project_id: project.project_id, org_id: '90000202', material_id: '90000303',
        ordered_quantity: '5', unit_price: '20000', slot_start: '2099-02-10T08:00', slot_end: '2099-02-10T12:00' });
    const [[delivery]] = await db.query('SELECT MAX(delivery_id) AS id FROM delivery');
    const [[inspector]] = await db.query("SELECT user_id FROM user_account WHERE role = 'INSPECTOR'");
    await db.query("UPDATE delivery SET status = 'INSPECTED' WHERE delivery_id = ?", [delivery.id]);
    await db.query('INSERT INTO inspection (delivery_id, inspector_id, received_quantity, accepted_quantity, retention_rate) VALUES (?, ?, 5, 3, 0.05)',
        [delivery.id, inspector.user_id]);

    const list = (await pm.get('/ratings')).body;
    assert.match(list, /<h1 class="h2">完成並評分<\/h1>/);
    assert.match(list, /<th scope="col">驗收<\/th>/);
    assert.match(list, /部分合格<br><small class="text-muted">進場 5，驗收合格 3<\/small>/);
    assert.match(list, /未評分/);
    assert.match(list, new RegExp('title="完成並評分交貨 #' + delivery.id + '"'));
    assert.doesNotMatch(list, /Complete and rate|Not rated|Partially accepted/);

    const form = (await pm.get('/ratings/' + delivery.id + '/new')).body;
    assert.match(form, /供應商評分（1 到 5 分）/);
    assert.match(form, /Test Tower）。驗收：部分合格/, 'no spaces around the Chinese punctuation');

    const rated = (await pm.post('/ratings/' + delivery.id, { score: '4', action: 'save' })).body;
    assert.match(rated, /aria-label="5 分中的 4 分"/);
    assert.match(rated, /評分者：Test PM/);
    assert.match(rated, />已完成</);

    // 提示訊息（第 7c 步）/ The messages (step 7c)
    assert.match(rated, new RegExp('交貨 #' + delivery.id + ' 已完成，評分 4/5。'));
    assert.match((await pm.put('/ratings/' + delivery.id, { score: '9', action: 'save' })).body, /請選擇 1 到 5 分。/);
    assert.match((await pm.post('/ratings/' + delivery.id, { score: '3', action: 'save' })).body, /只有「已驗收」的交貨可以評分。/);
    assert.match((await pm.get('/ratings/999999999/new')).body, /找不到這筆交貨。/);
    const late = await pm.post('/deliveries', { project_id: project.project_id, org_id: '90000202', material_id: '90000303',
        ordered_quantity: '5', unit_price: '-1', slot_start: '2099-02-10T08:00', slot_end: '2099-02-10T12:00' });
    assert.match(late.body, /單價不能是負數。/);
    assert.match((await pm.delete('/deliveries/' + delivery.id)).body, /只有你的工程專案中「已排定」的交貨可以刪除。/);

    // 交貨歷程的系統備註：存英文、顯示中文（第 8c 步）/ The system note of the history: stored in English, shown in Chinese (step 8c)
    const [[stored]] = await db.query("SELECT note FROM delivery_event WHERE delivery_id = ? AND event = 'COMPLETED'", [delivery.id]);
    assert.equal(stored.note, 'rating 4/5');
    assert.match((await pm.get('/deliveries/' + delivery.id)).body, /· 評分 4\/5<\/span>/);
});

test('every system note of the delivery history is translated back; a decline reason is never translated', () => {
    const values = { received: 5, accepted: 3, score: 4, quantity: 12.5, unit: 'm3', price: '2,100', start: '2099-01-10 08:00', end: '2099-01-10 12:00', id: 7 };
    for (const key of Object.keys(i18n.TEXTS.en.eventNotes)) {
        const english = i18n.translate('en', 'eventNotes.' + key, values);
        assert.equal(i18n.fromEnglish('zh-TW', english, 'eventNotes'), i18n.translate('zh-TW', 'eventNotes.' + key, values), key);
    }
    // 範例資料（06_sample_data.sql）用 SQL 組成的同樣句子 / The same sentences made by the SQL of the sample data (06_sample_data.sql)
    assert.equal(i18n.fromEnglish('zh-TW', 'received 20, accepted 18.5', 'eventNotes'), '進場 20，驗收合格 18.5');
    assert.equal(i18n.fromEnglish('zh-TW', 'From the accepted quotation of RFQ #3', 'eventNotes'), '來自詢價單 #3 接受的報價單');
    // 退單原因在路由裡就不經過翻譯（routes/deliveries.js）；這裡只確認一般句子不會被誤翻 / Decline reasons skip the translation in the route; here only check that ordinary text is left alone
    assert.equal(i18n.fromEnglish('zh-TW', 'Truck is broken, please move it to Friday', 'eventNotes'), 'Truck is broken, please move it to Friday');
});

// 檢驗員的驗收頁（第 5a 步）/ The inspection pages of the inspector (step 5a)
test('Inspections in Chinese: the list with a translated document type, the form and the decision', async t => {
    if (guard(t)) return;
    // 一筆已到場、附一份出廠證明書的交貨 / A delivery on site with one mill certificate
    const pm = new Browser(baseUrl);
    await pm.login('pm@test.example.com', testDatabase.PASSWORD);
    const [[project]] = await db.query('SELECT project_id FROM project');
    await pm.post('/deliveries', { project_id: project.project_id, org_id: '90000202', material_id: '90000303',
        ordered_quantity: '5', unit_price: '20000', slot_start: '2099-03-10T08:00', slot_end: '2099-03-10T12:00' });
    const [[delivery]] = await db.query('SELECT MAX(delivery_id) AS id FROM delivery');
    const [[supplier]] = await db.query("SELECT user_id FROM user_account WHERE role = 'SUPPLIER'");
    await db.query("UPDATE delivery SET status = 'DELIVERED' WHERE delivery_id = ?", [delivery.id]);
    await db.query("INSERT INTO delivery_document (delivery_id, uploaded_by, doc_type, file_name) VALUES (?, ?, 'Mill Certificate', 'mill_d.pdf')",
        [delivery.id, supplier.user_id]);

    const inspector = new Browser(baseUrl);
    await inspector.login('inspector@test.example.com', testDatabase.PASSWORD);
    await choose(inspector, 'zh-TW', baseUrl + '/inspections');

    const list = (await inspector.get('/inspections')).body;
    assert.match(list, /<h1 class="h2">驗收<\/h1>/);
    assert.match(list, /驗收金額／保留款（NT\$）/);
    // 手機上的列表卡片 / List cards on a phone
    assert.match(list, /<table class="[^"]*table-cards"/);
    assert.match(list, /data-label="品管文件"/);
    assert.match(list, /data-label="驗收金額／保留款（NT\$）"/);
    assert.match(list, /出廠證明書：mill_d\.pdf/, 'the document type is translated, the file name stays');
    assert.match(list, /待驗收/);
    assert.match(list, new RegExp('title="驗收交貨 #' + delivery.id + '"'));
    assert.doesNotMatch(list, /Inspections<|Quality documents|Mill Certificate|Waiting/);

    const form = (await inspector.get('/inspections/' + delivery.id + '/new')).body;
    assert.match(form, /Test Tower）。訂購量：5 ton/);
    assert.match(form, /進場數量（ton）/);
    assert.match(form, /全數合格：進場的全部合格。/);

    // 存檔後：畫面與提示訊息都是中文的驗收結果（第 7e 步）/ After saving: the decision on the page and in the message is Chinese (step 7e)
    const saved = (await inspector.post('/inspections/' + delivery.id, { received_quantity: '5', accepted_quantity: '3', action: 'save' })).body;
    assert.match(saved, /部分合格<br><small class="text-muted">進場 5，驗收合格 3<\/small>/);
    assert.match(saved, new RegExp('交貨 #' + delivery.id + ' 已驗收：部分合格。'));
    assert.match((await inspector.put('/inspections/' + delivery.id, { received_quantity: '5', accepted_quantity: '6', action: 'save' })).body, /驗收合格數量不能多於進場數量。/);
});

// 公司管理帳號與工程專案頁（第 5b 步）/ The company account and project pages (step 5b)
test('Company account in Chinese: users, appointments, overview and projects', async t => {
    if (guard(t)) return;
    // 承包商的公司管理帳號、一位待核准的註冊、一家檢驗公司 / The company account of the contractor, a waiting registration and an inspection company
    const [[pw]] = await db.query("SELECT password FROM user_account WHERE email = 'pm@test.example.com'");
    await db.query("INSERT INTO user_account (org_id, full_name, email, password, role) VALUES ('90000101', 'Test Office', 'office@test.example.com', ?, 'COMPANY')", [pw.password]);
    await db.query("INSERT INTO user_account (org_id, full_name, email, password, role, status) VALUES ('90000101', 'New Person', 'new@test.example.com', ?, 'CONTRACTOR_PM', 'PENDING')", [pw.password]);
    await db.query("INSERT INTO organization (org_id, org_name, org_type, status) VALUES ('90000505', 'Test Lab', 'INSPECTION', 'APPROVED')");

    const office = new Browser(baseUrl);
    await office.login('office@test.example.com', testDatabase.PASSWORD);
    await choose(office, 'zh-TW', baseUrl + '/company');

    const users = (await office.get('/company')).body;
    assert.match(users, /<h1 class="h2">Test Contractor 的使用者<\/h1>/);
    assert.match(users, /新的註冊<strong>需要你核准<\/strong>：核准前請確認此人確實任職於 Test Contractor/);
    assert.match(users, />所有使用者<\/option>/);
    assert.match(users, /title="核准 New Person 的註冊"/);
    assert.match(users, /確定退回 New Person（new@test\.example\.com）的註冊嗎？/);
    assert.match(users, />待核准<\/span>/);
    assert.match(users, /<td>承包商<\/td>/, 'the role is translated');
    assert.doesNotMatch(users, /Users of|Waiting for approval|Approve|>Contractor</);

    const appointments = (await office.get('/company/appointments')).body;
    assert.match(appointments, /<h1 class="h2">檢驗公司<\/h1>/);
    assert.match(appointments, /選擇檢驗公司（找到 1 家）/);
    assert.match(appointments, /Test Lab（90000505）/);
    assert.match(appointments, /目前還沒有指派任何檢驗公司。/);
    assert.doesNotMatch(appointments, /Appoint|Choose an inspection company/);

    // 前面的測試留下一筆部分合格的驗收 / An earlier test left a partially accepted inspection
    const orders = (await office.get('/company/orders')).body;
    assert.match(orders, /<h1 class="h2">公司的所有交貨<\/h1>/);
    assert.match(orders, /所有工程專案的每一筆交貨，不論是哪位專案經理下的訂單。本頁僅供查看/);
    assert.match(orders, /訂購金額（NT\$）/);
    assert.match(orders, />所有工程專案<\/option>/);
    assert.match(orders, /部分合格：進場 5，驗收合格 3 ton/);
    assert.match(orders, /驗收金額 NT\$ [\d,]+，保留款 NT\$ [\d,]+/);
    assert.doesNotMatch(orders, /All deliveries|Ordered by|Partially accepted/);

    const projects = (await office.get('/projects')).body;
    assert.match(projects, /<h1 class="h2">工程專案<\/h1>/);
    assert.match(projects, /Test Contractor 的專案經理建立交貨時/);
    assert.match(projects, /title="編輯工程專案「Test Tower」"/);
    const [[project]] = await db.query("SELECT project_id FROM project WHERE project_name = 'Test Tower'");
    const edit = (await office.get('/projects/' + project.project_id + '/edit')).body;
    assert.match(edit, /aria-label="更新工程專案「Test Tower」"/);
    assert.match(edit, /保留款比例（%）/);
    assert.doesNotMatch(projects + edit, /New project|Retention rate|Update the project/);

    // 提示訊息（第 7e 步）/ The messages (step 7e)
    assert.match((await office.post('/projects', { project_name: '', retention_percent: '5' })).body, /請輸入工程專案名稱。/);
    assert.match((await office.put('/projects/999999999', { project_name: 'X', retention_percent: '5' })).body, /找不到這個工程專案。/);
    assert.match((await office.post('/company/appointments', { inspection_id: '90000505' })).body, /已指派 Test Lab，它的檢驗員現在可以驗收你的交貨。/);
    assert.match((await office.delete('/company/appointments/90000505')).body, /已取消指派，它的檢驗員不會再看到你的交貨。/);
    assert.match((await office.put('/company/users/999999999', { active: '1' })).body, /找不到這位使用者。/);
    assert.match((await office.put('/notifications/read')).body, /所有通知都已標為已讀。/);
    assert.match((await office.delete('/notifications/read')).body, /已刪除 \d+ 則已讀通知。/);
    assert.match((await office.delete('/notifications/999999999')).body, /找不到這則通知。/);
});

// 系統管理員頁（第 5c 步）/ The administrator pages (step 5c)
test('Administrator in Chinese: companies, one company, all users and all products', async t => {
    if (guard(t)) return;
    // 一家同名、等待核准的新公司，以及供應商的一項商品 / A new waiting company with the same name, and one product of the supplier
    await db.query("INSERT INTO organization (org_id, org_name, org_type, status) VALUES ('90000606', 'Test Supplier', 'SUPPLIER', 'PENDING')");
    await db.query("INSERT IGNORE INTO supplier_product (org_id, material_id, price_min, price_max) VALUES ('90000202', '90000303', 20000, 20000)");
    await db.query("UPDATE supplier_product SET lead_time_days = 7, active = 1 WHERE org_id = '90000202' AND material_id = '90000303'");

    const admin = new Browser(baseUrl);
    await admin.login('admin@test.example.com', testDatabase.PASSWORD);
    await choose(admin, 'zh-TW', baseUrl + '/admin');

    const list = (await admin.get('/admin')).body;
    assert.match(list, /<h1 class="h2">公司<\/h1>/);
    assert.match(list, /有 1 家公司等待你核准（排在最前面）。/);
    assert.match(list, />所有類型<\/option>/);
    assert.match(list, />有帳號的公司<\/option>/);
    assert.match(list, /另有 1 家同名/);
    assert.match(list, /<td class="text-nowrap">(檢驗公司|供應商)<\/td>/, 'the type is translated');
    assert.doesNotMatch(list, /waiting for your approval|All types|more with this name|>Supplier<\/td>/);

    // 首頁（檢驗員、公司帳號、系統管理員共用）/ The home page (shared by the inspector, the company account and the administrator)
    const home = (await admin.get('/')).body;
    assert.match(home, /，歡迎回來<\/h1>/);
    assert.match(home, /<p>請用選單中的<strong>公司<\/strong>審核並核准註冊的公司，用<strong>所有使用者<\/strong>查看每個人所屬的公司。<\/p>/);
    assert.doesNotMatch(home, /Welcome|in the menu/);

    const company = (await admin.get('/admin/companies/90000202')).body;
    assert.match(company, /<div><dt>類型<\/dt><dd>供應商<\/dd><\/div>/);
    assert.doesNotMatch(company, /<dt>[^<]*[：:]<\/dt>/, 'field names without a colon');
    assert.match(company, /另有 1 家公司同名<\/h2>/);
    assert.match(company, /<h2 class="h5">審核<\/h2>/);
    assert.match(company, /停用這家公司/);
    assert.match(company, /商品（\d+）/);
    assert.match(company, />上架中<\/span>/);
    assert.match(company, /公司的使用者（1）/);
    assert.match(company, /<td class="text-nowrap">供應商<\/td>/);
    assert.match(company, />啟用中<\/span>/);
    assert.doesNotMatch(company, /Decision|Proof documents|Users of the company|>Listed</);

    const users = (await admin.get('/admin/users')).body;
    assert.match(users, /<h1 class="h2">所有使用者<\/h1>/);
    assert.match(users, />所有角色<\/option>/);
    assert.match(users, /<label for="listFilter[\w-]+">依角色篩選<\/label>/);
    assert.match(users, /<td class="text-nowrap">檢驗員<\/td>/);
    assert.doesNotMatch(users, /Everybody who has an account|All roles|>Inspector<\/td>/);

    const products = (await admin.get('/admin/products')).body;
    assert.match(products, /<h1 class="h2">所有商品<\/h1>/);
    assert.match(products, />所有上架狀態<\/option>/);
    assert.match(products, /7 天/);
    assert.match(products, /交貨天數/);
    assert.doesNotMatch(products, /All listings|7 days|Lead time/);
    const one = (await admin.get('/admin/products/company/90000202')).body;
    assert.match(one, /<h1 class="h2">Test Supplier 的商品<\/h1>/);
    assert.match(one, /公司頁面<\/a>/);
});

// 訊息與通知頁的外框（第 5d 步）/ The frame of the messages and notifications pages (step 5d)
test('Messages and notifications in Chinese: the frame and the notification text are translated', async t => {
    if (guard(t)) return;
    const [[delivery]] = await db.query('SELECT MIN(delivery_id) AS id FROM delivery');
    const [[status]] = await db.query('SELECT status FROM delivery WHERE delivery_id = ?', [delivery.id]);
    const pm = new Browser(baseUrl);
    await pm.login('pm@test.example.com', testDatabase.PASSWORD);
    await choose(pm, 'zh-TW', baseUrl + '/messages');

    const thread = (await pm.post('/messages/delivery/' + delivery.id, { body: 'Can you come one hour earlier?' })).body;
    assert.match(thread, new RegExp('<h1 class="h2">交貨 #' + delivery.id + '：Rebar SD420</h1>'));
    assert.match(thread, new RegExp('Test Tower · Test Contractor → Test Supplier · ' + i18n.label('zh-TW', status.status)));
    assert.match(thread, /<strong class="text-body">你<\/strong> · 承包商，Test Contractor · /);
    assert.match(thread, /aria-label="刪除你在 [\d-]+ [\d:]+ 的訊息">刪除<\/button>/);
    assert.match(thread, /<label class="form-label" for="body">你的訊息<\/label>/);
    assert.match(thread, /所有對話<\/a>/);
    assert.doesNotMatch(thread, /Your message|All conversations|>You</);

    const inbox = (await pm.get('/messages')).body;
    assert.match(inbox, /<h1 class="h2">訊息<\/h1>/);
    assert.match(inbox, new RegExp('<strong>交貨 #' + delivery.id + '：Rebar SD420</strong>'));
    assert.match(inbox, /· 1 則訊息/);
    assert.doesNotMatch(inbox, /Delivery #|1 message/);
    // 搜尋仍比對 SQL 裡的英文標題 / The search still matches the English title of the SQL
    assert.match((await pm.get('/messages?q=Rebar')).body, /1 則訊息/);

    const supplier = new Browser(baseUrl);
    await supplier.login('supplier@test.example.com', testDatabase.PASSWORD);
    await choose(supplier, 'zh-TW', baseUrl + '/notifications');
    const notes = (await supplier.get('/notifications')).body;
    assert.match(notes, /<h1 class="h2">通知<\/h1>/);
    assert.match(notes, /全部標為已讀/);
    assert.match(notes, /<span class="visually-hidden">（新）<\/span>/);
    assert.match(notes, /title="刪除這則通知"/);
    // 通知存英文、顯示中文（第 8b 步）/ The notification is stored in English and shown in Chinese (step 8b)
    assert.match(notes, new RegExp('Test PM（Test Contractor）在交貨 #' + delivery.id + '（Rebar SD420）的對話留言：「Can you come one hour earlier\\?」'));
    assert.doesNotMatch(notes, /wrote about/);
    assert.match(notes, /<span class="visually-hidden"> 則新通知<\/span>/);
});

// 註冊頁（第 6a 步）/ The registration pages (step 6a)
test('Registration in Chinese: the choice, both forms, the company list and both done pages', async t => {
    if (guard(t)) return;
    const visitor = new Browser(baseUrl);
    await choose(visitor, 'zh-TW', baseUrl + '/register');

    const index = (await visitor.get('/register')).body;
    assert.match(index, /<h1 class="h2 mb-3">註冊<\/h1>/);
    assert.match(index, /適用於第一次使用 SiteProof 的<strong>承包商<\/strong>、<strong>供應商<\/strong>或<strong>第三方檢驗公司<\/strong>。你會取得<em>公司管理帳號<\/em>/);
    assert.match(index, />以使用者身分註冊<\/a>/);
    assert.doesNotMatch(index, /Register a company|For a |Already have an account/);

    const company = (await visitor.get('/register/company')).body;
    assert.match(company, /<label class="form-check-label" for="type-INSPECTION">第三方檢驗公司<\/label>/);
    assert.match(company, /地址<span class="text-muted">（選填）<\/span>/);
    assert.match(company, /證明文件<span class="text-muted">（選填，最多 \d+ 個檔案）<\/span>/);
    assert.doesNotMatch(company, /Type of company|optional|Send the registration/);

    const user = (await visitor.get('/register/user')).body;
    assert.match(user, /<option value="CONTRACTOR_PM">承包商（專案經理）<\/option>/);
    assert.match(user, />請先選擇角色<\/option>/);
    assert.doesNotMatch(user, /Your role|Choose your role first|Create my account/);

    // 檢驗員可以選承包商或檢驗公司，所以名單上有類型 / An inspector can choose a contractor or an inspection company, so the list shows the type
    const [[pw]] = await db.query("SELECT password FROM user_account WHERE email = 'pm@test.example.com'");
    await db.query("INSERT IGNORE INTO user_account (org_id, full_name, email, password, role) VALUES ('90000101', 'Test Office', 'office@test.example.com', ?, 'COMPANY')", [pw.password]);
    const options = (await visitor.get('/register/companies?role=INSPECTOR&q=Test%20Contractor')).body;
    assert.match(options, /選擇公司（找到 1 家）/);
    assert.match(options, /Test Contractor（90000101） - 承包商<\/option>/);

    const done = (await visitor.post('/register/user', { role: 'INSPECTOR', org_id: '90000101', full_name: 'New Inspector',
        email: 'new.inspector@test.example.com', password: 'new-password-1', password2: 'new-password-1' })).body;
    assert.match(done, /<h1 class="h2">註冊已送出<\/h1>/);
    assert.match(done, /謝謝你，<strong>New Inspector<\/strong>。你的註冊正在等待 <strong>Test Contractor<\/strong> 的公司管理帳號核准。/);

    const form = new FormData();
    for (const [key, value] of Object.entries({ org_type: 'SUPPLIER', org_name: 'Chinese Steel', full_name: 'Chinese Office',
        email: 'office@chinese-steel.example.com', password: 'new-password-1', password2: 'new-password-1' })) form.append(key, value);
    form.append('proof', new Blob(['%PDF-1.4 test']), 'licence.pdf');
    const companyDone = (await visitor.post('/register/company', form)).body;
    assert.match(companyDone, /公司 <strong>Chinese Steel<\/strong> 的公司編號是 <strong class="fs-4">\d{8}<\/strong>，請妥善保存。/);
    assert.match(companyDone, /正在等待系統管理員核准（已送出 1 份文件）。/);
    assert.match(companyDone, />前往登入頁<\/a>/);

    // 刪掉測試上傳的檔案，不留在 uploads 資料夾 / Remove the uploaded test file so it does not stay in the uploads folder
    const [files] = await db.query("SELECT d.stored_name FROM org_document d JOIN organization o ON o.org_id = d.org_id WHERE o.org_name = 'Chinese Steel'");
    await require('../lib/upload').removeFiles(files.map(f => f.stored_name));
});

// 我的帳號頁（第 6b 步）/ The My account page (step 6b)
test('My account in Chinese: the details, the temporary password notice and the form', async t => {
    if (guard(t)) return;
    // 用臨時密碼登入的狀態 / Signed in with a temporary password
    await db.query("UPDATE user_account SET must_change_password = 1 WHERE email = 'supplier@test.example.com'");
    try {
        const supplier = new Browser(baseUrl);
        await supplier.login('supplier@test.example.com', testDatabase.PASSWORD);
        await choose(supplier, 'zh-TW', baseUrl + '/account');
        const page = (await supplier.get('/account')).body;
        assert.match(page, /<h1 class="h2">我的帳號<\/h1>/);
        assert.match(page, /<strong>姓名：<\/strong>Test Supplier<\/li>/, 'no space after the Chinese colon');
        assert.match(page, /<strong>角色：<\/strong>供應商（Test Supplier）<\/li>/);
        assert.match(page, /註冊日期：\d{4}-\d{2}-\d{2}/);
        assert.match(page, /你是用<strong>臨時密碼<\/strong>登入的，請現在設定你自己的密碼。/);
        assert.match(page, /<label class="form-label" for="password2">再輸入一次新密碼<\/label>/);
        assert.doesNotMatch(page, /My account|Name:|temporary password|Change the password/);
    }
    finally {
        await db.query("UPDATE user_account SET must_change_password = 0 WHERE email = 'supplier@test.example.com'");
    }
});

// 共用與帳號的提示訊息（第 7a 步）/ Shared and account messages (step 7a)
test('Messages in Chinese: registration, upload, password change and no access', async t => {
    if (guard(t)) return;
    const visitor = new Browser(baseUrl);
    await choose(visitor, 'zh-TW', baseUrl + '/register');
    const differ = await visitor.post('/register/user', { role: 'INSPECTOR', org_id: '90000101', full_name: 'Someone',
        email: 'someone@test.example.com', password: 'new-password-1', password2: 'new-password-2' });
    assert.equal(differ.status, 400);
    assert.match(differ.body, /兩次輸入的密碼不一樣。/);
    assert.match((await visitor.post('/register/user', { role: 'NOBODY' })).body, /請選擇你的角色。/);

    // 上傳不是 PDF、JPG 或 PNG 的檔案 / Upload a file that is not a PDF, JPG or PNG
    const form = new FormData();
    for (const [key, value] of Object.entries({ org_type: 'SUPPLIER', org_name: 'Wrong File Co', full_name: 'Office',
        email: 'office@wrong-file.example.com', password: 'new-password-1', password2: 'new-password-1' })) form.append(key, value);
    form.append('proof', new Blob(['just text']), 'notes.txt');
    assert.match((await visitor.post('/register/company', form)).body, /檔案「notes.txt」不是 PDF、JPG 或 PNG 檔。/);

    const pm = new Browser(baseUrl);
    await pm.login('pm@test.example.com', testDatabase.PASSWORD);
    await choose(pm, 'zh-TW', baseUrl + '/account');
    const wrong = await pm.put('/account/password', { current: 'not-the-password', password: 'new-password-1', password2: 'new-password-1' });
    assert.match(wrong.body, /目前的密碼不正確。/);
    assert.match((await pm.put('/account/password', { current: 'x', password: 'short', password2: 'short' })).body, /新密碼至少需要 8 個字元。/);

    const denied = await pm.get('/admin');
    assert.equal(denied.status, 403);
    assert.match(denied.body, /你沒有權限開啟這個頁面。/);
    assert.match((await pm.get('/files/document/999999999')).body, /找不到這份文件。/);
});

// 供應商頁的提示訊息（第 7d 步）/ The messages of the supplier pages (step 7d)
test('Supplier messages in Chinese: assigned deliveries, products, documents and quotations', async t => {
    if (guard(t)) return;
    const pm = new Browser(baseUrl);
    await pm.login('pm@test.example.com', testDatabase.PASSWORD);
    const [[project]] = await db.query('SELECT project_id FROM project');
    await pm.post('/deliveries', { project_id: project.project_id, org_id: '90000202', material_id: '90000303',
        ordered_quantity: '2', unit_price: '100', slot_start: '2099-03-10T08:00', slot_end: '2099-03-10T12:00' });
    const [[delivery]] = await db.query('SELECT MAX(delivery_id) AS id FROM delivery');

    const supplier = new Browser(baseUrl);
    await supplier.login('supplier@test.example.com', testDatabase.PASSWORD);
    await choose(supplier, 'zh-TW', baseUrl + '/assigned');
    // 狀態名稱也是中文 / The status name is in Chinese too
    assert.match((await supplier.put('/assigned/' + delivery.id, { from: 'SCHEDULED' })).body, new RegExp('交貨 #' + delivery.id + ' 現在是「備貨中」。'));
    assert.match((await supplier.put('/assigned/' + delivery.id, { from: 'NOPE' })).body, /供應商不能變更這個狀態。/);
    assert.match((await supplier.put('/assigned/999999999', { from: 'SCHEDULED' })).body, /找不到這筆交貨。/);

    assert.match((await supplier.post('/products', { material_id: '90000303', price_min: '', price_max: '5' })).body, /請輸入最低單價（0 或以上）。/);
    assert.match((await supplier.put('/products/999999999', { price_min: '1', price_max: '5' })).body, /找不到這個產品。/);

    const form = new FormData();
    form.append('doc_type', 'NOPE');
    assert.match((await supplier.post('/documents', form)).body, /請選擇文件類型。/);

    assert.match((await supplier.post('/quotations/999999999', {})).body, /找不到這張詢價單。/);
});

// 通知存英文、顯示時翻譯（第 8a 步）/ Notifications stored in English and translated when shown (step 8a)
test('every English notification template is translated back, also with commas, dots and brackets in the names', () => {
    // 名稱裡故意放容易混淆的標點。限制：名稱裡剛好有模板的分隔字（例如公司名含「: 」）時，切點可能錯位
    // Names with confusing punctuation on purpose. Limit: a name that contains the separator of the template (a company name with ": ") may be split at the wrong place
    const values = { id: 12, material: 'Rebar SD420 (10 mm)', supplier: 'Formosa Build Co., Ltd.', contractor: 'Taipei Build (North) Co.',
        project: 'Tower A, Phase 2', reason: 'Too early: "8:00", please', file: 'mill (1).pdf', score: 4, accepted: 3, received: 5,
        unit: 'ton', docType: 'Mill Certificate', oldType: 'Other', newType: 'Delivery Note', decision: 'Partially accepted',
        title: 'Concrete (12F). Urgent', due: '2099-01-05', n: 2, name: 'Lin Wei-Ting', org: 'Formosa Build Co., Ltd.', subject: 'Rebar SD420',
        body: 'See you at 8:00 (gate B)...', email: 'lin@example.com', role: 'Contractor' };
    // 代碼類的值翻成中文 / The values that are codes are translated
    const chinese = Object.assign({}, values, { docType: '出廠證明書', oldType: '其他', newType: '送貨單', decision: '部分合格', role: '承包商' });
    const keys = Object.keys(i18n.TEXTS.en.notices);
    assert.ok(keys.length >= 30);
    for (const key of keys) {
        const english = i18n.translate('en', 'notices.' + key, values);
        assert.doesNotMatch(english, /\{\w+\}/, key + ' has all its values');
        assert.equal(i18n.fromEnglish('zh-TW', english, 'notices'), i18n.translate('zh-TW', 'notices.' + key, chinese), key);
        assert.equal(i18n.fromEnglish('en', english, 'notices'), english, 'English stays as it is');
    }
    // 對不上任何模板的句子照原文 / A sentence that matches no template stays as it is
    assert.equal(i18n.fromEnglish('zh-TW', 'Something else happened.', 'notices'), 'Something else happened.');
    assert.equal(i18n.fromEnglish('zh-TW', '', 'notices'), '');
});

test('a notification about a delivery is shown in Chinese to a Chinese user and in English to an English user', async t => {
    if (guard(t)) return;
    const pm = new Browser(baseUrl);
    await pm.login('pm@test.example.com', testDatabase.PASSWORD);
    const [[project]] = await db.query('SELECT project_id FROM project');
    await pm.post('/deliveries', { project_id: project.project_id, org_id: '90000202', material_id: '90000303',
        ordered_quantity: '2', unit_price: '100', slot_start: '2099-04-10T08:00', slot_end: '2099-04-10T12:00' });
    const [[delivery]] = await db.query('SELECT MAX(delivery_id) AS id FROM delivery');

    const supplier = new Browser(baseUrl);
    await supplier.login('supplier@test.example.com', testDatabase.PASSWORD);
    // 存在資料庫裡的是英文 / The database keeps the English sentence
    const [[stored]] = await db.query('SELECT text FROM notification WHERE text LIKE ? ORDER BY notification_id DESC LIMIT 1', ['New delivery #' + delivery.id + ' %']);
    assert.equal(stored.text, 'New delivery #' + delivery.id + ' from Test Contractor: Rebar SD420 for Test Tower.');
    assert.match((await supplier.get('/notifications')).body, new RegExp('New delivery #' + delivery.id + ' from Test Contractor: Rebar SD420 for Test Tower\.'));

    await choose(supplier, 'zh-TW', baseUrl + '/notifications');
    assert.match((await supplier.get('/notifications')).body, new RegExp('Test Contractor 建立了新的交貨 #' + delivery.id + '：Rebar SD420，用於 Test Tower。'));
});

// 螢幕閱讀器念的列表筆數依使用者的語言 / The count of a list that screen readers read is in the language of the user
test('the hidden count of a list for screen readers is in the language of the user', async t => {
    if (guard(t)) return;
    const supplier = new Browser(baseUrl);
    await supplier.login('supplier@test.example.com', testDatabase.PASSWORD);
    assert.match((await supplier.get('/notifications')).body, /id="listStatus"[^>]*data-one="\{n\} result" data-many="\{n\} results"/);
    await choose(supplier, 'zh-TW', baseUrl + '/notifications');
    assert.match((await supplier.get('/notifications')).body, /id="listStatus"[^>]*data-one="共 \{n\} 筆結果" data-many="共 \{n\} 筆結果"/);
    // a11y.js 不再寫死英文 / a11y.js has no English text of its own any more, except the fallback
    const script = fs.readFileSync(path.join(__dirname, '..', 'public', 'a11y.js'), 'utf8');
    assert.match(script, /status\.dataset\.one/);
});

// 通知頁用中文關鍵字搜尋（通知存英文）/ Searching the notifications with Chinese words (they are stored in English)
test('the notifications are found with the words the user sees, in Chinese or in English', async t => {
    if (guard(t)) return;
    const pm = new Browser(baseUrl);
    await pm.login('pm@test.example.com', testDatabase.PASSWORD);
    const [[project]] = await db.query('SELECT project_id FROM project');
    await pm.post('/deliveries', { project_id: project.project_id, org_id: '90000202', material_id: '90000303',
        ordered_quantity: '3', unit_price: '100', slot_start: '2099-05-10T08:00', slot_end: '2099-05-10T12:00' });
    const [[delivery]] = await db.query('SELECT MAX(delivery_id) AS id FROM delivery');
    const shown = new RegExp('建立了新的交貨 #' + delivery.id + '：');
    const english = new RegExp('New delivery #' + delivery.id + ' ');
    const search = (browser, query) => browser.get('/notifications?' + new URLSearchParams(query)).then(r => r.body);

    const supplier = new Browser(baseUrl);
    await supplier.login('supplier@test.example.com', testDatabase.PASSWORD);
    await choose(supplier, 'zh-TW', baseUrl + '/notifications');
    assert.match(await search(supplier, { q: '建立了新的交貨 #' + delivery.id }), shown, 'Chinese words');
    assert.match(await search(supplier, { q: 'new DELIVERY #' + delivery.id }), shown, 'English words of the original, any case');
    assert.match(await search(supplier, { q: '交貨 #' + delivery.id, status: 'NEW' }), shown, 'with the status filter');
    assert.doesNotMatch(await search(supplier, { q: '交貨 #' + delivery.id, status: 'READ' }), shown, 'it is not read yet');
    assert.doesNotMatch(await search(supplier, { q: '100%_沒有這則' }), shown, '% and _ are normal characters');

    // 英文介面看不到中文字，所以中文關鍵字找不到 / The English page has no Chinese words, so a Chinese word finds nothing
    await choose(supplier, 'en', baseUrl + '/notifications');
    assert.doesNotMatch(await search(supplier, { q: '建立了新的交貨 #' + delivery.id }), english);
    assert.match(await search(supplier, { q: 'New delivery #' + delivery.id }), english);

    // 只搜得到自己的通知 / Only the own notifications are searched
    await choose(pm, 'zh-TW', baseUrl + '/notifications');
    assert.doesNotMatch(await search(pm, { q: '交貨 #' + delivery.id }), shown);
});

// 導覽列的帳號選單：列上只放姓名，角色、公司、我的帳號、登出在下拉選單裡 / The account menu of the navbar: only the name in the bar, the rest in the dropdown
test('the account menu of the navbar has the name, the role and company, My account and Sign out', async t => {
    if (guard(t)) return;
    const supplier = new Browser(baseUrl);
    await supplier.login('supplier@test.example.com', testDatabase.PASSWORD);
    await choose(supplier, 'zh-TW', baseUrl + '/notifications');
    // 整頁（不是 HTMX 的部分頁）才有導覽列 / Only the whole page (not the HTMX part) has the navbar
    const page = await (await fetch(baseUrl + '/notifications', { headers: { Cookie: supplier.cookie } })).text();
    const start = page.indexOf('<div class="dropdown">');
    assert.ok(start >= 0, 'the account menu is in the page');
    const menu = page.slice(start, page.indexOf('</ul>', start));
    assert.match(menu, /data-bs-toggle="dropdown"[^>]*>\s*<i aria-hidden="true" class="bi bi-person-circle"><\/i> <span class="site-user-name">[^<（]+<\/span>\s*<\/button>/, 'only the name on the button (in a span: 1200–1399px hides it visually, not from a screen reader)');
    assert.match(menu, /（供應商，[^）]+）/, 'the role and the company in the menu');
    assert.match(menu, /href="\/account"[^>]*>.*我的帳號與密碼/);
    assert.match(menu, /<form action="\/logout" method="post" hx-boost="false">\s*<button class="dropdown-item">.*登出/s);
});

// 全形標點後不加空格（第 9 步）/ No space after full-width punctuation (step 9)
test('no template puts a space after a Chinese text that ends with full-width punctuation', () => {
    // 空格放在英文翻譯裡，模板不加（中文全形標點後不空格）/ The space is in the English text, not in the template (Chinese has no space after full-width punctuation)
    const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
    const found = [];
    for (const file of walk(path.join(__dirname, '..', 'views')).filter(f => f.endsWith('.hbs'))) {
        for (const m of fs.readFileSync(file, 'utf8').matchAll(/\{\{t "([\w.]+)"[^}]*\}\}(?:<\/strong>)? /g)) {
            if (/[：。，）]$/.test(zh[m[1]] || '')) found.push(path.basename(file) + ': ' + m[1]);
        }
    }
    assert.deepEqual(found, []);
});
