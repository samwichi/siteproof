// The history of a delivery (table delivery_event): every step and every change with its time and its user.
// The routes call record() with the same connection as the change itself (inside the transaction when there is one),
// so the history and the delivery never disagree.
const EVENTS = {
    CREATED: 'Created', CHANGED: 'Changed (quantity, price or time slot)', DECLINED: 'Declined', ACCEPTED_AGAIN: 'Accepted again',
    PREPARING: 'Being prepared', IN_TRANSIT: 'On the way', DELIVERED: 'Delivered on site',
    INSPECTED: 'Inspected', INSPECTION_CHANGED: 'Inspection changed', INSPECTION_DELETED: 'Inspection deleted (waits for inspection again)',
    COMPLETED: 'Completed and rated', RATING_CHANGED: 'Rating changed', RATING_DELETED: 'Rating deleted (waits for the rating again)'
};

// 系統寫的備註一律存英文，用 locales 的 eventNotes 模板組成；明細頁顯示時再翻（lib/i18n.js 的 fromEnglish）。退單原因是使用者寫的，照原文
// The notes written by the system are stored in English, made from the eventNotes templates of the locales; the detail page
// translates them when they are shown (fromEnglish of lib/i18n.js). The reason of a decline is written by the user and stays as it is.
const i18n = require('./i18n');
const note = (key, params) => i18n.translate('en', 'eventNotes.' + key, params);

async function record(conn, deliveryId, event, userId, note) {
    await conn.execute('INSERT INTO delivery_event (delivery_id, event, user_id, note) VALUES (?, ?, ?, ?)',
        [deliveryId, event, userId, note ? String(note).slice(0, 200) : null]);
}

module.exports = { record, note, EVENTS };
