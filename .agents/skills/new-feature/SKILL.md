---
name: new-feature
description: 在 SiteProof 網站加一個新功能（新頁面、新的 CRUD、新的流程步驟）時使用：照專案慣例從 main 開分支、寫路由與畫面、掛權限、發通知、補測試、在容器裡跑測試。輸入 /new-feature <功能描述> 觸發。
---

# /new-feature — 在 SiteProof 加一個新功能

照下面的順序做。**每一步做完先跟 Hank 確認，不要一次全部做完**（Hank 的守則）。
回覆一律用繁體中文；程式碼註解一律中英並行（例：`// 計算保留款 / Calculate the retention`）。

## 0. 先確認需求，再動手

先用一小段話跟 Hank 對齊，沒問清楚不要開始寫：

- **誰用**：哪個角色（`CONTRACTOR_PM`、`SUPPLIER`、`INSPECTOR`、`COMPANY`、`ADMIN`）？
- **看到誰的資料**：只看自己公司？承包商看自己的專案？檢驗員看被指派的承包商？
- **能做什麼**：列表、新增、修改、刪除？什麼狀態下不能改（例：檢驗後文件就不能改）？
- **要通知誰**：誰該在鈴鐺收到通知？
- **要不要改資料庫**：要的話，先用 `/db-upgrade` 做完資料庫，再回來做這裡。

## 1. 開分支

```bash
git switch main && git pull --ff-only && git switch -c feature/<簡短英文名稱>
```

工作目錄有沒 commit 的修改擋住切換時，先問 Hank 怎麼處理，不要自己丟掉。

## 2. 路由：`website/routes/<name>.js`

**照抄 `website/routes/documents.js` 的結構**，它是最完整的範例（列表、新增、修改、刪除、上傳、通知都有）。

- 開頭的註解說明這個功能做什麼、誰能看哪些資料、什麼狀態下能改。
- `const db = () => app.connection.promise();`，SQL 一律用 `?` 參數，**絕不拼接使用者輸入**。
- **公司歸屬寫在同一句 SQL 裡**：讀、改、刪都加 `AND <表>.org_id = ?`（`req.user.orgId`），
  改和刪看 `result.affectedRows === 0` 回 409 或 404，不要「先查再改」。
- **狀態規則也寫在同一句 SQL 裡**（例：`AND d.status NOT IN ('INSPECTED', 'COMPLETED')`），不能只靠畫面藏按鈕。
- **會改資料的動作不能用 GET**（網站沒有 CSRF token，靠 `sameSite: 'lax'` 的 cookie 保護）。
- 列表用 `lib/listing.js` 的 `readList`（搜尋、狀態篩選、排序、分頁），設定照 `documents.js` 的 `LIST`。
- 錯誤用 `lib/respond.js`：`fail(res, '給使用者看的英文訊息', status)`；資料庫錯誤用 `fail(res, sqlMessage(err))`，不要把 SQL 細節回給使用者。
- **多句 SQL 要一起成功或一起失敗**時，用 `lib/transaction.js` 的 `inTransaction()`。
- **改到 delivery 的狀態或內容**時，用 `lib/events.js` 的 `events.record()` 記到歷程（在同一個交易裡）。
- **上傳檔案**一律經 `lib/upload.js`（`readFiles`、`saveFiles`、`removeFiles`），不要自己處理檔案。
- **日期一律台灣時間**：資料庫的日期在 SQL 用 `DATE_FORMAT(欄位, '%Y-%m-%d')`；JS 的今天用
  `new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' })`。**不要用 `toISOString().slice(0, 10)`**（`check-utc-date.js` hook 會抓出來要求修正）。
- 畫面上的文字（按鈕、訊息、通知）用**英文**，跟全站一致。

## 3. 畫面：`website/views/<name>/`

照 `website/views/documents/` 的分法：

