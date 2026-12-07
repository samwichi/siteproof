// 中英雙語：翻譯檔在 locales/，語言選擇存在 cookie "lang"，預設英文 / Two languages: the translations are in locales/, the choice is kept in the cookie "lang", English by default
// 模板用 {{t "nav.home"}}，路由用 req.t('login.errors.wrong')；中文缺翻譯時顯示英文，英文也沒有就顯示 key 本身（一眼看得出漏了）
// Templates use {{t "nav.home"}}, routes use req.t('login.errors.wrong'). A missing Chinese text shows the English one; a missing English text shows the key itself (easy to spot)
// 用語一律照 locales/GLOSSARY.md / The terms follow locales/GLOSSARY.md
const path = require('path');

const LANGS = ['en', 'zh-TW'];           // 第一個是預設 / The first one is the default
const DEFAULT = LANGS[0];
const COOKIE = 'lang';
const ONE_YEAR = 365 * 24 * 3600000;

// 啟動時讀一次翻譯檔 / Read the translation files once at the start
const TEXTS = Object.fromEntries(LANGS.map(lang => [lang, require(path.join(__dirname, '..', 'locales', lang + '.json'))]));

// 從巢狀物件找 "a.b.c" / Find "a.b.c" in the nested object
function lookup(lang, key) {
    const value = key.split('.').reduce((obj, part) => (obj && typeof obj === 'object' ? obj[part] : undefined), TEXTS[lang]);
    return typeof value === 'string' ? value : undefined;
}

// 翻譯並代入參數：'Try again in {minutes} minutes' + { minutes: 5 } / Translate and fill in the values
// 有參數 n 而沒有 key 本身時，找 keyOne / keyMany（1 天、3 天）/ With a value n and no key itself, use keyOne / keyMany ("1 day", "3 days")
function find(lang, key, params) {
    const text = lookup(lang, key);
    if (text !== undefined || !params || params.n === undefined) return text;
    return lookup(lang, key + (Number(params.n) === 1 ? 'One' : 'Many'));
}

function translate(lang, key, params) {
    const text = find(LANGS.includes(lang) ? lang : DEFAULT, key, params) ?? find(DEFAULT, key, params) ?? key;
    return text.replace(/\{(\w+)\}/g, (all, name) => (params && params[name] !== undefined ? String(params[name]) : all));
}

// cookie 的值不在清單裡就用預設 / A value that is not in the list gives the default
const pick = value => (LANGS.includes(value) ? value : DEFAULT);

// 中介軟體：req.lang、req.t，以及給模板用的 lang / Middleware: req.lang, req.t and lang for the templates
function middleware(req, res, next) {
    const lang = pick(req.cookies && req.cookies[COOKIE]);
    req.lang = lang;
    req.t = (key, params) => translate(lang, key, params);
    req.label = (code, prefix) => label(lang, code, prefix);
    res.locals.lang = lang;
    res.locals.isChinese = (lang === 'zh-TW');      // 模板不能比較字串，先算好 / The templates cannot compare strings, so we prepare it here
    next();
}

// Handlebars helper：{{t "a.b"}}、{{t "roles" user.role}}（多段用 . 接起來）、{{t "x" minutes=5}}（參數）
// Handlebars helper: several parts are joined with ".", the hash gives the values. Handlebars escapes the result like any {{value}}
function helper(...args) {
    const options = args.pop();
    const key = args.join('.');
    return translate(options.data && options.data.root ? options.data.root.lang : DEFAULT, key, options.hash);
}

// 狀態代碼的顯示文字：locales 的 status.<代碼>；沒有翻譯的代碼就照原樣顯示（不會出現 "status.XXX"）
// The text of a status code: status.<code> of the locales; a code without a translation is shown as it is (never "status.XXX")
function label(lang, code, prefix = 'status') {
    if (code === undefined || code === null || code === '') return '';
    const key = prefix + '.' + code;
    return lookup(LANGS.includes(lang) ? lang : DEFAULT, key) ?? lookup(DEFAULT, key) ?? String(code);
}

// Handlebars helper：{{statusLabel status}} 顯示徽章裡的狀態（不能叫 status，會蓋掉模板裡的 {{status}} 欄位）/ Handlebars helper: {{statusLabel status}} shows the status of a badge (not called "status": it would hide the {{status}} fields of the templates)
// 第二個參數可換群組：{{statusLabel category "categories"}} / A second value chooses another group: {{statusLabel category "categories"}}
function statusHelper(code, ...args) {
    const options = args.pop();
    const prefix = typeof args[0] === 'string' ? args[0] : 'status';
    return label(options.data && options.data.root ? options.data.root.lang : DEFAULT, code, prefix);
}

// 存使用者的選擇（不是登入資料，所以不簽章；讀的時候只接受清單裡的值）
// Keep the choice of the user (not login data, so it is not signed; only the values of the list are accepted when it is read)
function remember(res, lang) {
    res.cookie(COOKIE, pick(lang), { maxAge: ONE_YEAR, httpOnly: true, sameSite: 'lax' });
}

module.exports = { LANGS, DEFAULT, TEXTS, translate, label, middleware, helper, statusHelper, remember };
