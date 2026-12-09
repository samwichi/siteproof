---
name: SiteProof
description: Material Delivery & Supplier Management
colors:
  primary: "#b84a17"
  primary-hover: "#9c3e13"
  primary-tint: "#fdf0ea"
  primary-tint-border: "#f3d3c3"
  focus-border: "#e9a383"
  selection-bg: "#f6c9b3"
  status-blue: "#0d6efd"
  success: "#198754"
  danger: "#dc3545"
  warning: "#ffc107"
  info: "#0dcaf0"
  secondary: "#6c757d"
  dark: "#212529"
  stars-amber: "#a66100"
  body-text: "#212529"
  muted-text: "rgba(33, 37, 41, 0.75)"
  body-bg: "#ffffff"
  surface-tertiary: "#f8f9fa"
  page-bg: "#f5f6f8"
  head-bg: "#f1f3f6"
  panel-border: "#e2e5ea"
  border: "#dee2e6"
  logo-orange: "#e3672e"
  logo-navy: "#121a2e"
  logo-slate: "#4e5a6e"
  role-contractor: "#b84a17"
  role-supplier: "#121a2e"
  role-inspector: "#4e5a6e"
  role-system: "#6c757d"
typography:
  display:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", \"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", sans-serif"
    fontSize: "3rem"
    fontWeight: 600
    lineHeight: 1.2
  headline:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", \"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", sans-serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.2
  title:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", \"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", sans-serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.2
  title-sm:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", \"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.2
  body:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", \"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", \"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", \"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1
rounded:
  sm: "0.25rem"
  md: "0.375rem"
  lg: "0.5rem"
  pill: "50rem"
spacing:
  "1": "0.25rem"
  "2": "0.5rem"
  "3": "1rem"
  "4": "1.5rem"
  "5": "3rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.body-bg}"
    rounded: "{rounded.md}"
    padding: "0.375rem 0.75rem"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-success:
    backgroundColor: "{colors.success}"
    textColor: "{colors.body-bg}"
    rounded: "{rounded.md}"
    padding: "0.375rem 0.75rem"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.body-bg}"
    rounded: "{rounded.md}"
    padding: "0.375rem 0.75rem"
  button-outline-primary:
    backgroundColor: "transparent"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
    padding: "0.375rem 0.75rem"
  button-sm:
    rounded: "{rounded.sm}"
    padding: "0.25rem 0.5rem"
    typography: "{typography.body-sm}"
  status-badge:
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "0.3rem 0.55rem"
  card:
    backgroundColor: "{colors.body-bg}"
    rounded: "{rounded.lg}"
    padding: "1rem"
  input:
    backgroundColor: "{colors.body-bg}"
    textColor: "{colors.body-text}"
    rounded: "{rounded.md}"
    padding: "0.375rem 0.75rem"
  navbar:
    backgroundColor: "{colors.logo-navy}"
    textColor: "{colors.body-bg}"
    rounded: "{rounded.md}"
  shop-hero:
    backgroundColor: "{colors.primary-tint}"
    rounded: "{rounded.lg}"
    padding: "3rem"
---

# Design System: SiteProof

## Overview

**Creative North Star: "The Clear Dispatch"（清楚的出貨看板）**

SiteProof 的介面是一塊出貨看板：每一筆出貨、報價、驗收都掛著一個狀態徽章，顏色固定代表流程的某一步。使用者掃過列表就知道每一筆卡在哪裡、輪到誰動作。整套系統刻意建立在 Bootstrap 5.3 的預設元件上，三種角色（承包商、供應商、檢驗員）不需要學新的介面語言。品牌感來自兩件事：logo 的工地橘與夜藍（橘色是按鈕與連結，夜藍是導覽列），以及狀態色的一致性。品牌色和狀態色分開，不互相借用。

元件的手感是**實在、穩重**：主要動作用實心按鈕，狀態用實心徽章，表格與清單是主體，資訊密度偏高。頁面以 HTMX 局部替換，所以版面骨架（含 logo 的導覽列、主內容、頁尾）固定不動，只有 `main` 裡的內容會換。唯一偏向「行銷感」的地方是承包商商店首頁的淡橘色主視覺區塊與會微微浮起的卡片。

目前沒有深色模式，也沒有自訂字體；介面語言是英文（之後會改成中英雙語，預設仍為英文）。

