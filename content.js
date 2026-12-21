(() => {
  if (window.__gbqa) return;
  window.__gbqa = true;

  const GB = globalThis.GB;
  const STALE_MS = 15000;

  const SEL = {
    input: [
      '#prompt-textarea',
      'rich-textarea .ql-editor',
      'div.ql-editor[contenteditable=true]',
      'div.ProseMirror[contenteditable=true]',
      'textarea#ask-input',
      'textarea#chat-input',
      'textarea#userInput',
      'div[contenteditable=true][role=textbox]',
      'textarea',
      'div[contenteditable=true]'
    ],
    send: [
      'button[data-testid="send-button"]',
      'button.send-button',
      'button[aria-label="Send message"]',
      'button[aria-label*="Send" i]',
      'button[aria-label*="Submit" i]',
      'button[type=submit]'
    ],
    stop: [
      'button[data-testid="stop-button"]',
      'button[aria-label*="Stop" i]',
      'button.stop'
    ],
    resp: [
      '[data-message-author-role="assistant"]',
      'model-response message-content',
      'message-content',
      'div.font-claude-response',
      '[data-testid="assistant-message"]',
      '[data-content="ai-message"]',
      '.ds-markdown',
      '[data-message-part-type="answer"]',
      'div[id^="markdown-content"]',
      '.message-bubble',
      'model-response'
    ]
  };

  const ERR_RE = /(something went wrong|a network error|an error occurred|too many requests|rate limit|try again later|unable to generate|error generating)/i;

  const sleepRaw = ms => new Promise(r => setTimeout(r, ms));
  const vis = el => {
    const r = el.getBoundingClientRect();
    return (r.width > 0 && r.height > 0) || el.getClientRects().length > 0;
  };
  const first = list => {
    for (const s of list) for (const e of document.querySelectorAll(s)) if (vis(e)) return e;
    return null;
  };
  const all = list => {
    for (const s of list) {
      const e = Array.from(document.querySelectorAll(s)).filter(vis);
      if (e.length) return e;
    }
    return [];
  };
  const textOf = el => String(el.value !== undefined ? el.value : (el.innerText || el.textContent || '')).trim();
  const flat = s => String(s).replace(/\s+/g, ' ').trim();

  let stopped = false;
  let busy = false;
  let st = null;
  let hbFn = null;

  const save = async s => {
    s.hb = Date.now();
    try { await chrome.storage.local.set({ gbqa: s }); } catch (e) { stopped = true; }
  };

  const sleep = async ms => {
    const t = Date.now();
    while (Date.now() - t < ms) {
      if (stopped) throw new Error('stopped');
      await sleepRaw(Math.max(1, Math.min(200, ms - (Date.now() - t))));
    }
  };

  const haltAI = () => {
    const b = first(SEL.stop);
    if (b) { try { b.click(); } catch (e) {} }
  };

  const fill = async text => {
    for (let k = 0; k < 3; k++) {
      const box = first(SEL.input);
      if (!box) { await sleep(600); continue; }
      box.focus();
      if (box.tagName === 'TEXTAREA' || box.tagName === 'INPUT') {
        const proto = box.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(box, text);
        box.dispatchEvent(new Event('input', { bubbles: true }));
        box.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        document.execCommand('selectAll', false, null);
        document.execCommand('delete', false, null);
        if (!document.execCommand('insertText', false, text)) {
          box.textContent = text;
          box.dispatchEvent(new InputEvent('input', { bubbles: true }));
        }
      }
      await sleep(400);
      if (flat(textOf(box)).includes(flat(text).slice(0, 20))) return;
    }
    throw new Error('Could not fill the chat input');
  };

  const sentOk = async prev => {
    for (let i = 0; i < 14; i++) {
      await sleep(250);
      if (first(SEL.stop) || all(SEL.resp).length > prev) return true;
      const box = first(SEL.input);
      if (box && !textOf(box)) return true;
    }
    return false;
  };

  const submit = async prev => {
    for (let i = 0; i < 24; i++) {
      const b = first(SEL.send);
      if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true') {
        b.click();
        if (await sentOk(prev)) return;
        break;
      }
      await sleep(250);
    }
    const box = first(SEL.input);
    if (!box) throw new Error('Send button not found');
    box.focus();
    const o = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    box.dispatchEvent(new KeyboardEvent('keydown', o));
    box.dispatchEvent(new KeyboardEvent('keypress', o));
    box.dispatchEvent(new KeyboardEvent('keyup', o));
    if (!(await sentOk(prev))) throw new Error('Message was not sent');
  };

  const lastText = () => {
    const r = all(SEL.resp);
    return r.length ? r[r.length - 1].innerText.trim() : '';
  };

  const waitAnswer = async (prev, prevTxt, cfg) => {
    const t0 = Date.now();
    let last = '';
    let stable = 0;
    let hb = 0;
    while (Date.now() - t0 < cfg.timeout * 1000) {
      await sleep(500);
      if (Date.now() - hb > 4000) { hb = Date.now(); if (hbFn) await hbFn(); else if (st) await save(st); }
      const r = all(SEL.resp);
      const txt = r.length ? r[r.length - 1].innerText.trim() : '';
      if (!(r.length > prev || (txt && txt !== prevTxt))) continue;
      const generating = !!first(SEL.stop);
      if (!generating && txt && txt === last) stable++; else stable = 0;
      last = txt;
      if (stable >= cfg.settle) return txt;
    }
    throw new Error('Timeout: no reply received');
  };

  const ask = async (q, cfg) => {
    const prev = all(SEL.resp).length;
    const prevTxt = lastText();
    await fill(GB.buildPrompt(q, cfg));
    await submit(prev);
    const raw = await waitAnswer(prev, prevTxt, cfg);
    if (raw.length < 240 && ERR_RE.test(raw)) throw new Error('AI error reply: ' + raw.slice(0, 60));
    const ans = GB.cleanAnswer(raw, cfg);
    if (!ans) throw new Error('Empty answer');
    return ans;
  };

  const run = async idx => {
    const cfg = st.cfg;
    st.status = 'running';
    st.error = '';
    st.total = idx.length;
    st.index = 0;
    await save(st);
    const beat = setInterval(() => save(st), 4000);
    try {
      for (let n = 0; n < idx.length; n++) {
        if (stopped) break;
        const i = idx[n];
        const q = st.questions[i];
        let ans = null;
        let err = '';
        let tries = 0;
        for (tries = 1; tries <= cfg.retries + 1; tries++) {
          try {
            ans = await ask(q, cfg);
            break;
          } catch (e) {
            haltAI();
            if (stopped || e.message === 'stopped') throw e;
            err = e.message;
            if (tries <= cfg.retries) await sleep(3000 * tries);
          }
        }
        if (ans === null && cfg.onFail === 'stop') throw new Error('Q' + (i + 1) + ': ' + err);
        st.results[i] = ans === null ? { q, a: '', ok: false, err, tries: tries - 1 } : { q, a: ans, ok: true, tries };
        st.index = n + 1;
        await save(st);
        if (n < idx.length - 1) await sleep(Math.round((cfg.delayMin + Math.random() * (cfg.delayMax - cfg.delayMin)) * 1000));
      }
      st.status = stopped ? 'stopped' : 'done';
    } catch (e) {
      st.status = stopped || e.message === 'stopped' ? 'stopped' : 'error';
      st.error = st.status === 'error' ? e.message : '';
    }
    clearInterval(beat);
    st.results = Array.from(st.results, x => x || null).filter(Boolean);
    await save(st);
    if (st.status === 'done' && cfg.autoExport !== 'none') GB.exportAs(cfg.autoExport, st.results, cfg.csvSafe);
  };

  const launch = idx => {
    busy = true;
    stopped = false;
    const go = () => run(idx).finally(() => { busy = false; });
    return navigator.locks ? navigator.locks.request('gbqa-run', go) : go();
  };

  const other = async () => {
    const d = await chrome.storage.local.get('gbqa');
    const s = d.gbqa;
    return !!(s && s.status === 'running' && Date.now() - (s.hb || 0) < STALE_MS);
  };

  const range = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);

  const handle = async m => {
    if (m.cmd && m.cmd.indexOf('auto_') === 0) return autoHandle(m);
    if (m.cmd === 'stop') { stopped = true; return { ok: true }; }
    if (m.cmd === 'ping') return { ok: true, busy, host: location.hostname };
    if (busy) return { ok: false, reason: 'A run is already active in this tab' };
    if (await other()) return { ok: false, reason: 'A run is active in another tab' };
    const cfg = GB.normCfg(m.cfg);
    if (m.cmd === 'start') {
      const questions = (m.questions || []).filter(Boolean);
      if (!questions.length) return { ok: false, reason: 'No questions provided' };
      st = { status: 'running', total: questions.length, index: 0, results: [], error: '', questions, cfg, host: location.hostname, hb: Date.now() };
      launch(range(0, questions.length));
      return { ok: true };
    }
    const d = await chrome.storage.local.get('gbqa');
    const old = d.gbqa;
    if (!old || !old.questions) return { ok: false, reason: 'Nothing to resume (no previous run)' };
    st = Object.assign({}, old, { cfg, results: (old.results || []).slice(), host: location.hostname });
    if (m.cmd === 'resume') {
      if (st.results.length >= st.questions.length) return { ok: false, reason: 'Sab questions complete hain' };
      launch(range(st.results.length, st.questions.length));
      return { ok: true };
    }
    if (m.cmd === 'retryFailed') {
      const idx = st.results.map((r, i) => (r && !r.ok ? i : -1)).filter(i => i >= 0);
      if (!idx.length) return { ok: false, reason: 'No failed questions' };
      launch(idx);
      return { ok: true };
    }
    return { ok: false, reason: 'Unknown cmd' };
  };


  /* ================= Auto Messenger =================
     Sends custom messages into the open AI chat (logged-in web UI, no API key),
     waits for each reply, then counts down N seconds before the next message. */
  const AUTO_KEY = 'gbauto';
  const LIMIT_RE = /(usage limit|message limit|too many requests|rate limit|reached (your|the|our) (message|usage|daily|free)|try again (later|in|after)|come back (later|at|after)|out of (free )?messages|limit (will )?reset)/i;
  let AU = null;
  let aPaused = false;
  let aNow = false;
  let overlay = null;
  let ovTimer = null;

  const fmtTime = ms => {
    const t = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
    const p = n => String(n).padStart(2, '0');
    return h ? h + ':' + p(m) + ':' + p(x) : p(m) + ':' + p(x);
  };
  const num = (v, d, lo, hi) => { const n = Number(v); return Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : d)); };
  const normAuto = c => {
    c = c || {};
    const o = {};
    o.messages = (Array.isArray(c.messages) ? c.messages : []).map(x => String(x).trim()).filter(Boolean);
    o.order = c.order === 'random' ? 'random' : 'seq';
    o.delayMin = num(c.delayMin, 30, 0, 86400);
    o.delayMax = Math.max(o.delayMin, num(c.delayMax, o.delayMin, 0, 86400));
    o.startDelay = num(c.startDelay, 0, 0, 86400);
    o.maxSends = Math.round(num(c.maxSends, 0, 0, 1000000));
    o.waitAnswer = c.waitAnswer !== false;
    o.timeout = num(c.timeout, 180, 10, 3600);
    o.settle = Math.round(num(c.settle, 4, 1, 20));
    o.onLimit = c.onLimit === 'wait' ? 'wait' : 'pause';
    o.limitWaitMin = num(c.limitWaitMin, 30, 1, 1440);
    o.loginWaitSec = num(c.loginWaitSec, 600, 10, 86400);
    o.maxErrors = Math.round(num(c.maxErrors, 5, 1, 100));
    o.showOverlay = c.showOverlay !== false;
    o.autoResume = c.autoResume !== false;
    return o;
  };
  const tpl = (t, n, prev) => {
    const d = new Date();
    const p = x => String(x).padStart(2, '0');
    return String(t)
      .replace(/\{n\}/g, String(n))
      .replace(/\{date\}/g, d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()))
      .replace(/\{time\}/g, p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()))
      .replace(/\{rand\}/g, () => String(1000 + Math.floor(Math.random() * 9000)))
      .replace(/\{prev\}/g, String(prev || '').slice(0, 300));
  };
  const pickMsg = (cfg, i) => {
    const L = cfg.messages;
    let k;
    if (cfg.order === 'random') {
      k = Math.floor(Math.random() * L.length);
      if (L.length > 1 && k === AU.lastIdx) k = (k + 1) % L.length;
    } else k = i % L.length;
    AU.lastIdx = k;
    return L[k];
  };
  const asave = async () => {
    if (!AU) return;
    AU.hb = Date.now();
    if (AU.log.length > 300) AU.log = AU.log.slice(-300);
    try { await chrome.storage.local.set({ [AUTO_KEY]: AU }); } catch (e) { stopped = true; }
    renderOv();
  };
  const pushLog = e => { AU.log.push(Object.assign({ t: Date.now(), n: AU.sent }, e, { a: String(e.a || '').slice(0, 1500) })); };

  const waitInput = async cfg => {
    const t0 = Date.now();
    while (!first(SEL.input)) {
      if (stopped) throw new Error('stopped');
      if (Date.now() - t0 > cfg.loginWaitSec * 1000) throw new Error('Chat input not found - log in or open a chat page');
      if (Date.now() - t0 > 4000 && AU.status !== 'login') { AU.status = 'login'; AU.error = 'Login required - please sign in to this site (waiting)'; await asave(); }
      await sleepRaw(1000);
    }
    if (AU.status === 'login') { AU.status = 'sending'; AU.error = ''; }
  };

  const waitNext = async (ms, status) => {
    AU.status = status || 'waiting';
    AU.waitTotal = ms;
    AU.nextAt = Date.now() + ms;
    await asave();
    for (;;) {
      if (stopped) throw new Error('stopped');
      if (aNow) { aNow = false; aPaused = false; AU.nextAt = 0; return 'now'; }
      if (aPaused) {
        const keep = AU.status;
        const left = Math.max(0, AU.nextAt - Date.now());
        AU.status = 'paused'; AU.pausedLeft = left; AU.nextAt = 0;
        await asave();
        while (aPaused && !stopped && !aNow) await sleepRaw(150);
        if (stopped) throw new Error('stopped');
        if (aNow) { aNow = false; aPaused = false; AU.status = 'waiting'; return 'now'; }
        AU.status = keep; AU.pausedLeft = 0; AU.nextAt = Date.now() + left;
        await asave();
      }
      if (Date.now() >= AU.nextAt) { AU.nextAt = 0; return 'time'; }
      await sleepRaw(Math.max(1, Math.min(150, AU.nextAt - Date.now())));
    }
  };

  const autoRun = async () => {
    const cfg = AU.cfg;
    hbFn = () => asave();
    const hbT = setInterval(() => { asave(); }, 4000);
    let errStreak = 0;
    try {
      if (cfg.startDelay > 0 && AU.sent === 0) await waitNext(cfg.startDelay * 1000, 'waiting');
      for (;;) {
        if (stopped) break;
        if (cfg.maxSends && AU.sent >= cfg.maxSends) break;
        while (aPaused && !stopped) { AU.status = 'paused'; AU.nextAt = 0; await sleepRaw(150); }
        if (stopped) break;
        await waitInput(cfg);
        const msg = tpl(pickMsg(cfg, AU.sent), AU.sent + 1, AU.lastA);
        AU.status = 'sending'; AU.lastQ = msg; AU.error = '';
        await asave();
        let ans = '';
        try {
          const prev = all(SEL.resp).length;
          const prevTxt = lastText();
          await fill(msg);
          await submit(prev);
          AU.status = 'answering';
          await asave();
          if (cfg.waitAnswer) ans = await waitAnswer(prev, prevTxt, { timeout: cfg.timeout, settle: cfg.settle });
          errStreak = 0;
        } catch (e) {
          if (stopped || e.message === 'stopped') throw e;
          haltAI();
          errStreak++;
          AU.errors = (AU.errors || 0) + 1;
          AU.error = e.message;
          pushLog({ q: msg, a: '', ok: false, err: e.message });
          if (errStreak >= cfg.maxErrors) throw new Error('Repeated errors: ' + e.message);
          await waitNext(Math.min(30000, 3000 * errStreak), 'waiting');
          continue;
        }
        if (ans && ans.length < 500 && LIMIT_RE.test(ans)) {
          pushLog({ q: msg, a: ans, ok: false, err: 'limit' });
          AU.error = 'Usage / rate limit detected';
          if (cfg.onLimit === 'wait') { await waitNext(cfg.limitWaitMin * 60000, 'limit'); continue; }
          AU.status = 'limit'; AU.nextAt = 0; aPaused = true;
          await asave();
          while (aPaused && !stopped) await sleepRaw(200);
          if (stopped) throw new Error('stopped');
          continue;
        }
        AU.sent++;
        AU.lastA = ans;
        pushLog({ q: msg, a: ans, ok: true });
        await asave();
        if (cfg.maxSends && AU.sent >= cfg.maxSends) break;
        await waitNext(Math.round((cfg.delayMin + Math.random() * (cfg.delayMax - cfg.delayMin)) * 1000), 'waiting');
      }
      AU.status = stopped ? 'stopped' : 'done';
    } catch (e) {
      AU.status = (stopped || e.message === 'stopped') ? 'stopped' : 'error';
      if (AU.status === 'error') AU.error = e.message;
    }
    clearInterval(hbT);
    hbFn = null;
    AU.active = false;
    AU.nextAt = 0;
    busy = false;
    aPaused = false;
    await asave();
    renderOv();
    setTimeout(() => { if (AU && !AU.active) removeOv(); }, 12000);
  };

  const launchAuto = () => {
    busy = true;
    stopped = false;
    ensureOv();
    const go = () => autoRun();
    return navigator.locks ? navigator.locks.request('gbauto-run', go) : go();
  };

  /* ----- on-page overlay (shadow DOM) ----- */
  const OV_CSS = ':host{all:initial}.box{font:13px/1.35 system-ui,Segoe UI,Roboto,sans-serif;color:#e8ecf6;background:rgba(10,14,26,.94);border:1px solid rgba(139,92,246,.6);border-radius:14px;padding:10px 12px;width:230px;box-shadow:0 12px 40px rgba(0,0,0,.5),0 0 24px rgba(139,92,246,.35);backdrop-filter:blur(8px)}.top{display:flex;align-items:center;gap:8px;font-size:11px;color:#93a0bd;letter-spacing:.04em;cursor:move;user-select:none;touch-action:none}.dot{width:8px;height:8px;border-radius:50%;background:#4ade80;box-shadow:0 0 10px #4ade80}.lbl{flex:1}.x{all:unset;cursor:pointer;padding:0 4px;color:#93a0bd}.big{font:700 30px/1.15 ui-monospace,Menlo,Consolas,monospace;text-align:center;margin:6px 0 2px;background:linear-gradient(120deg,#00d4ff,#8b5cf6 55%,#ff4d8d);-webkit-background-clip:text;background-clip:text;color:transparent}.sub{text-align:center;font-size:11px;color:#93a0bd;min-height:15px}.bar{height:4px;border-radius:4px;background:rgba(255,255,255,.08);margin:8px 0;overflow:hidden}.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#00d4ff,#ff4d8d)}.btns{display:flex;gap:6px}.btns button{all:unset;flex:1;text-align:center;cursor:pointer;padding:5px 0;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);font-size:11px}.btns button:hover{background:rgba(255,255,255,.14)}.btns button[data-a=stop]{color:#f28b82}.warn .dot{background:#fdd663;box-shadow:0 0 10px #fdd663}.err .dot{background:#f28b82;box-shadow:0 0 10px #f28b82}';
  function ensureOv() {
    if (!AU || !AU.cfg.showOverlay) return;
    if (overlay && overlay.host.isConnected) return;
    const host = document.createElement('div');
    host.id = 'wa-auto-overlay';
    host.style.cssText = 'all:initial;position:fixed;right:16px;top:72px;z-index:2147483647;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>' + OV_CSS + '</style><div class="box"><div class="top"><span class="dot"></span><span class="lbl">Auto Messenger</span><button class="x" title="Hide">x</button></div><div class="big">--:--</div><div class="sub"></div><div class="bar"><i></i></div><div class="btns"><button data-a="pause">Pause</button><button data-a="now">Send now</button><button data-a="stop">Stop</button></div></div>';
    (document.body || document.documentElement).appendChild(host);
    overlay = { host, root, box: root.querySelector('.box'), big: root.querySelector('.big'), sub: root.querySelector('.sub'), bar: root.querySelector('.bar i'), pause: root.querySelector('[data-a=pause]') };
    const topBar = root.querySelector('.top');
    try { const pos = JSON.parse(localStorage.getItem('wa-ov-pos') || 'null'); if (pos && pos.l && pos.t) { host.style.left = pos.l; host.style.top = pos.t; host.style.right = 'auto'; } } catch (e) {}
    topBar.addEventListener('pointerdown', ev => {
      if (ev.target.closest && ev.target.closest('.x')) return;
      const r = host.getBoundingClientRect();
      const dx = ev.clientX - r.left, dy = ev.clientY - r.top;
      try { topBar.setPointerCapture(ev.pointerId); } catch (e) {}
      const mv = e => {
        host.style.left = Math.max(0, Math.min(innerWidth - 60, e.clientX - dx)) + 'px';
        host.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - dy)) + 'px';
        host.style.right = 'auto';
      };
      const up = () => {
        topBar.removeEventListener('pointermove', mv);
        topBar.removeEventListener('pointerup', up);
        try { localStorage.setItem('wa-ov-pos', JSON.stringify({ l: host.style.left, t: host.style.top })); } catch (e) {}
      };
      topBar.addEventListener('pointermove', mv);
      topBar.addEventListener('pointerup', up);
    });
    root.querySelector('.x').addEventListener('click', () => { if (AU) AU.cfg.showOverlay = false; removeOv(); });
    root.querySelector('[data-a=pause]').addEventListener('click', () => { aPaused = !aPaused; renderOv(); });
    root.querySelector('[data-a=now]').addEventListener('click', () => { aNow = true; });
    root.querySelector('[data-a=stop]').addEventListener('click', () => { stopped = true; aPaused = false; });
    clearInterval(ovTimer);
    ovTimer = setInterval(renderOv, 250);
  }
  function removeOv() {
    clearInterval(ovTimer);
    if (overlay) { overlay.host.remove(); overlay = null; }
  }
  function renderOv() {
    if (!overlay || !AU) return;
    const now = Date.now();
    const left = AU.nextAt ? AU.nextAt - now : (AU.status === 'paused' ? AU.pausedLeft : 0);
    const total = AU.waitTotal || 0;
    const sent = AU.sent + '/' + (AU.cfg.maxSends || '\u221E');
    let big = '--:--', sub = '', cls = '';
    switch (AU.status) {
      case 'waiting': big = fmtTime(left); sub = 'Next message in \u00B7 sent ' + sent; break;
      case 'sending': big = 'Sending...'; sub = 'sent ' + sent; break;
      case 'answering': big = 'Waiting reply'; sub = 'sent ' + sent; break;
      case 'paused': big = fmtTime(left); sub = 'Paused \u00B7 sent ' + sent; cls = 'warn'; break;
      case 'limit': big = AU.nextAt ? fmtTime(left) : 'Limit'; sub = AU.nextAt ? 'Limit hit - retry in' : 'Limit hit - press Resume'; cls = 'warn'; break;
      case 'login': big = 'Login'; sub = 'Please sign in to continue'; cls = 'warn'; break;
      case 'done': big = 'Done'; sub = 'sent ' + sent; break;
      case 'stopped': big = 'Stopped'; sub = 'sent ' + sent; break;
      case 'error': big = 'Error'; sub = String(AU.error || '').slice(0, 60); cls = 'err'; break;
      default: big = 'Starting'; sub = '';
    }
    overlay.big.textContent = big;
    overlay.sub.textContent = sub;
    overlay.box.className = 'box ' + cls;
    overlay.bar.style.width = (AU.nextAt && total ? Math.min(100, Math.max(0, (1 - left / total) * 100)) : 0) + '%';
    overlay.pause.textContent = aPaused ? 'Resume' : 'Pause';
    document.title = document.title.replace(/^\[[^\]]*\] /, '');
    if (AU.active && AU.status === 'waiting' && left > 0) document.title = '[' + fmtTime(left) + '] ' + document.title;
  }

  const autoHandle = async m => {
    switch (m.cmd) {
      case 'auto_start': {
        if (busy) return { ok: false, reason: 'A run is already active in this tab' };
        const d = await chrome.storage.local.get(AUTO_KEY);
        const o = d[AUTO_KEY];
        let rid = null;
        try { rid = sessionStorage.getItem('wa-auto-run'); } catch (e) {}
        if (o && o.active && Date.now() - (o.hb || 0) < STALE_MS && o.runId !== rid) return { ok: false, reason: 'Auto Messenger is already running in another tab' };
        const cfg = normAuto(m.cfg);
        if (!cfg.messages.length) return { ok: false, reason: 'No messages provided' };
        const runId = String(Date.now());
        AU = { active: true, runId, status: 'starting', sent: 0, nextAt: 0, waitTotal: 0, pausedLeft: 0, lastQ: '', lastA: '', lastIdx: -1, error: '', errors: 0, log: [], cfg, host: location.hostname, startedAt: Date.now(), hb: Date.now() };
        try { sessionStorage.setItem('wa-auto-run', runId); } catch (e) {}
        aPaused = false; aNow = false;
        await asave();
        launchAuto();
        return { ok: true };
      }
      case 'auto_stop': stopped = true; aPaused = false; return { ok: true };
      case 'auto_pause': aPaused = !aPaused; return { ok: true, paused: aPaused };
      case 'auto_now': aNow = true; return { ok: true };
      case 'auto_ping': return { ok: true, host: location.hostname, active: !!(AU && AU.active) };
      default: return { ok: false, reason: 'Unknown auto cmd' };
    }
  };

  window.addEventListener('pagehide', () => {
    if (AU && AU.active) { try { chrome.storage.local.set({ [AUTO_KEY]: Object.assign({}, AU, { hb: Date.now(), status: 'starting' }) }); } catch (e) {} }
  });

  chrome.storage.local.get(AUTO_KEY).then(d => {
    const s = d[AUTO_KEY];
    if (!s || !s.active || busy) return;
    let rid = null;
    try { rid = sessionStorage.getItem('wa-auto-run'); } catch (e) {}
    if (rid && s.runId === rid && s.cfg && s.cfg.autoResume !== false) {
      AU = s;
      AU.log = AU.log || [];
      aPaused = false; aNow = false;
      launchAuto();
    } else if (Date.now() - (s.hb || 0) >= STALE_MS) {
      s.active = false; s.status = 'interrupted';
      chrome.storage.local.set({ [AUTO_KEY]: s });
    }
  }).catch(() => {});

  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    handle(m).then(reply).catch(e => reply({ ok: false, reason: e.message }));
    return true;
  });

  window.addEventListener('pagehide', () => {
    if (busy && st) { st.status = 'interrupted'; try { chrome.storage.local.set({ gbqa: st }); } catch (e) {} }
  });

  chrome.storage.local.get('gbqa').then(d => {
    const s = d.gbqa;
    if (s && s.status === 'running' && Date.now() - (s.hb || 0) >= STALE_MS) {
      s.status = 'interrupted';
      chrome.storage.local.set({ gbqa: s });
    }
  }).catch(() => {});
})();
