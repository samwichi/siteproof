---
name: db-upgrade
description: 改 SiteProof 的資料庫結構（加資料表、加欄位、改 CHECK 規則、加索引）時使用：寫下一號的 database/NN_upgrade_xxx.sql、同步改 01_schema.sql（與需要時的 06_sample_data.sql）、備份後套用到開發資料庫、更新測試容器的 schema、跑全部測試。輸入 /db-upgrade <要改什麼> 觸發。
---

# /db-upgrade — 改 SiteProof 的資料庫結構

照下面的順序做。**每一步做完先跟 Hank 確認，不要一次全部做完**（Hank 的守則）。回覆一律用繁體中文。

## ⛔ 先停下來問 Hank 的情況

下面這些會讓資料**消失或改不回來**，寫好 SQL 後**先給 Hank 看、等他明確答應**才執行：

- `DROP TABLE`、`DROP COLUMN`、`TRUNCATE`、`DELETE`（沒有很窄的 WHERE）
- 把欄位改短、改型別（`MODIFY` / `CHANGE`），或加更嚴的 `CHECK` / `NOT NULL`（舊資料可能不符合）
- 改主鍵、改外鍵
- 重跑 `01_schema.sql` 或 `reset-demo`（會**刪掉整個資料庫**重建）

## 1. 先確認要改什麼

- 要加或改的表、欄位、型別、預設值、`CHECK` 規則、外鍵、索引。
- **現有的資料怎麼辦**：新欄位給什麼預設值？要不要幫舊資料補值（像 `15_upgrade_delivery_history.sql` 的 15.2）？
- 範例資料（`06_sample_data.sql`）要不要一起加，示範時才看得到。
- 動手前先讀現有的結構：`database/01_schema.sql` 裡相關的 `CREATE TABLE`。

## 2. 寫升級腳本：`database/NN_upgrade_<英文名稱>.sql`

- **編號接在最後一號後面**：先 `ls database/` 找最大的號碼（目前到 `15_upgrade_delivery_history.sql`）。
- 照現有腳本的格式（範例：`13_upgrade_decline.sql`、`15_upgrade_delivery_history.sql`）：

```sql
-- =====================================================================
-- Script NN (only for an existing database): <這次加了什麼，給誰用>.
-- A new database does NOT need it: 01_schema.sql has <these columns / this table> already.
-- =====================================================================

USE siteproof;

-- NN.1 <這一段做什麼、為什麼>
ALTER TABLE ...;
```

- 註解用英文，跟其他 SQL 檔一致。每一段編號 `NN.1`、`NN.2`，說明做什麼、為什麼。
- MySQL 8.4 **沒有** `ADD COLUMN IF NOT EXISTS`，所以升級腳本**只跑一次**；跑之前一定要備份（第 4 步）。
- 時間欄位存的是台灣時間（網站連線設 `time_zone = '+08:00'`）；補舊資料時用 `NOW()`、`CURDATE()` 即可，不要另外換算 UTC。
- 加 `CHECK` 的列舉值時（例：`delivery_event.event`），**網站程式裡對應的清單也要一起改**（例：`website/lib/events.js` 的 `EVENTS`）。

## 3. 同步改 `01_schema.sql`（一定要做）

新資料庫與**自動測試**都只從 `01_schema.sql` 建（測試資料庫 `siteproof_test` 每次都用它重建，CI 也是）。
只寫升級腳本、沒改 `01_schema.sql`，測試會缺表或缺欄位。

- 把同樣的改動寫進 `01_schema.sql` 對應的 `CREATE TABLE`，讓「新建」和「舊庫升級後」的結構**完全一樣**。
- 範例資料要示範新欄位的話，一併改 `06_sample_data.sql`。
- 在 `website/README.md` 該功能的段落加一句：`An existing database gets ... with database/NN_upgrade_xxx.sql.`（照現有的寫法）。

## 4. 備份，再套用到開發資料庫

**先備份**（輸出到 `database/backups/`，跟 `reset-demo` 一樣；`backups/` 不進 repo）：

```bash
mkdir -p database/backups
docker exec siteproof-mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --databases siteproof' \
  > "database/backups/siteproof-before-NN-$(TZ=Asia/Taipei date +%Y%m%d-%H%M%S).sql"
```

- 確認備份檔不是空的再往下（`ls -l`）。備份失敗就停下來問 Hank。
- 套用（密碼留在容器裡，不要寫在指令上）：

```bash
docker exec -i siteproof-mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot' < database/NN_upgrade_xxx.sql
```

- 出錯時告訴 Hank 錯誤訊息，以及怎麼用備份還原：
  `docker exec -i siteproof-mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot' < database/backups/<備份檔>`
- 套用後查一下結構對不對：`SHOW CREATE TABLE <表>;`

## 5. 更新測試容器裡的 schema（容易忘）

網站容器 `SiteProof` 只掛了 `website/`，測試讀的是容器裡**另外複製的** `/database/01_schema.sql`。
改了 `01_schema.sql` 一定要再複製一次，不然測試還在用舊的結構：

```powershell
docker exec SiteProof mkdir -p /database
docker cp database\01_schema.sql SiteProof:/database/
```

## 6. 跑全部測試

```powershell
docker start siteproof-mysql SiteProof
docker exec -w /app SiteProof npm test
```

- 要**全部通過、0 項跳過**。
- 有新的網站功能要用這個結構時，接著用 `/new-feature` 做；測試在那裡補。

## 7. 收尾

1. 跟 Hank 報告：新增或修改的檔案（完整路徑）、備份檔的位置、測試結果。
2. 問要不要 commit。Commit 只放 `NN_upgrade_xxx.sql`、`01_schema.sql`、（有改的話）`06_sample_data.sql`、`website/README.md` 與網站程式；
   **備份檔不 commit**（`database/.gitignore` 已經排除 `backups/`，用 `git status` 再確認一次）。
3. Commit 訊息用英文：第一行寫改了什麼結構，內文寫為什麼、舊資料怎麼處理；結尾照系統提示加 `Co-Authored-By`。
4. PR 說明要寫：**已經有資料庫的人要跑 `database/NN_upgrade_xxx.sql`**，以及要重新 `docker cp` 01_schema.sql 到測試容器。
