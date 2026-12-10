# AI 雙人議價模擬器：AI 連線設定

網頁 `sales_nego/index.html` 放在 GitHub Pages 上，不能直接放 Claude API 金鑰，所以由一支 Google Apps Script（GAS）代為呼叫 Claude。這個 `_gas` 資料夾不會出現在網站上。

## 設定步驟（約 10 分鐘）

1. 到 <https://console.anthropic.com> 建立 API 金鑰，並確認帳戶已儲值。
2. 到 <https://script.google.com> 新增專案，把 `Code.gs` 的內容整份貼上並儲存。
3. 左側「專案設定」→「指令碼屬性」，新增：
   - `ANTHROPIC_API_KEY`：剛才的 API 金鑰
   - `ACCESS_CODE`：給學員的存取碼（建議設定，避免網址外流被盜用）
   - `DAILY_LIMIT`：每日呼叫上限，例如 `2000`（選填）
4. 右上「部署」→「新增部署作業」→ 類型選「網頁應用程式」：
   - 執行身分：我
   - 存取權：所有人
5. 授權後複製「網頁應用程式網址」（以 `https://script.google.com/macros/s/` 開頭、`/exec` 結尾）。
6. 打開 `sales_nego/index.html`，搜尋 `const AI_ENDPOINT = '';`，把網址填進引號中，推送到 GitHub。

## 使用方式

學員打開 <https://www.wiseshare.com.tw/sales_nego/>，在頁面上方輸入存取碼並按「儲存」，之後就能產生場景、開始議價。存取碼會記在學員自己的瀏覽器。

## 模型對照

頁面上的「AI 思考深度」對應：快速 → `claude-haiku-5-5`、標準 → `claude-sonnet-5-5`、深入 → `claude-opus-5-5`。可在 `Code.gs` 的 `MODELS` 修改。

## 注意

- 修改 `Code.gs` 後，要到「部署」→「管理部署作業」→ 編輯 → 版本選「新版本」，網址才會套用新程式。
- 一場議價約呼叫 AI 10～25 次（每位發言一次、場景產生一次、裁判一次）。
