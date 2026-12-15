/* crm_kam 會員系統（v1.2）：登入註冊、分層閘門、管理後台。
   第二、三層內容不在此頁面內，須登入並通過 Firestore 安全規則後才會下載。 */
(function () {
  'use strict';
  var ADMIN_EMAIL = (window.CRM_ADMIN_EMAIL || '').toLowerCase();
  var cfg = window.CRM_FIREBASE_CONFIG || {};
  var configured = !!(window.CRM_BACKEND || (cfg.apiKey && cfg.projectId && cfg.apiKey.indexOf('YOUR_') !== 0 && cfg.projectId.indexOf('YOUR_') !== 0));
  var B = window.CRM_BACKEND || null;          // 後端轉接器（測試時可由外部注入）
  var S = { phase: 'guest', user: null, profile: null, tier: 0, admin: false, loaded: {}, loading: {}, err: {} };

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') e.className = attrs[k]; else if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }

  var ERR = {
    'auth/invalid-credential': 'Email 或密碼不正確。', 'auth/wrong-password': 'Email 或密碼不正確。', 'auth/user-not-found': 'Email 或密碼不正確。',
    'auth/invalid-email': 'Email 格式不正確。', 'auth/email-already-in-use': '此 Email 已註冊，請直接登入。',
    'auth/weak-password': '密碼強度不足，請至少 8 碼。', 'auth/too-many-requests': '嘗試次數過多，請稍後再試。',
    'auth/popup-closed-by-user': '已取消登入視窗。', 'auth/cancelled-popup-request': '已取消登入視窗。',
    'auth/network-request-failed': '網路連線失敗，請檢查網路後再試。', 'auth/operation-not-allowed': '此登入方式尚未在後台啟用，請聯絡管理員。',
    'auth/unauthorized-domain': '此網域尚未加入授權網域，請聯絡管理員。', 'auth/user-disabled': '此帳號已被停用。',
    'permission-denied': '沒有權限讀取此內容。', 'content/not-found': '內容尚未上架，請聯絡管理員。'
  };
  function msg(e) { return (e && ERR[e.code]) || ('發生錯誤：' + ((e && (e.code || e.message)) || '未知')); }

  /* ---------- 後端載入（只有已登入過或點了登入才下載約 700KB 的 SDK） ---------- */
  var backendPromise = null;
  function ensureBackend() {
    if (B) return Promise.resolve(B);
    if (!configured) return Promise.reject(new Error('not-configured'));
    if (backendPromise) return backendPromise;
    backendPromise = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = 'firebase-backend.js';
      s.onload = function () { try { B = window.CRM_BACKEND_FACTORY(cfg); res(B); } catch (e) { rej(e); } };
      s.onerror = function () { rej({ code: 'auth/network-request-failed' }); };
      document.head.appendChild(s);
    });
    return backendPromise;
  }
  function hasSession() {
    try { for (var i = 0; i < localStorage.length; i++) { if (localStorage.key(i).indexOf('firebase:authUser:') === 0) return true; } } catch (e) {}
    return false;
  }

  /* ---------- 閘門卡片與章節載入 ---------- */
  function sections() { return $$('section[data-tier]'); }
  function need(sec) { return parseInt(sec.getAttribute('data-tier'), 10); }
  function tierName(n) { return n >= 3 ? '管理員／進階會員' : '會員'; }

  function gateBody(sec) {
    var n = need(sec), id = sec.id, box = $('[data-gate-msg]', sec); if (!box) return;
    box.textContent = '';
    var p = function (t) { return el('p', { class: 'text-sm text-slate-600 leading-relaxed', text: t }); };
    var btn = function (label, fn, primary) { return el('button', { type: 'button', onclick: fn, class: 'gate-btn' + (primary ? ' gate-btn-primary' : '') , text: label }); };
    var row = el('div', { class: 'mt-4 flex flex-wrap gap-2' });
    if (!configured && !B) { box.appendChild(p('會員系統尚未啟用（管理員需先完成後端設定）。')); return; }
    if (S.err[id]) { box.appendChild(p(S.err[id])); row.appendChild(btn('重新載入', function () { S.err[id] = ''; loadSection(sec); }, true)); box.appendChild(row); return; }
    if (S.loading[id]) { box.appendChild(p('載入中…')); return; }
    if (S.phase === 'guest') {
      box.appendChild(p('此章節為「' + tierName(n) + '」內容。登入後即可閱讀；尚未註冊請先建立會員帳號。'));
      row.appendChild(btn('登入', function () { openAuth('login'); }, true)); row.appendChild(btn('註冊會員', function () { openAuth('register'); }));
    } else if (S.phase === 'unverified') {
      box.appendChild(p('請先到信箱（' + S.user.email + '）點擊驗證連結完成 Email 驗證，再回到這裡。'));
      row.appendChild(btn('我已驗證，重新檢查', recheck, true)); row.appendChild(btn('重寄驗證信', resend));
    } else if (S.phase === 'pending') {
      box.appendChild(p('您的註冊已送出，正在等待管理員核准。核准後按「重新檢查」即可閱讀。'));
      row.appendChild(btn('重新檢查', recheck, true));
    } else if (S.phase === 'rejected') {
      box.appendChild(p('此帳號目前未開通。如有疑問請聯絡管理員。'));
    } else if (S.tier < n) {
      box.appendChild(p('此章節僅限「' + tierName(n) + '」閱讀。您目前的身分為一般會員。'));
    } else { box.appendChild(p('載入中…')); }
    if (row.childNodes.length) box.appendChild(row);
  }

  function lockNav() {
    $$('.side-link').forEach(function (a) {
      var sec = document.getElementById(a.getAttribute('data-nav'));
      if (!sec || !sec.hasAttribute('data-tier')) return;
      a.setAttribute('data-locked', S.loaded[sec.id] ? '0' : '1');
    });
  }
  function renderGates() { sections().forEach(function (s) { if (!S.loaded[s.id]) gateBody(s); }); lockNav(); }

  function injectJs(id, js) {
    if (!js || S.loaded['js:' + id]) return; S.loaded['js:' + id] = true;
    var s = document.createElement('script'); s.textContent = js; document.head.appendChild(s);
  }
  function loadSection(sec) {
    var id = sec.id; if (S.loaded[id] || S.loading[id]) return;
    S.loading[id] = true; gateBody(sec);
    B.getContent(id).then(function (d) {
      sec.innerHTML = d.html; sec.removeAttribute('data-locked'); sec.setAttribute('data-open', '1');
      S.loaded[id] = true; injectJs(id, d.js); lockNav();
      document.dispatchEvent(new CustomEvent('crm:section-open', { detail: { id: id } }));
      if (location.hash === '#' + id) sec.scrollIntoView();
    }).catch(function (e) { S.err[id] = msg(e); })
      .then(function () { S.loading[id] = false; if (!S.loaded[id]) gateBody(sec); });
  }
  function lockAll() { /* 登出後重新整理頁面，確保已載入的內容從畫面清除 */ location.reload(); }

  /* ---------- 登入狀態 ---------- */
  function setPhase(p) { S.phase = p; renderHeader(); renderGates(); }
  function onUser(u) {
    S.user = u; S.profile = null; S.tier = 0; S.admin = false;
    if (!u) { var had = Object.keys(S.loaded).length; if (had) { lockAll(); return; } setPhase('guest'); return; }
    if (!u.emailVerified) { setPhase('unverified'); return; }
    S.admin = !!ADMIN_EMAIL && u.email.toLowerCase() === ADMIN_EMAIL;
    if (S.admin) { S.tier = 3; setPhase('ok'); openAll(); return; }
    B.getProfile(u.uid).then(function (p) { return p || B.createProfile(u, u.name); }).then(function (p) {
      S.profile = p;
      if (p.status === 'approved') { S.tier = p.tier || 2; setPhase('ok'); openAll(); }
      else if (p.status === 'rejected') setPhase('rejected'); else setPhase('pending');
    }).catch(function (e) { S.err.__profile = msg(e); setPhase('pending'); toast(msg(e)); });
  }
  function openAll() { sections().forEach(function (s) { if (S.tier >= need(s)) loadSection(s); else gateBody(s); }); }
  function recheck() {
    ensureBackend().then(function () { return B.refreshUser(); }).then(function (u) { if (u) onUser(u); }).catch(function (e) { toast(msg(e)); });
  }
  function resend() { B.resendVerify().then(function () { toast('驗證信已重新寄出，請檢查信箱（含垃圾信件匣）。'); }).catch(function (e) { toast(msg(e)); }); }

  /* ---------- 頁首 ---------- */
  var area;
  function renderHeader() {
    if (!area) return; area.textContent = '';
    if (!S.user) {
      area.appendChild(el('button', { type: 'button', id: 'auth-btn', class: 'hdr-btn', onclick: function () { openAuth('login'); }, title: '會員登入或註冊' }, [
        el('span', { 'aria-hidden': 'true', text: '👤' }), el('span', { class: 'hidden sm:inline', text: '登入／註冊' })]));
      return;
    }
    var label = S.admin ? '管理員' : (S.phase === 'ok' ? (S.tier >= 3 ? '進階會員' : '會員') : (S.phase === 'pending' ? '待核准' : (S.phase === 'unverified' ? '待驗證' : '未開通')));
    area.appendChild(el('span', { class: 'hidden md:inline text-xs text-slate-300 max-w-[9rem] truncate', title: S.user.email, text: S.user.name || S.user.email }));
    area.appendChild(el('span', { class: 'px-2 py-1 rounded-md text-[11px] font-bold bg-white/10 text-amber-300 border border-white/15', text: label }));
    if (S.admin) area.appendChild(el('button', { type: 'button', id: 'admin-btn', class: 'hdr-btn', onclick: openAdmin, text: '管理' }));
    area.appendChild(el('button', { type: 'button', id: 'logout-btn', class: 'hdr-btn', onclick: function () { B.signOut().then(function () { location.reload(); }); }, text: '登出' }));
  }

  /* ---------- 小工具：Toast 與 Modal ---------- */
  function toast(t) {
    var n = el('div', { class: 'crm-toast', role: 'status', text: t }); document.body.appendChild(n);
    setTimeout(function () { n.remove(); }, 5000);
  }
  function modal(title, bodyNode, wide) {
    closeModal();
    var back = el('div', { class: 'crm-back', id: 'crm-modal', onclick: function (e) { if (e.target === back) closeModal(); } });
    var box = el('div', { class: 'crm-box' + (wide ? ' crm-wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, [
      el('div', { class: 'flex items-center justify-between mb-3' }, [el('div', { class: 'text-base font-extrabold text-white', text: title }),
        el('button', { type: 'button', class: 'crm-x', 'aria-label': '關閉', onclick: closeModal, text: '×' })]), bodyNode]);
    back.appendChild(box); document.body.appendChild(back);
    var f = $('input,button.gate-btn', box); if (f) f.focus(); return box;
  }
  function closeModal() { var m = $('#crm-modal'); if (m) m.remove(); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  /* ---------- 登入／註冊視窗 ---------- */
  function openAuth(mode) {
    if (!configured && !B) { toast('會員系統尚未啟用，請聯絡管理員。'); return; }
    var form = el('form', { novalidate: 'novalidate', class: 'space-y-2.5' });
    var tabs = el('div', { class: 'grid grid-cols-2 gap-2 mb-3', role: 'tablist' });
    var errBox = el('div', { class: 'crm-err hidden', role: 'alert' });
    var name = el('input', { type: 'text', autocomplete: 'name', placeholder: '姓名', class: 'crm-in', 'aria-label': '姓名', maxlength: '60' });
    var email = el('input', { type: 'email', autocomplete: 'email', placeholder: 'Email', class: 'crm-in', 'aria-label': 'Email' });
    var pw = el('input', { type: 'password', autocomplete: mode === 'register' ? 'new-password' : 'current-password', placeholder: '密碼（至少 8 碼）', class: 'crm-in', 'aria-label': '密碼' });
    var pw2 = el('input', { type: 'password', autocomplete: 'new-password', placeholder: '再次輸入密碼', class: 'crm-in', 'aria-label': '確認密碼' });
    var agree = el('input', { type: 'checkbox', id: 'crm-agree' });
    var agreeRow = el('label', { class: 'flex items-start gap-2 text-xs text-slate-300 leading-relaxed' }, [agree, el('span', { text: '我同意本站僅蒐集 Email 與姓名，用於會員驗證與內容授權，不作其他用途。' })]);
    var submit = el('button', { type: 'submit', class: 'gate-btn gate-btn-primary w-full', text: mode === 'register' ? '送出註冊' : '登入' });
    var forgot = el('button', { type: 'button', class: 'text-xs text-slate-300 underline', text: '忘記密碼？', onclick: function () {
      if (!email.value) { showErr('請先輸入 Email。'); return; }
      ensureBackend().then(function () { return B.sendReset(email.value.trim()); }).then(function () { toast('已寄出重設密碼信，請檢查信箱。'); }).catch(function (e) { showErr(msg(e)); });
    } });
    var google = el('button', { type: 'button', class: 'gate-btn w-full', text: '使用 Google 帳號' + (mode === 'register' ? '註冊' : '登入'), onclick: function () {
      if (mode === 'register' && !agree.checked) { showErr('請先勾選同意蒐集說明。'); return; }
      ensureBackend().then(function () { return B.signInGoogle(); }).then(closeModal).catch(function (e) { showErr(msg(e)); });
    } });
    function showErr(t) { errBox.textContent = t; errBox.classList.remove('hidden'); }
    ['login', 'register'].forEach(function (m) {
      tabs.appendChild(el('button', { type: 'button', role: 'tab', 'aria-selected': String(m === mode), class: 'set-opt', 'aria-pressed': String(m === mode),
        text: m === 'login' ? '登入' : '註冊會員', onclick: function () { openAuth(m); } }));
    });
    if (mode === 'register') form.appendChild(name);
    form.appendChild(email); form.appendChild(pw);
    if (mode === 'register') { form.appendChild(pw2); form.appendChild(agreeRow); }
    form.appendChild(errBox); form.appendChild(submit);
    var foot = el('div', { class: 'mt-3 space-y-2' }, [el('div', { class: 'text-center text-xs text-slate-400', text: '或' }), google, mode === 'login' ? el('div', { class: 'text-right' }, [forgot]) : null,
      mode === 'register' ? el('p', { class: 'text-xs text-slate-400 leading-relaxed', text: '註冊後需先完成 Email 驗證，並經管理員核准才能閱讀會員內容。' }) : null]);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); errBox.classList.add('hidden');
      var em = email.value.trim(), pass = pw.value;
      if (!em || !pass) { showErr('請輸入 Email 與密碼。'); return; }
      if (mode === 'register') {
        if (!name.value.trim()) { showErr('請輸入姓名。'); return; }
        if (pass.length < 8) { showErr('密碼請至少 8 碼。'); return; }
        if (pass !== pw2.value) { showErr('兩次密碼不一致。'); return; }
        if (!agree.checked) { showErr('請先勾選同意蒐集說明。'); return; }
      }
      submit.disabled = true;
      ensureBackend().then(function () { return mode === 'register' ? B.signUpEmail(em, pass, name.value.trim()) : B.signInEmail(em, pass); })
        .then(function () { closeModal(); if (mode === 'register') toast('註冊成功！驗證信已寄出，請先完成 Email 驗證。'); })
        .catch(function (e) { showErr(msg(e)); submit.disabled = false; });
    });
    var wrap = el('div', {}, [tabs, form, foot]);
    modal(mode === 'register' ? '註冊會員' : '會員登入', wrap);
  }

  /* ---------- 管理後台 ---------- */
  var STATUS = { pending: '待核准', approved: '已核准', rejected: '已停用' };
  function openAdmin() {
    var body = el('div', {}); var tabs = el('div', { class: 'grid grid-cols-2 gap-2 mb-3' });
    var pane = el('div', {});
    var tUsers = el('button', { type: 'button', class: 'set-opt', 'aria-pressed': 'true', text: '會員管理' });
    var tContent = el('button', { type: 'button', class: 'set-opt', 'aria-pressed': 'false', text: '內容同步' });
    tabs.appendChild(tUsers); tabs.appendChild(tContent); body.appendChild(tabs); body.appendChild(pane);
    function sel(a) { tUsers.setAttribute('aria-pressed', String(a === 'u')); tContent.setAttribute('aria-pressed', String(a === 'c')); }
    tUsers.addEventListener('click', function () { sel('u'); usersPane(pane); });
    tContent.addEventListener('click', function () { sel('c'); contentPane(pane); });
    modal('管理後台', body, true); usersPane(pane);
  }
  function usersPane(pane) {
    pane.textContent = ''; var filter = 'all';
    var bar = el('div', { class: 'flex flex-wrap items-center gap-2 mb-2' });
    var fs = el('select', { class: 'crm-in', style: 'width:auto', 'aria-label': '狀態篩選' }, [['all', '全部'], ['pending', '待核准'], ['approved', '已核准'], ['rejected', '已停用']].map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
    var info = el('span', { class: 'text-xs text-slate-300' });
    var tbl = el('div', { class: 'overflow-auto', style: 'max-height:55vh' });
    bar.appendChild(fs); bar.appendChild(el('button', { type: 'button', class: 'gate-btn', text: '重新整理', onclick: load })); bar.appendChild(info);
    pane.appendChild(bar); pane.appendChild(tbl);
    fs.addEventListener('change', function () { filter = fs.value; draw(); });
    var rows = [];
    function load() { info.textContent = '載入中…'; B.listUsers().then(function (r) { rows = r; draw(); }).catch(function (e) { info.textContent = msg(e); }); }
    function act(u, patch, label) {
      B.updateUser(u.uid, patch).then(function () { u.status = patch.status || u.status; if (patch.tier !== undefined) u.tier = patch.tier; draw(); toast(label); }).catch(function (e) { toast(msg(e)); });
    }
    function draw() {
      var list = rows.filter(function (u) { return filter === 'all' || u.status === filter; });
      info.textContent = '共 ' + list.length + ' 位（待核准 ' + rows.filter(function (u) { return u.status === 'pending'; }).length + '）';
      tbl.textContent = '';
      var t = el('table', { class: 'crm-tbl' }); var th = el('tr', {}, ['Email', '姓名', '狀態', '等級', '註冊時間', '操作'].map(function (x) { return el('th', { text: x }); }));
      t.appendChild(el('thead', {}, [th])); var tb = el('tbody');
      list.forEach(function (u) {
        var ops = el('td', { class: 'whitespace-nowrap' });
        var b = function (label, patch, lab) { ops.appendChild(el('button', { type: 'button', class: 'gate-btn', style: 'padding:.2rem .5rem;margin:.1rem', text: label, onclick: function () { act(u, patch, lab); } })); };
        if (u.status !== 'approved') b('核准', { status: 'approved', tier: 2 }, '已核准 ' + u.email);
        if (u.status === 'approved' && u.tier < 3) b('升進階', { tier: 3 }, '已升為進階會員');
        if (u.status === 'approved' && u.tier >= 3) b('降一般', { tier: 2 }, '已降為一般會員');
        if (u.status !== 'rejected') b('停用', { status: 'rejected', tier: 0 }, '已停用 ' + u.email);
        tb.appendChild(el('tr', {}, [el('td', { text: u.email }), el('td', { text: u.name || '' }), el('td', { text: STATUS[u.status] || u.status }),
          el('td', { text: u.status === 'approved' ? (u.tier >= 3 ? '進階' : '會員') : '—' }), el('td', { text: u.createdAt ? new Date(u.createdAt).toLocaleString('zh-TW') : '' }), ops]));
      });
      t.appendChild(tb); tbl.appendChild(t);
    }
    load();
  }
  function contentPane(pane) {
    pane.textContent = '';
    var file = el('input', { type: 'file', accept: '.json,application/json', class: 'text-xs text-slate-200', 'aria-label': '選擇內容包' });
    var log = el('pre', { class: 'text-xs text-slate-200 mt-2 whitespace-pre-wrap' });
    var meta = el('div', { class: 'mt-3 text-xs text-slate-200' });
    pane.appendChild(el('p', { class: 'text-xs text-slate-300 leading-relaxed mb-2', text: '選擇「內容包 JSON」後按匯入，會把各章節寫入雲端；之後只有通過權限的會員才讀得到。改版時重新匯入即可覆蓋。' }));
    pane.appendChild(file);
    pane.appendChild(el('button', { type: 'button', class: 'gate-btn gate-btn-primary', style: 'margin-left:.5rem', text: '匯入', onclick: function () {
      var f = file.files && file.files[0]; if (!f) { log.textContent = '請先選擇檔案。'; return; }
      f.text().then(function (txt) {
        var pack = JSON.parse(txt); var ids = Object.keys(pack.docs || {});
        if (!ids.length) throw new Error('內容包沒有章節資料');
        log.textContent = ''; var chain = Promise.resolve();
        ids.forEach(function (id) {
          var d = pack.docs[id]; var size = (d.html || '').length + (d.js || '').length;
          if (size > 900000) { log.textContent += id + '：超過 Firestore 單一文件上限，已略過\n'; return; }
          chain = chain.then(function () { return B.putContent(id, { minTier: d.minTier, title: d.title || '', ver: pack.version || '', order: d.order || 0, html: d.html || '', js: d.js || '' }); })
            .then(function () { log.textContent += '✔ ' + id + '（第 ' + d.minTier + ' 層，' + Math.round(size / 1024) + ' KB）\n'; });
        });
        return chain.then(function () { log.textContent += '完成：版本 ' + (pack.version || '?'); showMeta(); });
      }).catch(function (e) { log.textContent += '失敗：' + msg(e) + '\n'; });
    } }));
    pane.appendChild(log); pane.appendChild(meta);
    function showMeta() {
      B.listContentMeta().then(function (m) {
        meta.textContent = '雲端目前內容：' + (m.length ? '' : '（尚無）');
        m.sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (x) { meta.appendChild(el('div', { text: x.id + '　第 ' + x.minTier + ' 層　v' + x.ver + '　' + Math.round(x.size / 1024) + ' KB' })); });
      }).catch(function (e) { meta.textContent = msg(e); });
    }
    showMeta();
  }

  /* ---------- 啟動 ---------- */
  function start() {
    var wrap = $('#settings-wrap'); area = el('div', { id: 'auth-area', class: 'no-print flex items-center gap-2' });
    if (wrap && wrap.parentNode) wrap.parentNode.insertBefore(area, wrap);
    renderHeader(); renderGates();
    $$('[data-open-auth]').forEach(function (b) { b.addEventListener('click', function () { openAuth(b.getAttribute('data-open-auth')); }); });
    if (B || (configured && hasSession())) {
      ensureBackend().then(function () { B.init(onUser); }).catch(function (e) { if (e && e.message !== 'not-configured') toast(msg(e)); });
    } else if (configured) {
      var lazy = function () { ensureBackend().then(function () { if (!S.__inited) { S.__inited = true; B.init(onUser); } }); };
      document.addEventListener('crm:need-backend', lazy);
    }
  }
  // 點擊登入時才載入後端並訂閱登入狀態
  var _open = openAuth;
  openAuth = function (m) { _open(m); document.dispatchEvent(new Event('crm:need-backend')); };
  window.CRM_MEMBER = { state: S, openAuth: function (m) { openAuth(m); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