**Key Characteristics:**
- 狀態色是整個系統的骨幹，同一個狀態在每一頁都用同一個顏色。
- 品牌色取自 logo：加深的工地橘用在動作與連結，夜藍用在導覽列。
- 以 Bootstrap 預設元件為主，自訂樣式極少（`website/public/site.css` 只有 24 行）。
- 表格與清單為主、資訊密度高，`btn-sm` 是最常見的按鈕尺寸。
- 平面為主，只有懸浮與 toast 才有陰影。
- 無障礙是硬性要求：清楚的焦點外框、足夠的觸控目標、尊重減少動態設定。

## Colors

品牌色取自 logo（工地橘、夜藍），狀態色沿用 Bootstrap 5.3 的主題色；兩組顏色各管各的。品牌色在 `website/public/site.css` 以 `--sp-*` CSS 變數定義，並覆寫 Bootstrap 對應元件的變數，而不是改掉整個 `--bs-primary`，這樣狀態徽章的藍色才會保留。

### Primary
- **加深工地橘（Site Orange, AA）**（`primary`）：主要按鈕、外框按鈕、文字連結、分頁目前頁、勾選框、表單聚焦光暈、鍵盤焦點外框、品牌圖示（分類圖示、新通知鈴鐺）。比 logo 原色深，白底對比 5.21:1，符合 WCAG AA。滑鼠移上去或按下時換成 `primary-hover`。
- **淡橘底（Site Tint）**（`primary-tint`，邊框 `primary-tint-border`）：承包商商店的主視覺區塊、材料卡片的圖示底、自己傳出的訊息卡片底色。
- **聚焦淡橘框（Focus Border）**（`focus-border`）：輸入框、下拉選單、勾選框取得焦點時的邊框色，搭配 `primary` 25% 透明的光暈。只當邊框用，不用在文字。
- **選取淡橘（Selection）**（`selection-bg`）：全站選取文字的底色，上面的字維持墨色（`body-text`）。
- **logo 工地橘（Logo Orange）**（`logo-orange`）：logo 原色，白底只有 3.36:1，**不可用在文字或白字按鈕**；只用在大面積或非文字元素，目前是視窗頂端的載入條。
- **夜藍（Night Navy）**（`logo-navy`）：導覽列底色，上面是白字（85% 不透明，滑鼠移上去變全白）。

### Secondary
- **驗收綠（Accepted Green）**（`success`）：確認、前進一步的動作按鈕（全站最常用的按鈕色）、「已完成（COMPLETED）」「已核准（APPROVED）」「已得標（AWARDED）」「已接受（ACCEPTED）」狀態。
- **退貨紅（Reject Red）**（`danger`）：刪除、退回、拒絕的按鈕；「已退回（REJECTED）」「已婉拒（Declined）」徽章；錯誤 toast；通知數量的紅點。

### Tertiary
- **狀態藍（Status Blue）**（`status-blue`）：只用在狀態——「運送中（IN_TRANSIT）」「已送出（SENT／ANSWERED）」徽章、出貨進度中的目前步驟，以及 `alert-primary` 的「已送出」提示框。它是 Bootstrap 原本的 primary，已經不是品牌色。
- **待驗黃（Awaiting Yellow）**（`warning`）：需要有人處理的狀態——「已送達、待驗收（DELIVERED）」「待審核（PENDING）」「待報價（TO ANSWER）」，以及提醒用的警示框。
- **備料青（Preparing Cyan）**（`info`）：只用在「備料中（PREPARING）」。
- **琥珀星（Stars Amber）**（`stars-amber`）：評分星星。刻意比 Bootstrap 的黃色深，在白底上的對比達 4.8:1。

### Neutral
- **墨色（Ink）**（`body-text`、`dark`）：內文；也是「已驗收、待完成（INSPECTED）」與「已取消（CANCELLED）」的徽章色。
- **次要灰（Muted Gray）**（`muted-text`）：日期、供應商名稱、筆數等輔助資訊，全站使用次數最多的文字樣式。
- **灰色（Secondary Gray）**（`secondary`）：「已排程（SCHEDULED）」「草稿（DRAFT）」「未得標（NOT CHOSEN）」，以及次要的外框按鈕。
- **頁面灰（Page Grey）**（`page-bg` #f5f6f8）：頁面本身的底色（`body`），極淡的灰，讓白色底板浮出來。
- **白底（Paper）**（`body-bg`）：卡片、表格、清單群組、輸入框與下拉選單的底色（`--bs-body-bg` 仍是白，只有頁面換色）。
- **表頭灰（Head Grey）**（`head-bg` #f1f3f6）：表格表頭列與卡片標頭。**淺灰面（Tertiary Surface）**（`surface-tertiary`）：商店主視覺漸層的尾端。
- **分隔線（Rule）**（`border`）：表格列之間、輸入框的邊框；白色底板的外框用稍淡的 `panel-border`（#e2e5ea）。

