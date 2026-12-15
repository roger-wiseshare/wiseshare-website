# crm_kam 會員系統設定（一次性，約 15 分鐘）

目標：第一層公開；第二層（第 2～4 章）需登入且經核准；第三層（第 5、6 章、附錄）僅管理員／進階會員。
管理員 = 以 `rogerwang@wiseshare.com.tw` 登入且 Email 已驗證。

## 1. 建立 Firebase 專案
1. 開啟 https://console.firebase.google.com ，建立專案（名稱自訂，例如 wiseshare-members；Analytics 可關閉）。
2. 專案設定 → 一般 → 您的應用程式 → 新增「網頁應用程式」，複製 SDK 設定值（apiKey 等）。這些值可公開，不是機密。

## 2. 啟用登入方式
Authentication → 登入方式：啟用「電子郵件／密碼」與「Google」。
Authentication → 設定 → 已授權網域：加入 `www.wiseshare.com.tw`（以及 `wiseshare.com.tw`）。

## 3. 建立 Firestore 並貼上安全規則
1. Firestore Database → 建立資料庫（正式版模式；地區建議 asia-east1 台灣）。
2. 規則 → 把本資料夾的 `firestore.rules` 全文貼上 → 發布。這份規則才是真正的鎖，請務必發布。

## 4. 填入設定
把第 1 步的設定值貼進 `firebase-config.js`（取代 YOUR_ 開頭的欄位），推送到 GitHub。

## 5. 上傳內容包
1. 用你的管理員 Gmail 登入網頁（Google 登入即可，已自動驗證 Email）。
2. 頁首按「管理」→「內容同步」→ 選 `crm_kam_content_v1.2.json` → 匯入。成功會列出 6 章。
3. 內容包含第二、三層全文，請自行保管，**不要放進 GitHub 倉庫**。

## 6. 日常管理
- 新會員註冊並驗證 Email 後，狀態為「待核准」；到「管理 → 會員管理」按「核准」。
- 「升進階」可讓該會員閱讀第三層；「停用」會立即收回權限。
- 改版時重新匯入新的內容包即可覆蓋，不需動程式。

## 驗證（建議）
- 用一個全新 Gmail 註冊 → 驗證 Email → 應看到「等待管理員核准」且沒有任何章節內容。
- 核准後 → 第 2～4 章出現，第 5、6 章仍上鎖。
- 在 Firestore「規則 → 規則遊樂場」模擬：以一般會員讀取 `content/ch5` 應被拒絕。
