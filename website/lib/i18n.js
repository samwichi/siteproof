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

// ---------- 存成英文的句子，顯示時翻譯 / Sentences stored in English, translated when they are shown ----------
// 通知存在資料庫裡的是英文句子（lib/notify.js 用 locales 的英文模板組成）。顯示時拿它去比對同一群組的每個英文模板，
// 對上了就取出參數、填進使用者語言的模板；對不上（例如舊的句型、被截斷的長句）就照原文顯示。資料庫結構不用改。
// The notifications are stored as English sentences (lib/notify.js builds them from the English templates of the locales).
// When one is shown, it is compared with every English template of the same group; on a match the values are taken out and
// put into the template of the language of the user. Without a match (an old wording, a long sentence that was cut) it is
// shown as it is. The database needs no change.

// 參數本身是英文代碼或英文名稱時，用哪個群組翻譯（反查英文值）/ Values that are English codes or names, and the group that translates them (found by their English value)
const VALUE_GROUPS = { docType: 'docTypes', oldType: 'docTypes', newType: 'docTypes', decision: 'contractor.deliveries.decisions', role: 'roles' };

// 一個群組的英文模板變成 [key, 正規表示式]，算一次就記住 / The English templates of a group as [key, regular expression], made once
const PATTERNS = {};
function patterns(group) {
    if (!PATTERNS[group]) {
        const texts = group.split('.').reduce((obj, part) => obj && obj[part], TEXTS[DEFAULT]) || {};
        PATTERNS[group] = Object.entries(texts).map(([key, text]) => {
            // 模板的文字照字面比對，{name} 變成具名群組 / The text of the template is matched literally, {name} becomes a named group
            const source = text.split(/(\{\w+\})/).map(part => {
                const name = /^\{(\w+)\}$/.exec(part);
                return name ? '(?<' + name[1] + '>[\\s\\S]+?)' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            }).join('');
            return [key, new RegExp('^' + source + '$')];
        });
    }
    return PATTERNS[group];
}

// 英文值 → 使用者語言的文字（找不到就照原樣）/ An English value in the language of the user (unchanged when it is not found)
function translateValue(lang, group, value) {
    const english = group.split('.').reduce((obj, part) => obj && obj[part], TEXTS[DEFAULT]) || {};
    const code = Object.keys(english).find(c => english[c] === value);
    return code === undefined ? value : (lookup(lang, group + '.' + code) ?? value);
}

// 把群組裡某個英文模板組成的句子翻成 lang / Translate into lang a sentence made from one of the English templates of the group
function fromEnglish(lang, text, group) {
    if (!LANGS.includes(lang) || lang === DEFAULT || !text) return text;
    for (const [key, regex] of patterns(group)) {
        const match = regex.exec(text);
        if (!match) continue;
        const params = {};
        for (const [name, value] of Object.entries(match.groups || {})) {
            params[name] = VALUE_GROUPS[name] ? translateValue(lang, VALUE_GROUPS[name], value) : value;
        }
        return translate(lang, group + '.' + key, params);
    }
    return text;
}

// 存使用者的選擇（不是登入資料，所以不簽章；讀的時候只接受清單裡的值）
// Keep the choice of the user (not login data, so it is not signed; only the values of the list are accepted when it is read)
function remember(res, lang) {
    res.cookie(COOKIE, pick(lang), { maxAge: ONE_YEAR, httpOnly: true, sameSite: 'lax' });
}

module.exports = { LANGS, DEFAULT, TEXTS, translate, label, fromEnglish, middleware, helper, statusHelper, remember };