### 品牌資產
- `logo-orange`、`logo-navy`、**石板灰（Slate）**（`logo-slate`）都是從 `website/public/images/siteproof-logo.png` 取樣的近似值。石板灰也是檢驗員的角色色（見下方）。
- 兩張 logo：`siteproof-logo.png`（白底原圖，夜藍與石板灰字、下方有橘色標語）；`siteproof-logo-dark.png`（導覽列用的深色底版，透明背景，橘色圖形不變、「Site」白、「Proof」淺灰 #aeb7c7，拿掉標語，文字和圖形垂直置中）。夜藍底上一律用深色底版。另有 `siteproof-logo-light.png`（淺色底版：同樣透明、沒有標語，「Site」夜藍、「Proof」石板灰），用在介紹頁主視覺標題上方（桌機 72px、手機 52px 高），淡色底上不會出現白框。

### 角色色（Role Colors）
- 只用在介紹頁（`views/intro.hbs`）的角色標籤、步驟圖示與打勾記號，變數是 `website/public/site.css` 的 `--sp-role-*`。
- **承包商**（`role-contractor`）＝ `primary` 加深工地橘；**供應商**（`role-supplier`）＝ `logo-navy` 夜藍；**檢驗員**（`role-inspector`）＝ `logo-slate` 石板灰；**系統**（`role-system`）＝ `secondary` 灰。白字在四色上都超過 4.5:1。
- 刻意不用狀態藍、驗收綠、待驗黃：角色不是狀態，借用狀態色會讓人以為「供應商＝運送中」「檢驗員＝已完成」。
- 顏色只是輔助，角色名稱一定寫成文字。卡片維持一般細邊框，不加粗色上緣（圓角卡片配粗色上緣會互相打架）。

### Named Rules
**The Status Owns the Color Rule（狀態專屬色）.** 出貨流程的顏色固定：SCHEDULED 灰 → PREPARING 青 → IN_TRANSIT 藍 → DELIVERED 黃 → INSPECTED 墨 → COMPLETED 綠。新頁面要顯示同一個狀態，就用同一個顏色，不要另外挑。新的狀態要先找出它在流程裡的意義（等待、進行中、需要處理、完成、失敗），再對應到現有的顏色。

**The Yellow Means Someone Must Act Rule（黃色＝有人要動作）.** 黃色只給「卡在某個人手上、需要處理」的狀態，不拿來裝飾或強調。

**The Brand Is Not a Status Rule（品牌色不是狀態色）.** 橘色代表「可以按的東西」，從不代表流程狀態；狀態徽章不用橘色，按鈕與連結也不借用狀態色以外的意義。要做新元件時，先問它是「動作」（橘）還是「狀態」（對應表）。

**The Darkened Orange Rule（文字用加深橘）.** 文字、白字按鈕、焦點外框一律用 `primary`（#b84a17），不用 logo 原色；logo 原色只給載入條這類大面積、非文字的元素。夜藍底上的焦點外框改成白色（橘在夜藍上只有 3.3:1）。

### 照片（Imagery）
只放在「讓人想用」的頁面：介紹頁、登入與註冊入口、承包商商店的分類方塊。登入後做事的頁面（列表、詳細頁、表單、驗收）不放裝飾照片，那裡清楚與資訊密度優先。
- **風格：** 台灣都市工地的紀實照片，陰天柔光、低彩度，畫面裡有工地橘（安全背心、三角錐）與深藍（工作服）呼應品牌色；沒有字、沒有品牌標誌，人臉不是重點。原圖由 AI 生成，原始 PNG 放在 repo 外的 `photo/`（不進 git）。
- **檔案：** `website/public/images/photos/`，WebP，依顯示大小縮圖（痛點 800×450、結尾 1600×680 與手機 800×594、登入 800×1000、分類 600×400），每張約 30–85 KB。
- **用法：** 痛點卡片的 16:9 情境照（`intro-photo`，取代原本的小圖示，有描述畫面的替代文字）；介紹頁結尾的工地背景（CSS 背景，疊夜藍漸層，左邊最深放白字）；登入與註冊入口旁的 4:5 直式照（`auth-photo`，992px 以上才顯示，`loading="lazy"` 讓手機不下載）；商店分類方塊上方的 3:2 照片（`shop-category-photo`，替代文字空白，因為分類名稱就寫在下面；滑鼠移上放大 4%）。
- 圖片一律寫 `width`／`height` 並用 `aspect-ratio` 固定比例，載入時版面不跳；在首屏以下的圖用 `loading="lazy"`。
- 深色底上的區塊要把 `--bs-heading-color` 改成白色（全站標題預設夜藍，在夜藍底上會看不見）。

