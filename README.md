# 智享數位資通官網

網址：https://www.wiseshare.com.tw （以 GitHub Pages 架設）

## 怎麼修改

各頁的主要內容放在 `_build/pages/*.html`，共用的頁首、主選單、頁尾寫在 `_build/build.py`。改完執行：

```
python3 _build/build.py
```

會重新產生根目錄的各個 `.html` 頁面。`_build` 資料夾不會出現在網站上。

## 頁面

- `index.html` 首頁
- `services.html` 轉型領域總覽（3×3 服務矩陣）
- `services-management.html` 企業經營轉型、`services-sales.html` B2B 銷售轉型、`services-digital.html` 企業數位轉型、`services-succession.html` 接班傳承專案
- `methodology.html` 服務模式（培訓、一對一、陪跑）
- `checkup.html`＋`checkup.js` 3 分鐘企業轉型健檢（瀏覽器計分；`checkup.js` 的 `ENDPOINT` 填入 Google Apps Script 網址後，才會改為「留資料寄送完整報告」）
- `about.html` 關於我們、`team.html` 顧問團隊、`contact.html` 預約免費診斷、`privacy.html` 隱私權聲明
- `style.css` 全站共用樣式、`CNAME` 自訂網域設定

黃底的「【待填】」「【待確認】」是尚未提供或需要確認的資料。

## 工具

- `sales_nego/` AI 雙人議價模擬器（B2B 業務心法＋6-4-2 ROI 價值論述）。AI 連線透過 Google Apps Script，設定方式見 `sales_nego/_gas/README.md`。
- `expense/` 收支管理報表 v1.1.5（iPhone 語音採持續聆聽、語音記帳、收入／支出分類、月收支總結、CSV 匯入匯出；只限手機；資料只存在使用者瀏覽器的 localStorage，可安裝為 PWA）。
- `supply_chains/` 概念股供應鏈地圖 v2.3（首頁方格＋AI 電力、Google TPU 與自研 AI 晶片、AI 太空資料中心、ABF 載板、AI 伺服器、GPU（輝達與 AMD）、台積電、半導體、通信網路、CPO、光通訊、低軌衛星、機器人十三張互動地圖；台股與美股附 FinLab 個股連結；頁首顯示台股三大法人資金流入／流出估算，公司方格標示最近收盤漲跌幅（海外股來源 Yahoo Finance）；兩者由 `_build/supply_chains/update_flow.mjs` 每個交易日盤後更新 `flow.json` 與 `quotes.json`；純靜態網頁，可安裝為 PWA 並離線瀏覽）。
