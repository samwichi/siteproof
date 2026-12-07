# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

三方並重：材料出貨閉環要三個角色都順，設計時不偏重任何一方。

- **承包商專案經理（Contractor PM）**：多在辦公室用電腦。建立出貨紀錄、發 RFQ 比價、看出貨進度與保留款、完成出貨並替供應商評分（1–5，必填）。整個閉環的發起者。
- **材料供應商（Supplier）**：常在倉庫或路上，賣家中心與出貨頁面必須能在手機上用。更新出貨狀態、上傳品質文件（PDF／JPG／PNG，最多 5 MB）、回覆報價、看自己的評分與歷史。
- **工地檢驗員（Inspector）**：在工地現場驗收。可能屬於承包商本身，或是被承包商指派的第三方檢驗公司。看品質文件、記錄實收數量、做出全部驗收／部分驗收／退貨的決定。

次要角色：

- **公司帳號（Company account）**：管理自己公司的使用者（核准或退回註冊、停用帳號）。承包商的公司帳號另外管理專案（含保留款比例）與指派第三方檢驗公司。
- **平台管理員（Admin）**：審核公司註冊、管理商品與文件。

## Product Purpose

SiteProof 把台灣營造業「材料出貨 → 狀態更新 → 品質文件 → 驗收 → 保留款 → 供應商評分」串成同一筆出貨紀錄裡的**材料出貨閉環（Material Delivery Closed-Loop）**，解決溝通零散、文件不一致、驗收紀錄不完整、供應商表現難以評估的問題。

成功的定義：一筆出貨從建立到評分，三方都能在同一個地方看到同一份可追溯的紀錄（誰、何時、做了什麼）。

## Positioning

核心機制是「一筆出貨紀錄就是唯一的事實來源」：狀態、文件、驗收結果、保留款計算、供應商評分全部掛在同一筆紀錄上，並保留完整歷史。保留款由系統依驗收後的接受金額與專案費率計算，驗收當下把費率複製進紀錄，之後改費率不影響已驗收的紀錄。

## Operating Context

- 這是**課程作品**：國立臺灣科技大學 CT5805701（Software Engineering in Construction Information Systems）的期末專案，用課程提供的資料（約 500 家供應商與其採購紀錄）加上示範用範例資料展示。
- 主要在本機用 Docker 執行（MySQL 8.4 + Node 22 容器），有 GitHub repo 與 GitHub Actions 測試。
- 角色權限與公司層級的資料隔離在每次請求時由伺服器檢查；第三方檢驗公司要被承包商指派後才看得到該承包商的出貨。
- 站內通知（鈴鐺）與站內訊息已完成；MVP 沒有推播或 e-mail。

## Capabilities and Constraints

- **技術棧（沿用課程實驗室技術，不更換）**：Express 5 + express-handlebars + mysql2 + HTMX 4 + Bootstrap 5 + Bootstrap Icons，3-tier 網頁應用。頁面多以 HTMX 局部替換 `main#main` 與表格列。
- **已完成**：Phase 1 的十個 use case（UC1–UC10）全數完成；Phase 2 的 RFQ／報價比較、站內通知、站內訊息、承包商商店、賣家中心已完成。
- **規劃中（尚未做）**：LINE 通知、付款請款、進階供應商分析、Pro 方案、ESG 碳足跡、精選供應商、行動版全面優化；Phase 3 的 OCR、預算超支警示、GPS、ERP 整合、交貨風險預測。
- **時區**：所有日期時間一律以台灣時間（Asia/Taipei）處理與顯示。
- **介面語言：中英雙語，預設英文（已決定，雙語尚未實作）**。目前介面全是英文（`lang="en"`）。2026-12-04 決定的做法：
  - **切換**：logo 上方右側的「EN｜中文」按鈕（導覽列在桌機已經太擠，所以不放導覽列；手機上也不用先打開選單），選擇存在 `lang` cookie（網址不變、登入前也能切）；不依瀏覽器語言自動切換。
  - **翻譯檔**：`website/locales/en.json`（基準）與 `zh-TW.json`，key 用「頁面.用途」；自寫的 `website/lib/i18n.js`（不加套件），缺翻譯時顯示英文。
  - **通知**：通知表改存翻譯 key 與參數，顯示時依讀的人的語言翻譯；舊通知維持英文。
  - **分批做**：基礎建設（導覽列與登入頁）→ 共用元件 → 供應商 → 承包商 → 檢驗員／公司／管理員 → 註冊與帳號 → 路由錯誤訊息 → 通知 → 收尾。
- **用語**：以 `website/locales/GLOSSARY.md` 為準。重點：交貨（delivery）、詢價單（RFQ）、報價單（quotation）、品管文件（quality documents）、驗收（inspection：全數合格／部分合格／退貨）、保留款（retention）、退單（decline）、完成並評分（complete and rate）。

## Brand Commitments

- 名稱：**SiteProof**；標語：Material Delivery & Supplier Management。
- 既有 logo：`website/public/images/siteproof-logo.png`（含名稱與標語）、`website/public/images/favicon.png`、`Assignment #1/SiteProof.png`。
- 尚未設定品牌色與語氣；需要配色時先問 Hank，或用簡潔專業的預設風格。

## Evidence on Hand

- 商業計畫書與簡報：`Assignment #1/Business_Plan_v3.pdf`、`Assignment #1/SiteProof_Business_Plan_Presentation_v3.pptx`。
- 資料模型：`ERModel.md`；資料庫 ETL 說明：`database/SiteProof_Database_ETL.pdf`。
- 示範帳號與範例資料：`website/README.md`、`database/06_sample_data.sql`（公司名稱如 Formosa Build、Taiwan Site Inspection 為虛構示範資料）。
- **沒有**真實客戶、試用者回饋、使用數據、定價或媒體報導。任何頁面都不可捏造客戶案例、推薦語、數據或價格方案。

## Product Principles

1. **一筆紀錄說完整件事**：任何新功能都要回到出貨紀錄本身，讓狀態、文件、驗收、保留款與評分可以追溯到誰、何時。
2. **三方各自的現場**：承包商在辦公桌、供應商在路上、檢驗員在工地；同一個流程要在各自的裝置與情境下都好用。
3. **伺服器說了算**：權限、公司隔離、金額計算都在伺服器端確認，介面只呈現結果，不靠前端把關。
4. **誠實的示範**：這是課程作品，只呈現真的做出來的功能與真的資料，不誇大、不捏造。

## Accessibility & Inclusion

既有程式已有明確的無障礙承諾，之後的工作要維持：

- 以 WCAG 2.2 為目標（例如觸控目標至少 24 px、評分星星對比 4.8:1）。
- 鍵盤操作：跳到主要內容的連結、清楚的 focus 外框；HTMX 換頁後焦點移到標題、換列後回到同一列（`website/public/a11y.js`）。
- 螢幕閱讀器：搜尋或換頁後以隱藏訊息播報結果數量；toast 使用 `aria-live`。
- 尊重 `prefers-reduced-motion`。
