// 交貨詳細頁頁首的「下一步」：這筆交貨現在等誰、承包商要不要做什麼
// The "next step" at the top of the delivery page: who the delivery waits for now, and whether the contractor has to do something
//
// 回傳 null（不顯示）或 { kind, key, params, action }：
//   kind   'warning'＝有人要處理（DESIGN.md：黃色＝有人要動作），'light'＝只是說明
//   key    contractor.deliveries.next.<key> 的翻譯
//   action 'messages'（傳訊息給供應商）、'rate'（完成並評分）或 null
// Returns null (nothing shown) or { kind, key, params, action }:
//   kind   'warning' = someone has to act (DESIGN.md: yellow means someone must act), 'light' = only information
//   key    the text contractor.deliveries.next.<key>
//   action 'messages' (write to the supplier), 'rate' (complete and rate) or null

function nextStep({ status, isDeclined, documentCount, slot }) {
    // 供應商退單時頁首已經有紅色說明 / A declined delivery already has the red explanation at the top
    if (isDeclined) return null;
    const hasDocuments = documentCount > 0;
    switch (status) {
        case 'SCHEDULED':
            return { kind: 'light', key: 'scheduled', params: { slot }, action: null };
        case 'PREPARING':
            return { kind: 'light', key: 'preparing', params: { slot }, action: null };
        // 貨已出發或到場卻沒有品管文件：檢驗員沒有文件可看，承包商要去催供應商
        // On the way or on site without a quality document: the inspector has nothing to review, so the contractor asks the supplier
        case 'IN_TRANSIT':
            return hasDocuments ? { kind: 'light', key: 'inTransit', params: { slot }, action: null }
                : { kind: 'warning', key: 'inTransitNoDocuments', params: { slot }, action: 'messages' };
        case 'DELIVERED':
            return hasDocuments ? { kind: 'light', key: 'delivered', params: {}, action: null }
                : { kind: 'warning', key: 'deliveredNoDocuments', params: {}, action: 'messages' };
        // 驗收完，輪到承包商完成並評分 / Inspected: now the contractor completes the delivery and rates the supplier
        case 'INSPECTED':
            return { kind: 'warning', key: 'inspected', params: {}, action: 'rate' };
        default:   // COMPLETED：整個流程結束 / COMPLETED: the loop is closed
            return null;
    }
}

module.exports = { nextStep };
