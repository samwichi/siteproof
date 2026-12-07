# 中英用語對照表 / Glossary (English → 繁體中文)

翻譯 `en.json` → `zh-TW.json` 時一律照這張表。要改用語先改這裡，再改翻譯檔，全站才會一致。
Every translation from `en.json` to `zh-TW.json` follows this table. Change a term here first, then in the translation files, so the whole site stays consistent.

2026-12-04 由 Hank 確認。

## 角色與組織 / Roles and organizations

| English | 中文 |
|---------|------|
| Contractor | 承包商 |
| Supplier | 供應商 |
| Inspector | 檢驗員 |
| Inspection company | 檢驗公司 |
| Company account | 公司管理帳號 |
| Administrator | 系統管理員 |
| Project | 工程專案 |

## 核心流程 / Core workflow

| English | 中文 | 備註 |
|---------|------|------|
| Delivery | 交貨 | 中性用語，供應商與承包商都用它；不用「出貨」「進料」 |
| Time slot | 交貨時段 | |
| Quality documents | 品管文件 | |
| Inspection | 驗收 | |
| Received quantity | 進場數量 | |
| Accepted quantity | 驗收合格數量 | |
| Accepted value | 驗收金額 | |
| Retention | 保留款 | |
| Retention rate | 保留款比例 | |
| Complete and rate | 完成並評分 | |
| Decline（供應商不接這筆交貨） | 退單 | |

## 採購 / Purchasing

| English | 中文 |
|---------|------|
| RFQ (Request for quotation) | 詢價單 |
| Quotation | 報價單 |
| Lead time | 交貨期 |
| Minimum order | 最低訂購量 |
| Seller center | 供應商中心 |
| Shop | 商店 |
| Catalog | 型錄 |
| List / Unlist (a product) | 上架／下架 |
| Appoint (an inspection company) | 指派 |

## 文件類型 / Document types

資料庫存的是英文值（`routes/documents.js` 的 `DOC_TYPES`），只有畫面顯示翻譯。

| English | 中文 |
|---------|------|
| Delivery Note | 送貨單 |
| Mill Certificate | 出廠證明書 |
| Concrete Test Report | 混凝土試驗報告 |
| Tensile Test Report | 拉力試驗報告 |
| Cement Test Report | 水泥試驗報告 |
| Other | 其他 |

## 狀態徽章 / Status badges

資料庫的狀態代碼不變，中文介面的徽章顯示中文。

| 類別 | English → 中文 |
|------|----------------|
| 交貨 | SCHEDULED 已排定 · PREPARING 備貨中 · IN_TRANSIT 運送中 · DELIVERED 已到場 · INSPECTED 已驗收 · COMPLETED 已完成 |
| 報價（供應商看） | TO ANSWER 待報價 · ANSWERED 已報價 · ACCEPTED 已得標 · NOT CHOSEN 未得標 · CANCELLED 已取消 · CLOSED 已截止 |
| 詢價單 | DRAFT 草稿 · SENT 已發出 · AWARDED 已決標 · CANCELLED 已取消 |
| 公司審核 | PENDING 待審核 · APPROVED 已核准 · REJECTED 已退回 |
| 驗收結果 | Fully accepted 全數合格 · Partially accepted 部分合格 · Rejected 退貨 |

## 格式 / Formats

- 金額維持 **NT$**（例：NT$ 49,800），不改成「元」。
- 日期維持 `2026-12-04` 格式，中英文相同；時間一律台灣時間。
- 使用者輸入的資料（專案名稱、材料名稱、公司名稱、備註）不翻譯。