| 檔案 | 用途 |
|------|------|
| `index.hbs` | 整頁：標題、說明、新增按鈕、`{{> list/controls}}`、表格、`{{> list/pager}}` |
| `row.hbs` | 表格的一列（列表與修改後共用） |
| `new.hbs` | 新增表單 |
| `edit.hbs` | 列內的修改表單 |
| `rowToast.hbs` | 存好後的一列加上 toast 訊息 |

- HTMX 4 + Bootstrap 5 + Bootstrap Icons。按鈕要有 `title` 和 `aria-label`，圖示加 `aria-hidden="true"`。
- Handlebars **不要用 `{{{ }}}`** 放使用者輸入的內容（會變成 XSS）。
- Handlebars 不能比較值，要比較的在路由先算好（例：`documents.js` 的 `prepare()`）。
- 表格外包 `<div class="table-responsive">`，手機也要能看（RWD）。

## 4. 掛上路由：`website/app.js`

```js
const <name> = require('./routes/<name>');
<name>.connection = connection;
app.use('/<path>', requireRole('<ROLE>'), <name>);
```

- **一定要有 `requireRole`**。同一個 router 給多個角色用時，路由裡要再分角色能做的事。
- 路徑互相包含時，長的放前面（例：`/admin/users` 要在 `/admin` 前面）。
- 需要的話，在 `website/views/navbar.hbs` 該角色的區塊加選單連結。

## 5. 通知：`website/lib/notify.js`

對方需要知道的變動（新增、修改、刪除、狀態改變）都要通知，**更正與撤銷也要**。

- 用 `notify.toCompany`、`notify.toInspectors` 或 `notify.toUsers`；內容用 `notify.aboutDelivery` 或 `notify.aboutRfq` 組；連結用 `notify.pages`。
- 最後一個參數傳 `req.user.id`：動手的人自己不收到通知。
- **通知只是輔助**：放在資料存好之後，通知出錯不能讓已存好的變更被當成失敗。
  參考 `documents.js` 的 `tellAbout()`：包 `try/catch`，出錯只寫 log。
- 什麼都沒改的儲存不要發通知。

## 6. 測試：`website/tests/`

- 跟現有流程有關的（delivery 的建立、出貨、文件、檢驗、評分）加在 `tests/closedLoop.test.js` 對應的段落；
  獨立的功能開新的 `tests/<name>.test.js`，開頭照 `closedLoop.test.js` 抄 `before`、`after`、`guard`。
- 用 `tests/helpers/browser.js` 的 `Browser` 模擬各角色登入；上傳檔案用 `FormData`。
- **每個功能都要測「不該成功的」**：別家公司改不到（404 或 409）、錯的角色進不來、錯的狀態不能改、錯的值被拒絕。
- 有通知的要測：該收到的人收到、動手的人自己沒收到。
- 測試裡要換算台灣時間的日期，該行加 `tz-ok` 註記（見 `closedLoop.test.js` 的 `slot()`）。

## 7. 在容器裡跑全部測試

本機連不到資料庫（`config.js` 指向 Docker 內部 IP），一定要在容器裡跑：

```powershell
docker start siteproof-mysql SiteProof
docker exec -w /app SiteProof npm test
```

- 要**全部通過、0 項跳過**（CI 會把「有測試被跳過」判定為失敗）。
- 測試改到開發資料庫的範例資料要還原。

## 8. 收尾

1. 改到路由、SQL、上傳或權限時，用 **`security-reviewer` 子代理**審查這個分支，有 🔴 嚴重的先修。
2. 跟 Hank 報告改了哪些檔案（完整路徑）、測試結果，問要不要 commit、開 PR。
3. Commit 訊息用英文：第一行寫做了什麼，內文寫為什麼；結尾照系統提示加 `Co-Authored-By`。
4. 開 PR 前先 `git status`，**只放這個功能的檔案**，Hank 其他沒 commit 的東西不要一起放。
5. 推上 GitHub 前確認沒有金鑰、密碼、個資（`config.js`、`.cookie-secret`、`uploads/` 都在 `.gitignore`）。
