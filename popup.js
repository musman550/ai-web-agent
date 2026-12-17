const $ = id => document.getElementById(id);
const HOSTS = {
  'gemini.google.com': 'Gemini',
  'chatgpt.com': 'ChatGPT',
  'chat.openai.com': 'ChatGPT',
  'claude.ai': 'Claude',
  'grok.com': 'Grok',
  'www.perplexity.ai': 'Perplexity',
  'copilot.microsoft.com': 'Copilot',
  'chat.deepseek.com': 'DeepSeek',
  'chat.mistral.ai': 'Mistral'
};
const STALE_MS = 15000;
const EMPTY = { status: 'idle', total: 0, index: 0, results: [], error: '' };
let state = Object.assign({}, EMPTY);
let cfg = Object.assign({}, GB.DEFAULTS);

const fields = () => Array.from(document.querySelectorAll('[data-k]'));

const readCfg = () => {
  const o = {};
  fields().forEach(el => {
    o[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value;
  });
  cfg = GB.normCfg(o);
  return cfg;
};

const writeCfg = c => {
  fields().forEach(el => {
    const v = c[el.dataset.k];
    if (v === undefined) return;
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  });
};

const eff = () => {
  if (state.status === 'running' && Date.now() - (state.hb || 0) > STALE_MS) return 'interrupted';
  return state.status;
};

const activeTab = async () => {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  return t;
};

const siteName = t => {
  try { return t && t.url ? HOSTS[new URL(t.url).hostname] || '' : ''; } catch (e) { return ''; }
};

const isWeb = t => { try { return !!t && /^https?:$/.test(new URL(t.url).protocol); } catch (e) { return false; } };

const send = async msg => {
  const t = await activeTab();
  if (!isWeb(t)) throw new Error('Pehle kisi AI chat site ka tab kholein (http/https page)');
  let r;
  try {
    r = await chrome.tabs.sendMessage(t.id, msg);
  } catch (e) {
    await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['shared.js', 'content.js'] });
    r = await chrome.tabs.sendMessage(t.id, msg);
  }
  if (r && r.ok === false) throw new Error(r.reason || 'Failed');
  return r;
};

const questions = () => GB.parseQuestions($('qs').value, readCfg()).slice(cfg.from - 1);

const render = () => {
  const s = eff();
  const running = s === 'running';
  const res = state.results || [];
  const nq = state.questions ? state.questions.length : 0;
  const failed = res.filter(r => r && !r.ok).length;
  const pct = state.total ? Math.round(state.index / state.total * 100) : 0;
  $('fill').style.width = pct + '%';
  $('start').disabled = running;
  $('stop').disabled = !running;
  $('resume').disabled = running || !nq || res.length >= nq || !res.length && s === 'idle';
  $('retry').disabled = running || !failed;
  $('clearr').disabled = running || (!res.length && s === 'idle');
  ['copy', 'txt', 'md', 'json', 'csv'].forEach(i => { $(i).disabled = !res.length; });
  $('count').textContent = questions().length + ' questions';
  const tail = res.length ? ' | ok ' + (res.length - failed) + ', failed ' + failed : '';
  const map = {
    idle: 'Idle',
    running: 'Running ' + state.index + '/' + state.total + tail,
    done: 'Done ' + state.index + '/' + state.total + tail,
    stopped: 'Stopped ' + state.index + '/' + state.total + tail + ' (Resume available)',
    interrupted: 'Interrupted (page reload / tab band) ' + res.length + '/' + nq + ' done' + tail + ' (Resume available)',
    error: 'Error: ' + state.error + tail + (nq ? ' (Resume available)' : '')
  };
  $('status').textContent = map[s] || '';
};

const download = kind => {
  const ok = GB.exportAs(kind, state.results, cfg.csvSafe);
  if (!ok) $('status').textContent = 'Export ke liye results nahi hain';
};

const saveCfg = () => {
  readCfg();
  chrome.storage.local.set({ gbqaCfg: Object.assign({}, cfg, { _draft: $('qs').value }) });
};

