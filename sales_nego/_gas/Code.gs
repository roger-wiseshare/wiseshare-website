/**
 * AI 雙人議價模擬器：Claude API 轉接服務（Google Apps Script）
 * 網頁 www.wiseshare.com.tw/sales_nego 透過這支程式呼叫 Claude，API 金鑰只存在指令碼屬性，不會出現在網頁上。
 *
 * 指令碼屬性（專案設定 → 指令碼屬性）：
 *   ANTHROPIC_API_KEY  必填，Claude API 金鑰
 *   ACCESS_CODE        建議填，學員要輸入的存取碼；留空則任何人都能使用
 *   DAILY_LIMIT        選填，每天最多呼叫次數（例如 2000），留空則不限制
 */
const MODELS = {
  quick: 'claude-haiku-5-5',
  default: 'claude-sonnet-5-5',
  complex: 'claude-opus-5-5'
};
const MAX_PROMPT_CHARS = 40000;

function doGet() {
  return out_({ ok: true, service: 'sales_nego', time: new Date().toISOString() });
}

function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const props = PropertiesService.getScriptProperties();
    const access = props.getProperty('ACCESS_CODE');
    if (access && String(req.code || '') !== access) return out_({ ok: false, error: 'bad_code' });

    const key = props.getProperty('ANTHROPIC_API_KEY');
    if (!key) return out_({ ok: false, error: '伺服器尚未設定 ANTHROPIC_API_KEY' });

    const prompt = String(req.prompt || '');
    if (!prompt) return out_({ ok: false, error: 'empty_prompt' });
    if (prompt.length > MAX_PROMPT_CHARS) return out_({ ok: false, error: 'prompt_too_long' });

    if (!underDailyLimit_(props)) return out_({ ok: false, error: 'quota' });

    const model = MODELS[req.tier] || MODELS['default'];
    const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      payload: JSON.stringify({
        model: model,
        max_tokens: 2000,
        messages: [{ role: 'user', content: prompt }]
      }),
      muteHttpExceptions: true
    });
    const status = res.getResponseCode();
    const body = JSON.parse(res.getContentText() || '{}');
    if (status !== 200) {
      return out_({ ok: false, status: status, error: (body.error && body.error.message) || ('API 錯誤 ' + status) });
    }
    const text = (body.content || []).filter(function (c) { return c.type === 'text'; })
      .map(function (c) { return c.text; }).join('');
    return out_({ ok: true, text: text, model: model });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

function underDailyLimit_(props) {
  const limit = parseInt(props.getProperty('DAILY_LIMIT') || '0', 10);
  if (!limit) return true;
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const k = 'COUNT_' + Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd');
    const n = parseInt(props.getProperty(k) || '0', 10);
    if (n >= limit) return false;
    props.setProperty(k, String(n + 1));
    return true;
  } finally {
    lock.releaseLock();
  }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
