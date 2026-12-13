# 每日新鮮事 版本紀錄

網址：https://www.wiseshare.com.tw/freshbrand

版本號規則：`主版本.次版本`。新增功能或內容調整升次版本（v1.1、v1.2），大改版升主版本（v2.0）。
每次更新請同步修改 `index.html` 內兩處畫面版本標示（頁首標題旁、頁尾）、`<meta name="app-version">`、`sw.js` 的 `VERSION`，並在此檔最上方新增一筆紀錄。

## v1.1（2026-12-13）

- 新增 PWA 支援：可「加入主畫面」以獨立視窗開啟，並支援離線使用。
- 新增 `manifest.webmanifest`、`sw.js` 與圖示（192、512、maskable、apple-touch-icon）。
- Service Worker 一併快取 Tailwind、Lucide 圖示與 Google 字型，離線時樣式與圖示不會消失。
- 升版時 `sw.js` 內的 `VERSION` 也要同步修改，舊快取才會被清掉。

## v1.0（2026-12-13）

- 首次部署，由「探索新事物」更名為「每日新鮮事」。
- 收錄 72 則財經、投資、管理、銷售的商業思維與行為經濟學速成知識卡。
- 功能：新增自訂速成課、收藏、精熟進度、實戰筆記、備份／匯入、連續造訪天數。
- 學習進度與筆記存於使用者瀏覽器本機（localStorage，鍵名前綴 `ent72_`）。