const fail = e => { $('status').textContent = 'Error: ' + e.message; };

fields().concat([$('qs')]).forEach(el => el.addEventListener('input', () => { saveCfg(); render(); }));
fields().forEach(el => el.addEventListener('change', () => { saveCfg(); render(); }));

$('openAgent').addEventListener('click', async () => {
  try { const w = await chrome.windows.getCurrent(); await chrome.sidePanel.open({ windowId: w.id }); window.close(); } catch (e) { $('status').textContent = 'Error: ' + e.message; }
});

$('start').addEventListener('click', async () => {
  const q = questions();
  if (!q.length) { $('status').textContent = 'Koi question nahi'; return; }
  saveCfg();
  try { await send({ cmd: 'start', questions: q, cfg }); } catch (e) { fail(e); }
});
$('resume').addEventListener('click', async () => {
  saveCfg();
  try { await send({ cmd: 'resume', cfg }); } catch (e) { fail(e); }
});
$('retry').addEventListener('click', async () => {
  saveCfg();
  try { await send({ cmd: 'retryFailed', cfg }); } catch (e) { fail(e); }
});
$('stop').addEventListener('click', () => send({ cmd: 'stop' }).catch(() => {}));
$('clearr').addEventListener('click', () => {
  state = Object.assign({}, EMPTY);
  chrome.storage.local.remove('gbqa');
  render();
});
$('clearq').addEventListener('click', () => { $('qs').value = ''; saveCfg(); render(); });
$('reset').addEventListener('click', () => { writeCfg(GB.DEFAULTS); saveCfg(); render(); });

$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(GB.fmt.txt(state.results));
  $('status').textContent = 'Copied ' + state.results.length + ' answers';
});
['txt', 'md', 'json', 'csv'].forEach(k => $(k).addEventListener('click', () => download(k)));

$('import').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async () => {
  const f = $('file').files[0];
  if (!f) return;
  let t = await f.text();
  const ext = f.name.split('.').pop().toLowerCase();
  try {
    if (ext === 'json') {
      const j = JSON.parse(t);
      t = (Array.isArray(j) ? j : []).map(x => typeof x === 'string' ? x : (x && (x.q || x.question)) || '').filter(Boolean).join('\n');
    } else if (ext === 'csv') {
      t = t.split(/\r?\n/).map(l => {
        const m = l.match(/^"((?:[^"]|"")*)"|^[^,]*/);
        return m ? (m[1] !== undefined ? m[1].split('""').join('"') : m[0]) : '';
      }).filter(Boolean).join('\n');
    }
  } catch (e) { fail(e); return; }
  $('qs').value = t;
  $('file').value = '';
  saveCfg();
  render();
});

chrome.storage.onChanged.addListener(c => {
  if (c.gbqa) { state = c.gbqa.newValue || Object.assign({}, EMPTY); render(); }
});

setInterval(render, 3000);

(async () => {
  const d = await chrome.storage.local.get(['gbqa', 'gbqaCfg']);
  if (d.gbqa) state = d.gbqa;
  const c = d.gbqaCfg || {};
  writeCfg(Object.assign({}, GB.DEFAULTS, c));
  if (c._draft) $('qs').value = c._draft;
  const t = await activeTab();
  const n = siteName(t);
  let hn = '';
  try { hn = new URL(t.url).hostname; } catch (e) {}
  $('site').textContent = n ? 'Connected: ' + n : isWeb(t) ? 'Generic mode: ' + hn + ' (any AI chat page)' : 'Kisi AI chat site ka tab kholein';
  $('site').className = n || isWeb(t) ? 'ok' : 'bad';
  readCfg();
  render();
})();

