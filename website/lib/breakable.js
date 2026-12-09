// 讓長的電子郵件或網址在手機上只在 @ 和 . 的位置換行，不從單字中間斷開
// Lets a long e-mail or address wrap only at "@" and ".", never in the middle of a word on a phone
//
// 回傳已跳脫的 HTML，模板要用三層大括號：{{{breakable value}}}
// Returns escaped HTML, so the template uses three braces: {{{breakable value}}}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function breakable(value) {
    // 先跳脫，再插入 <wbr>（可換行的位置）/ Escape first, then insert <wbr> (the places where a line may break)
    const escaped = String(value == null ? '' : value).replace(/[&<>"']/g, c => ESCAPES[c]);
    return escaped.replace(/@/g, '@<wbr>').replace(/\./g, '<wbr>.');
}

module.exports = { breakable };