## Typography

**Display Font:** 系統字體（system-ui，Windows 上為 Segoe UI）
**Body Font:** 同上

**Character:** 不載入任何網路字體，完全用作業系統的字體。中性、熟悉、在工地網路差的時候也不會延遲。字體清單明確列出繁體中文字體（Noto Sans TC、蘋方-繁、微軟正黑體），中文不會落到簡體或日文字形。標題用夜藍（`logo-navy`），內文用墨色。

### Hierarchy
- **Display**（600，等寬數字，3rem，1.2）：只用在統計數字（`display-5`／`display-6`），例如供應商歷史頁的平均評分與出貨數、賣家中心的計數方塊。首頁與註冊完成頁的大圖示是用視窗高度設定大小的 Bootstrap Icons，不屬於這個字級。
- **Headline**（600，2rem，視窗窄時自動縮小，1.2，字距 -0.01em）：每頁的 `h1` 頁面標題，大多寫成 `h1 class="h2"`。HTMX 換頁後焦點會移到這裡。
- **Title**（600，2rem，1.2）：頁內區段的 `h2`。商店首頁的歡迎標題刻意用 `h1` 加上 `h2` 的大小。
- **Title small**（600，1.25rem，1.2）：頁內區段的 `h2 class="h5"`、卡片標題、側欄標題（`h5`），以及 `h4`／`h6` 的小區段。卡片標頭（`card-header`）也是 600。
- **Body**（400，1rem，1.5；中文 1.7，中文標題 1.35）：內文與表格內容；表格裡的數字用等寬數字（tabular-nums），上下對齊。`lead` 用在頁面開頭的說明。
- **Body small**（400，0.875rem，1.5）：輔助資訊，通常搭配次要灰；`btn-sm` 與 `table-sm` 也是這個大小。
- **Label**（600，0.75rem＝12px，1）：狀態徽章文字。英文是一般文字，只有第一個字大寫（例如 `IN_TRANSIT` 顯示為 On the way），不再顯示資料庫的代碼。固定 12px，不再跟著外層字級縮成 10.5px；標題旁的大徽章另加 `fs-6`。

### Named Rules
**The Heavier Heading Rule（標題 600）.** 標題、卡片標頭、統計數字一律 600：微軟正黑體沒有 500，用 500 時中文標題會顯示成一般粗細、和內文分不出來。不要再用 300 或 500 的標題。

**The Small Muted Line Rule（小字灰行）.** 次要資訊一律是「小字＋次要灰」放在主要資訊下一行（例如材料名稱下面一行寫「供應商 · 日期」），不要另外發明第三種灰或字級。

## Layout

- **容器：** `body` 本身就是 Bootstrap 的 `.container`，內容寬度跟著斷點變化（最寬 1320px）。頁面最上面就是導覽列（logo 在導覽列左側，沒有另外的頁首），然後是 `main`，最後是置中的頁尾。
- **斷點：** Bootstrap 預設（576／768／992／1200／1400px）。導覽列在 1200px 以下收合（logo 與語言切換進了導覽列後，992–1199px 排不下一列）；收合時，訊息與通知鈴鐺仍放在漢堡按鈕旁邊。1200–1399px 一列較擠，選單項目前的小圖示不顯示、帳號鈕只留人像（姓名仍給螢幕報讀）。
- **網格：** 商店首頁是 9／3 欄（材料卡片＋右側「我的進行中出貨」），手機上疊成一欄。材料卡片在 xl 為三欄、sm 為兩欄、手機一欄；分類方塊手機兩欄、lg 四欄。
- **表格：** 列表頁是主體，用 `table-responsive` 包住，窄螢幕時表格本身左右捲動，而不是整頁橫向捲動。常見組合是 `table-sm`＋`table-striped` 或 `table-hover`。`table-responsive` 本身就是白色底板（見 Cards / Containers）；表頭列是表頭灰底、石板灰字、600；條紋是極淡的夜藍（2.5%）；滑鼠移上的列是淡橘（`primary-tint`）。卡片裡的表格不再加一層框。
- **間距：** Bootstrap 的 0.25／0.5／1／1.5／3rem 階層。區塊之間多用 `mb-4`，卡片網格用 `g-3`。
- **固定在視窗上的層：** 頂端 4px 的載入進度條（z-index 2200）、右上角的 toast 區（z-index 2100，最寬 28rem）、鍵盤用的「跳到主要內容」連結（z-index 2300）。