// ================= Auto Messenger =================
const AM_DEF = { messages: '', dmin: 30, dmax: 30, start: 0, max: 0, order: 'seq', to: 180, limit: 'pause', limmin: 30, wait: true, overlay: true };
let am = null;
const amStale = s => s && s.active && Date.now() - (s.hb || 0) > 15000;
const fmtT = ms => { const t = Math.max(0, Math.ceil(ms / 1000)); const p = n => String(n).padStart(2, '0'); const h = Math.floor(t / 3600); return (h ? h + ':' : '') + p(Math.floor((t % 3600) / 60)) + ':' + p(t % 60); };
const amCfg = () => {
  const n = (id, d) => { const v = Number($(id).value); return Number.isFinite(v) && $(id).value !== '' ? v : d; };
  const dmin = Math.max(0, n('am_dmin', 30));
  return {
    messages: $('am_msgs').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean),
    delayMin: dmin, delayMax: Math.max(dmin, n('am_dmax', dmin)), startDelay: Math.max(0, n('am_start', 0)),
    maxSends: Math.max(0, Math.round(n('am_max', 0))), order: $('am_order').value, timeout: Math.max(10, n('am_to', 180)),
    onLimit: $('am_limit').value, limitWaitMin: Math.max(1, n('am_limmin', 30)), waitAnswer: $('am_wait').checked, showOverlay: $('am_overlay').checked
  };
};
const amSave = () => chrome.storage.local.set({ gbautoCfg: { messages: $('am_msgs').value, dmin: $('am_dmin').value, dmax: $('am_dmax').value, start: $('am_start').value, max: $('am_max').value, order: $('am_order').value, to: $('am_to').value, limit: $('am_limit').value, limmin: $('am_limmin').value, wait: $('am_wait').checked, overlay: $('am_overlay').checked } });
const amWrite = c => {
  $('am_msgs').value = c.messages; $('am_dmin').value = c.dmin; $('am_dmax').value = c.dmax; $('am_start').value = c.start; $('am_max').value = c.max;
  $('am_order').value = c.order; $('am_to').value = c.to; $('am_limit').value = c.limit; $('am_limmin').value = c.limmin; $('am_wait').checked = !!c.wait; $('am_overlay').checked = !!c.overlay;
};
const amRender = () => {
  const s = am;
  const stale = amStale(s);
  const active = !!s && s.active && !stale;
  const st = !s ? 'idle' : stale ? 'interrupted' : s.status;
  const left = s && s.nextAt ? s.nextAt - Date.now() : (s && st === 'paused' ? s.pausedLeft : 0);
  const sent = s ? s.sent + '/' + ((s.cfg && s.cfg.maxSends) || '\u221E') : '';
  let big = '--:--', sub = 'Idle';
  switch (st) {
    case 'waiting': big = fmtT(left); sub = 'Next message in \u00B7 sent ' + sent; break;
    case 'sending': big = 'Sending...'; sub = 'sent ' + sent; break;
    case 'answering': big = 'Waiting reply'; sub = 'sent ' + sent; break;
    case 'paused': big = fmtT(left); sub = 'Paused \u00B7 sent ' + sent; break;
    case 'limit': big = s.nextAt ? fmtT(left) : 'Limit'; sub = (s.nextAt ? 'Limit hit - retry in' : 'Limit hit - press Pause/Resume') + ' \u00B7 sent ' + sent; break;
    case 'login': big = 'Login'; sub = 'Please sign in on that tab (waiting)'; break;
    case 'done': big = 'Done'; sub = 'sent ' + sent; break;
    case 'stopped': big = 'Stopped'; sub = 'sent ' + sent; break;
    case 'interrupted': big = 'Interrupted'; sub = 'Page closed / reloaded. sent ' + sent; break;
    case 'error': big = 'Error'; sub = String(s.error || '').slice(0, 120); break;
    case 'starting': big = 'Starting'; sub = ''; break;
  }
  $('am_big').textContent = big;
  $('am_sub').textContent = sub;
  const tot = s && s.waitTotal ? s.waitTotal : 0;
  $('am_fill').style.width = (s && s.nextAt && tot ? Math.min(100, Math.max(0, (1 - left / tot) * 100)) : 0) + '%';
  $('am_go').disabled = active;
  ['am_pause', 'am_now', 'am_stop'].forEach(i => { $(i).disabled = !active; });
  $('am_pause').textContent = st === 'paused' || st === 'limit' ? 'Resume' : 'Pause';
  const log = (s && s.log) || [];
  ['am_txt', 'am_json', 'am_csv'].forEach(i => { $(i).disabled = !log.length; });
  $('am_clear').disabled = active || !log.length;
  $('am_last').textContent = s && s.lastQ ? 'Last sent: ' + s.lastQ.slice(0, 120) + (s.lastA ? '\nReply: ' + s.lastA.slice(0, 160) : '') : '';
  $('am_last').style.whiteSpace = 'pre-wrap';
};
const amResults = () => ((am && am.log) || []).map(x => ({ q: x.q, a: x.a, ok: !!x.ok, err: x.err || '' }));
const amFail = e => { $('am_sub').textContent = 'Error: ' + e.message; };
['am_msgs', 'am_dmin', 'am_dmax', 'am_start', 'am_max', 'am_to', 'am_limmin'].forEach(id => $(id).addEventListener('input', amSave));
['am_order', 'am_limit', 'am_wait', 'am_overlay'].forEach(id => $(id).addEventListener('change', amSave));
$('am_go').addEventListener('click', async () => {
  const cfg = amCfg();
  if (!cfg.messages.length) { $('am_sub').textContent = 'Koi message nahi likha'; return; }
  amSave();
  try { await send({ cmd: 'auto_start', cfg }); } catch (e) { amFail(e); }
});
$('am_pause').addEventListener('click', () => send({ cmd: 'auto_pause' }).catch(amFail));
$('am_now').addEventListener('click', () => send({ cmd: 'auto_now' }).catch(amFail));
$('am_stop').addEventListener('click', () => send({ cmd: 'auto_stop' }).catch(amFail));
$('am_clear').addEventListener('click', () => { am = null; chrome.storage.local.remove('gbauto'); amRender(); });
['txt', 'json', 'csv'].forEach(k => $('am_' + k).addEventListener('click', () => GB.exportAs(k, amResults(), true)));
$('t_auto').addEventListener('click', () => { $('tab-auto').hidden = false; $('tab-batch').hidden = true; $('t_auto').classList.add('on'); $('t_batch').classList.remove('on'); });
$('t_batch').addEventListener('click', () => { $('tab-auto').hidden = true; $('tab-batch').hidden = false; $('t_batch').classList.add('on'); $('t_auto').classList.remove('on'); });
chrome.storage.onChanged.addListener(c => { if (c.gbauto) { am = c.gbauto.newValue || null; amRender(); } });
setInterval(amRender, 250);
chrome.storage.local.get(['gbauto', 'gbautoCfg']).then(d => { am = d.gbauto || null; amWrite(Object.assign({}, AM_DEF, d.gbautoCfg || {})); amRender(); });

// ================= update check =================
const SITE = 'https://musman550.github.io/ai-web-agent/';
const cmpVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
(async () => {
  try {
    const d = await chrome.storage.local.get('wa_upd');
    const last = d.wa_upd || {};
    let latest = last.version;
    if (!last.t || Date.now() - last.t > 12 * 3600 * 1000) {
      const r = await fetch(SITE + 'version.json', { cache: 'no-store' });
      const j = await r.json();
      latest = j.version;
      await chrome.storage.local.set({ wa_upd: { t: Date.now(), version: latest } });
    }
    const cur = chrome.runtime.getManifest().version;
    if (latest && cmpVer(latest, cur) > 0) {
      const u = $('upd');
      u.hidden = false;
      u.textContent = 'Update available: v' + latest + ' (you have v' + cur + '). ';
      const a = document.createElement('a');
      a.textContent = 'Download';
      a.addEventListener('click', () => chrome.tabs.create({ url: SITE + '#download' }));
      u.appendChild(a);
    }
  } catch (e) { /* offline: ignore */ }
})();
