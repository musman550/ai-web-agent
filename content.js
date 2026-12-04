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
    throw new Error('Input box fill nahi hua');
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
    if (!box) throw new Error('Send button nahi mila');
    box.focus();
    const o = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    box.dispatchEvent(new KeyboardEvent('keydown', o));
    box.dispatchEvent(new KeyboardEvent('keypress', o));
    box.dispatchEvent(new KeyboardEvent('keyup', o));
    if (!(await sentOk(prev))) throw new Error('Question send nahi hua');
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
      if (Date.now() - hb > 4000) { hb = Date.now(); await save(st); }
      const r = all(SEL.resp);
      const txt = r.length ? r[r.length - 1].innerText.trim() : '';
      if (!(r.length > prev || (txt && txt !== prevTxt))) continue;
      const generating = !!first(SEL.stop);
      if (!generating && txt && txt === last) stable++; else stable = 0;
      last = txt;
      if (stable >= cfg.settle) return txt;
    }
    throw new Error('Timeout: jawab nahi aaya');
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
    if (m.cmd === 'stop') { stopped = true; return { ok: true }; }
    if (m.cmd === 'ping') return { ok: true, busy, host: location.hostname };
    if (busy) return { ok: false, reason: 'Run pehle se chal raha hai' };
    if (await other()) return { ok: false, reason: 'Dusre tab mein run active hai' };
    const cfg = GB.normCfg(m.cfg);
    if (m.cmd === 'start') {
      const questions = (m.questions || []).filter(Boolean);
      if (!questions.length) return { ok: false, reason: 'Koi question nahi' };
      st = { status: 'running', total: questions.length, index: 0, results: [], error: '', questions, cfg, host: location.hostname, hb: Date.now() };
      launch(range(0, questions.length));
      return { ok: true };
    }
    const d = await chrome.storage.local.get('gbqa');
    const old = d.gbqa;
    if (!old || !old.questions) return { ok: false, reason: 'Resume ke liye pichla run nahi mila' };
    st = Object.assign({}, old, { cfg, results: (old.results || []).slice(), host: location.hostname });
    if (m.cmd === 'resume') {
      if (st.results.length >= st.questions.length) return { ok: false, reason: 'Sab questions complete hain' };
      launch(range(st.results.length, st.questions.length));
      return { ok: true };
    }
    if (m.cmd === 'retryFailed') {
      const idx = st.results.map((r, i) => (r && !r.ok ? i : -1)).filter(i => i >= 0);
      if (!idx.length) return { ok: false, reason: 'Koi failed question nahi' };
      launch(idx);
      return { ok: true };
    }
    return { ok: false, reason: 'Unknown cmd' };
  };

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