## Elevation & Depth

三層：淡灰的頁面、放在上面的白色底板（卡片、表格、獨立的清單群組）、浮在內容之上的東西（toast、下拉選單）。白色底板靠細邊框加一層極淡的靜態陰影和頁面分開；陰影很淡，只是讓底板「放」在頁面上，不是浮起來。較明顯的陰影仍只在兩種情況出現：一是使用者把滑鼠移到（或用鍵盤聚焦到）商店卡片上，卡片會浮起 2px；二是浮在畫面上的 toast 訊息。

### Shadow Vocabulary
- **底板（Panel）**（`box-shadow: 0 1px 2px rgba(18, 26, 46, .05), 0 1px 3px rgba(18, 26, 46, .04)`，CSS 變數 `--sp-panel-shadow`）：靜止的卡片、`table-responsive`、獨立的清單群組。夜藍色調，不用純黑。
- **懸浮浮起（Hover lift）**（`box-shadow: 0 .5rem 1rem rgba(0, 0, 0, .12)`，加 `translateY(-2px)`，0.15s ease）：商店的材料卡片與分類方塊，滑鼠移上去或鍵盤聚焦時。開啟減少動態設定時取消位移與過場。
- **浮層（Overlay）**（`box-shadow: 0 .5rem 1rem rgba(0, 0, 0, .15)`）：toast 訊息。

### Named Rules
**The Resting Panel Rule（靜態底板）.** 靜止的白色底板只用「底板」那一層極淡陰影，不加更重的；更重的陰影只回應狀態（懸浮、聚焦）或表示浮在內容之上（toast）。頁面上的其他東西（標題、說明、按鈕、表單）直接放在淡灰頁面上，不加底板。

## Shapes

輕微圓角，整套一致：按鈕、輸入框、徽章都是 `rounded.md`（0.375rem）；卡片、表格底板、清單群組是 `rounded.lg`（0.5rem）；小按鈕與材料圖示底是 `rounded.sm`（0.25rem）；商店主視覺區塊是 `rounded.lg`（0.5rem）；通知數量的紅點是膠囊形（`rounded.pill`）。邊框都是 1px 的 `border` 色；被選中的分類方塊改成 2px 的橘色邊框。導覽列也是 `rounded.md`。

## Components

### Buttons
實在、可以放心按下去。
- **Shape:** 輕微圓角（0.375rem）；`btn-sm` 為 0.25rem。
- **Success（最常用）：** 綠色實心，用在「讓流程往前走」的動作——更新出貨狀態、送出驗收、完成並評分、核准。
- **Primary：** 加深工地橘實心，用在搜尋、儲存、一般送出、登入，以及**新增**（New delivery、New document、New RFQ、Create project、Add、Invite、Appoint）。新增不是「讓流程往前走」，所以不用綠色；綠色是 COMPLETED 等狀態的顏色，留給推進流程的動作。
- **編輯（鉛筆）：** 一律用 `btn-outline-primary`（橘色外框）。它常緊貼著紅色實心的刪除鈕，兩顆都實心時深橘和紅在手機上太像、容易按錯，所以實心紅只留給刪除。
- **Danger：** 紅色實心，用在刪除、退回、拒絕。需要確認的破壞性動作才用實心，次要的用 `btn-outline-danger`。
- **Outline：** `btn-outline-primary` 和 `btn-outline-secondary` 用在次要動作（例如商店側欄的「新的報價請求」「改用表格看全部商品」）。灰色外框用深一階的 #5c636a，不用 Bootstrap 原本的 #6c757d：後者在淡灰頁面底只有 4.34:1，不到 AA。
- **Size:** 表格列裡的按鈕一律用 `btn-sm`（全站 59 處）。
- **Hover / Focus:** 顏色加深（橘色按鈕換成 `primary-hover`）；所有可聚焦元素在鍵盤聚焦時都有 3px 的橘色外框，外框距離元素 2px（導覽列上改白色）。
- **導覽列上的按鈕：** 夜藍底上的「Sign out」「Register」用白色外框按鈕（`btn-outline-light`）。

