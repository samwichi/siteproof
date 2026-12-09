// 模板的檢查，只讀檔案，不需要 MySQL / Checks of the templates: they only read files and need no MySQL
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// 所有 .hbs 檔 / Every .hbs file
function filesIn(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
        e.isDirectory() ? filesIn(path.join(dir, e.name)) : (e.name.endsWith('.hbs') ? [path.join(dir, e.name)] : []));
}

// 定時在背景更新的元素（hx-trigger="every ..."）要有自己的 hx-indicator，不然會用 body 繼承下來的全頁載入條，使用者沒動，頁面頂端卻定時閃一下
// An element that updates itself in the background (hx-trigger="every ...") needs its own hx-indicator; otherwise it uses the loading bar of the
// whole page that body passes down, and the top of the page flashes on a timer while the user does nothing
test('an element that updates itself on a timer does not show the loading bar of the page', () => {
    const polling = [];
    for (const file of filesIn(path.join(__dirname, '..', 'views'))) {
        for (const tag of fs.readFileSync(file, 'utf8').match(/<[a-z][^>]*hx-trigger="every [^"]*"[^>]*>/g) || []) {
            polling.push(path.basename(file));
            assert.match(tag, /\shx-indicator="this"/, path.relative(path.join(__dirname, '..'), file) + ': ' + tag);
            // 也要只換掉自己：導覽列的 hx-target:inherited="#main" 會傳給鈴鐺，鈴鐺更新時就把整個 main#main 換掉，
            // 下一次點導覽列找不到 #main，htmx 改換整個 body，導覽列就不見了
            // It also replaces only itself: the navbar's hx-target:inherited="#main" reaches the bell, whose update then replaced the whole main#main;
            // the next click in the navbar found no #main, htmx swapped the whole body, and the navbar was gone
            assert.match(tag, /\shx-target="this"/, path.relative(path.join(__dirname, '..'), file) + ': ' + tag);
        }
    }
    // 目前有通知鈴鐺與對話訊息兩個 / There are two now: the bell and the messages of a conversation
    assert.deepEqual(polling.sort(), ['badge.hbs', 'list.hbs']);
});
