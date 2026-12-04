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

const send = async msg => {
  const t = await activeTab();
  if (!siteName(t)) throw new Error('Pehle supported AI site ka tab kholein');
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
  $('site').textContent = n ? 'Connected: ' + n : 'Supported AI site ka tab kholein';
  $('site').className = n ? 'ok' : 'bad';
  readCfg();
  render();
})();