### Status Badges（招牌元件）
「清楚的出貨看板」的核心。
- **Style:** Bootstrap `badge text-bg-*`，實心底色，12px、字重 600，內距 0.3rem／0.55rem；英文內容是一般文字（例如 On the way），用語照 `website/locales/GLOSSARY.md`。同一個狀態在每一頁都是同一個顏色（供應商中心「接下來的交貨」也照對應表）。
- **對應：** 由各 route 的 `BADGES` 物件決定（例如 `website/routes/deliveries.js`、`website/routes/quotations.js`、`website/routes/rfqs.js`）。出貨：SCHEDULED secondary、PREPARING info、IN_TRANSIT primary、DELIVERED warning、INSPECTED dark、COMPLETED success。報價：TO ANSWER warning、ANSWERED primary、ACCEPTED success、NOT CHOSEN secondary、CANCELLED dark、CLOSED light。RFQ：DRAFT secondary、SENT primary、AWARDED success、CANCELLED dark。公司審核：PENDING warning、APPROVED success、REJECTED danger。這裡的 `primary` 是 Bootstrap 的 `text-bg-primary`，顯示為狀態藍（`status-blue`），不是品牌橘。
- **附加徽章：** 狀態徽章旁可以再加一個紅色的「Declined」之類的旗標徽章。

### Cards / Containers
- **Corner Style:** 0.5rem（`rounded.lg`），卡片、`table-responsive`、獨立的清單群組一致。
- **Background:** 白底放在淡灰頁面上，1px `panel-border` 邊框；卡片標頭是表頭灰底、600。
- **Shadow Strategy:** 靜止時是「底板」那層極淡陰影；可點的商店卡片在懸浮時再浮起（見 Elevation & Depth）。
- **Internal Padding:** 1rem（`card-body`）。可點的卡片整張是一個連結，材料名稱最多兩行，超過截斷，完整名稱放在 title 屬性。

### Inputs / Fields
- **Style:** Bootstrap `form-control`／`form-select`，白底、1px 邊框、0.375rem 圓角。商店搜尋用大尺寸的 `input-group`，左邊是搜尋圖示，右邊直接接橘色的搜尋按鈕。
- **Focus:** 淡橘邊框加 0.25rem 的半透明橘色光暈；勾選框與單選鈕勾選後是橘色。
- **Error:** 伺服器回傳錯誤時，不換掉表單，而是在右上角跳出紅色 toast（停留 10 秒、可手動關閉），使用者填的內容保留在畫面上。

### Navigation
- **Style:** Bootstrap `navbar` 加上 `data-bs-theme="dark"` 與自訂的 `site-navbar`：夜藍底、輕微圓角、白字，每個項目前面有一個 Bootstrap Icons 圖示。最左邊是深色底版 logo（48px 高；576px 以下 40px、400px 以下 36px，讓手機上 logo、訊息、鈴鐺、選單鈕排得下一列），它就是回首頁的連結（螢幕報讀念「SiteProof 首頁」），沒有另外的「首頁」項目。語言切換（EN／中文，白色外框按鈕組，一般 POST 表單、不走 HTMX）在右側、訊息與鈴鐺的前面。選單項目依角色顯示（承包商、公司帳號、檢驗公司、管理員各不相同）。訊息、鈴鐺與帳號連結在選單清單外，另外設成同樣的白字。
- **Mobile:** 1200px 以下收合成漢堡選單；logo、訊息與通知鈴鐺留在外面，語言切換收進選單最下面（和帳號選單同一列），未讀數用紅色膠囊徽章。收合時 logo、選單鈕、每個選單項目與語言按鈕都至少 44px 高。

### Toast 訊息
- 右上角固定，`aria-live="polite"`。成功訊息是綠色（最常見）、4 秒後自動消失；錯誤訊息是紅色、停留 10 秒；少數提醒用黃色、資訊用藍或青。用的是 Bootstrap `alert` 加上浮層陰影。

### 下一步提示（Next Step）
- 承包商的交貨詳細頁，標題下面一行，告訴使用者「這筆交貨現在等誰、自己要不要做什麼」（`website/lib/nextStep.js`）。
- 只是說明時用 `alert-light` 加資訊圖示，例如「運送中，預計 … 到場」；要有人處理時用黃色 `alert-warning` 加警告圖示，右邊放一個動作按鈕。只有兩種情況要處理：貨已出發或到場卻沒有品管文件（按鈕：傳訊息給供應商），以及已驗收、等承包商完成並評分（按鈕：完成並評分）。
- 已完成或供應商退單時不顯示（退單已有紅色說明）。

### 詳細頁版面（Detail Layout）
- 交貨詳細頁：左欄是訂單，右欄依序疊「驗收與保留款」「品管文件」「供應商評分」，下面整列是交貨紀錄。
- 卡片不拉成一樣高（不用 `h-100`）：還沒有內容的卡片只有一行，不會留下一大塊空白。手機上照同樣順序排成一欄。
- **進度列**（`.delivery-steps`）：一條連續的線，不用徽章（未來步驟才不像按鈕）。做完的步驟是綠點打勾、目前步驟是較大的狀態藍點加淡色光圈（`aria-current="step"`）、還沒到的是空心灰點；名稱不靠顏色區分，目前步驟用粗體。768px 起橫排、時間在名稱下面；手機上直排，時間對齊成一欄。
- **欄位清單**（`.detail-fields`，`dl`）：左邊灰色名稱（不加冒號）、右邊值，名稱欄寬固定讓值對齊；金額加粗、數字等寬。交貨詳細頁、詢價單詳細頁（承包商）、詢價內容（供應商報價頁）、公司資料（管理員）都用這個排法；新的詳細頁也照用，不要再寫「**名稱：**值」。欄位下面的附註（例如建立者）用 `.detail-fields-footer`。
- 評分卡片：驗收前只寫「驗收後才能評分。」；驗收後才寫「還沒有評分。」並放按鈕。交貨紀錄用 14px、內距小一點，比上面的卡片輕。

### 商店主視覺（Shop Hero）
- 只在承包商商店首頁：淡橘色由左上往右下漸層到淺灰（`primary-tint` → `surface-tertiary`），淡橘邊框，0.5rem 圓角，內距 1.5rem（md 以上 3rem），裡面放歡迎標題、一句說明和大尺寸搜尋列。

## Do's and Don'ts

### Do:
- **Do** 用現有的 Bootstrap 元件與 utility class 組新頁面；需要自訂時才加進 `website/public/site.css`，並在註解寫明原因（目前每條自訂樣式都有註解）。
- **Do** 狀態一律用對應表裡的徽章顏色；新狀態先對應到流程意義，再沿用現有顏色。
- **Do** 表格列裡的動作用 `btn-sm`，往前推進流程的動作用綠色（success），破壞性動作用紅色（danger）。
- **Do** 次要資訊用「小字＋次要灰」放在下一行。
- **Do** 品牌色用 `website/public/site.css` 裡的 `--sp-*` 變數，不要在頁面裡寫死色碼。
- **Do** 保留 3px 橘色焦點外框（夜藍底上為白色）、至少 24px 的觸控目標（分頁按鈕最小寬 2rem），以及動態效果的 `prefers-reduced-motion` 關閉規則。
- **Do** 寬表格用 `table-responsive` 包住，讓表格自己捲動，不要讓整頁橫向捲動。

### Don't:
- **Don't** 把同一個狀態在不同頁面用不同顏色顯示。
- **Don't** 把黃色（warning）拿來裝飾或強調；它只代表「有人要處理」。
- **Don't** 在登入後做事的頁面（列表、詳細頁、表單）放裝飾照片，也不要用有文字、品牌標誌或看得清人臉的照片。
- **Don't** 把橘色用在狀態徽章，或把整個 Bootstrap `--bs-primary` 改成橘色（會連帶把 IN_TRANSIT 等藍色徽章改掉）。
- **Don't** 用 logo 原色 #e3672e 當文字色或白字按鈕底色；它在白底只有 3.36:1。
- **Don't** 替靜止的卡片、表格或區塊加比「底板」更重的陰影，也不要把標題、說明、按鈕另外包成白色底板。
- **Don't** 用 Bootstrap 原本的亮黃色顯示評分星星；星星用琥珀色（`stars-amber`），才有足夠對比。
- **Don't** 載入網路字體或另外引入一套 UI 框架；這個專案沿用課程實驗室的 Bootstrap 5 技術。
