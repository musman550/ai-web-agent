const $ = id => document.getElementById(id);
const DEF = { provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: '', baseUrl: 'https://api.openai.com/v1', maxSteps: 0, stepDelay: 300, maxActions: 25, screenshots: false, autoVision: true, autopilot: true, trustedInput: true, textChars: 3000, maxElements: 250, history: 8, giveUpAt: 14, vars: {} };
const STALE = 45000;
let run = null;
let steps = [];
let core = null;
let queue = [];

const fields = () => Array.from(document.querySelectorAll('[data-k]'));
const writeCfg = c => fields().forEach(el => {
  const v = c[el.dataset.k];
  if (el.dataset.k === 'vars') el.value = JSON.stringify(v || {}, null, 2);
  else if (el.type === 'checkbox') el.checked = !!v;
  else el.value = v == null ? '' : v;
});
const readCfg = () => {
  const o = {};
  fields().forEach(el => {
    const k = el.dataset.k;
    if (k === 'vars') { o.vars = JSON.parse(el.value.trim() || '{}'); }
    else if (el.type === 'checkbox') o[k] = el.checked;
    else if (el.type === 'number') o[k] = Number(el.value) || DEF[k];
    else o[k] = el.value.trim();
  });
  return o;
};

const send = m => chrome.runtime.sendMessage(m).then(r => { if (r && r.ok === false) throw new Error(r.reason || 'failed'); return r; });
const activeTab = async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
const stale = r => r && r.status === 'running' && Date.now() - (r.hb || 0) > STALE;

const render = () => {
  const r = run;
  const active = !!r && r.status === 'running' && !stale(r);
  $('run').disabled = active;
  $('pause').disabled = !active;
  $('resume').disabled = active || !core || core.status === 'done';
  const pl = $('plan');
  pl.hidden = !(r && ((r.plan && r.plan.length) || r.memory));
  pl.textContent = r ? (r.plan && r.plan.length ? 'PLAN: ' + r.plan.map((p, i) => (i + 1) + ') ' + p).join('  ') : '') + (r.memory ? '\nMEMORY: ' + r.memory : '') : '';
  $('pause').textContent = r && r.paused ? 'Resume' : 'Pause';
  $('stop').disabled = !active;
  $('state').textContent = !r ? 'Idle' : stale(r) ? 'Interrupted (service worker restart)' : r.status + (r.mode ? ' | ' + r.mode : '') + (r.step ? ' | step ' + r.step + '/' + r.maxSteps : '');
  $('tok').textContent = r && r.tokens ? 'tok ' + r.tokens.in + '/' + r.tokens.out : '';
  $('confirmBox').hidden = !(r && r.confirm);
  $('confirmText').textContent = r && r.confirm ? r.confirm.text : '';
  $('askBox').hidden = !(r && r.waiting);
  $('askText').textContent = r && r.waiting ? '[' + r.waiting.kind + '] ' + r.waiting.question : '';
  $('creds').hidden = !(r && r.creds);
  $('creds').textContent = r && r.creds ? 'Generated credentials (save now): ' + Object.entries(r.creds).map(([k, v]) => k + ' = ' + v).join('   ') : '';
  const log = $('log');
  const near = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  log.textContent = '';
  (r ? r.log : []).forEach(e => {
    const d = document.createElement('div');
    d.className = 'k-' + e.kind;
    d.textContent = (e.kind === 'thought' ? '\u2026 ' : e.kind === 'action' ? '\u25B6 ' : '') + e.text;
    log.appendChild(d);
  });
  if (near) log.scrollTop = log.scrollHeight;
  ['exPy', 'exJs', 'exMacro'].forEach(i => { $(i).disabled = !steps.length; });
};

const ensurePerm = async () => {
  const p = { origins: ['<all_urls>'] };
  if (await chrome.permissions.contains(p)) return true;
  return chrome.permissions.request(p);
};

const download = (name, mime, text) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
const warn = m => { $('state').textContent = 'Error: ' + m; };

document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b));
  ['agent', 'queue', 'macro', 'inspect', 'settings'].forEach(t => { $('tab-' + t).hidden = t !== b.dataset.tab; });
}));

$('run').addEventListener('click', async () => {
  const task = $('task').value.trim();
  if (!task) return;
  try {
    if (!(await ensurePerm())) throw new Error('Site access permission chahiye');
    const tab = await activeTab();
    await chrome.storage.local.set({ agentTask: task });
    await send({ cmd: 'agent_start', task, tabId: tab && tab.id });
  } catch (e) { warn(e.message); }
});
$('resume').addEventListener('click', async () => {
  try { if (!(await ensurePerm())) throw new Error('Site access permission chahiye'); const tab = await activeTab(); await send({ cmd: 'agent_resume', tabId: tab && tab.id }); } catch (e) { warn(e.message); }
});
$('pause').addEventListener('click', () => send({ cmd: 'agent_pause' }).catch(() => {}));
$('stop').addEventListener('click', () => send({ cmd: 'agent_stop' }).catch(() => {}));
$('allow').addEventListener('click', () => send({ cmd: 'agent_confirm', ok: true }));
$('deny').addEventListener('click', () => send({ cmd: 'agent_confirm', ok: false }));
$('askGo').addEventListener('click', () => { const t = $('askIn').value; $('askIn').value = ''; send({ cmd: 'agent_reply', text: t }); });
$('askIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('askGo').click(); });

const meta = () => ({ task: run && run.task });
$('exPy').addEventListener('click', () => download('web-agent-' + stamp() + '.py', 'text/x-python', EX.python(steps, meta())));
$('exJs').addEventListener('click', () => download('web-agent-' + stamp() + '.mjs', 'text/javascript', EX.node(steps, meta())));
$('exMacro').addEventListener('click', () => download('web-agent-' + stamp() + '.json', 'application/json', EX.macro(steps)));
$('exCopy').addEventListener('click', () => navigator.clipboard.writeText((run ? run.log : []).map(e => '[' + e.kind + '] ' + e.text).join('\n')));

$('macroLoad').addEventListener('click', () => { $('macro').value = EX.macro(steps); });
$('macroRun').addEventListener('click', async () => {
  try {
    const list = JSON.parse($('macro').value);
    if (!Array.isArray(list) || !list.length) throw new Error('Macro array khali hai');
    if (!(await ensurePerm())) throw new Error('Site access permission chahiye');
    const tab = await activeTab();
    await send({ cmd: 'macro_run', steps: list, tabId: tab && tab.id });
  } catch (e) { warn(e.message); }
});

const inspect = async (all, info, source) => {
  try {
    if (!(await ensurePerm())) throw new Error('Site access permission chahiye');
    const tab = await activeTab();
    const r = await send({ cmd: 'inspect', tabId: tab.id, all, info, source });
    $('inspOut').textContent = r.text;
  } catch (e) { $('inspOut').textContent = 'Error: ' + e.message; }
};
$('insp').addEventListener('click', () => inspect(false));
$('inspInfo').addEventListener('click', () => inspect(false, true));
$('inspSrc').addEventListener('click', () => inspect(false, false, true));
$('inspAll').addEventListener('click', () => inspect(true));
$('inspCopy').addEventListener('click', () => navigator.clipboard.writeText($('inspOut').textContent));

$('save').addEventListener('click', async () => {
  try {
    await chrome.storage.local.set({ agentCfg: readCfg() });
    $('saveMsg').textContent = 'Saved (chrome.storage.local mein, device par plain text).';
  } catch (e) { $('saveMsg').textContent = 'Error: ' + e.message; }
});

const renderQ = () => {
  const el = $('qList');
  el.textContent = '';
  queue.forEach(it => {
    const d = document.createElement('div');
    d.className = 'box info';
    d.textContent = it.task.slice(0, 90) + (it.runAt ? '  @' + new Date(it.runAt).toLocaleTimeString() : '') + (it.repeatMin ? '  every ' + it.repeatMin + 'm' : '');
    const b = document.createElement('button');
    b.textContent = 'x';
    b.addEventListener('click', () => send({ cmd: 'queue_remove', id: it.id }));
    d.appendChild(b);
    el.appendChild(d);
  });
};
$('qAdd').addEventListener('click', async () => {
  const tasks = $('qTasks').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!tasks.length) return;
  try {
    if (!(await ensurePerm())) throw new Error('Site access permission chahiye');
    const delay = Number($('qDelay').value) || 0;
    await send({ cmd: 'queue_add', tasks, runAt: delay ? Date.now() + delay * 60000 : 0, repeatMin: Number($('qRepeat').value) || 0 });
    $('qTasks').value = '';
  } catch (e) { warn(e.message); }
});

chrome.storage.onChanged.addListener(c => {
  if (c.agentCore) { core = c.agentCore.newValue || null; render(); }
  if (c.agentQueue) { queue = c.agentQueue.newValue || []; renderQ(); }
  if (c.agentRun) { run = c.agentRun.newValue || null; render(); }
  if (c.agentSteps) { steps = c.agentSteps.newValue || []; render(); }
});
setInterval(render, 4000);

(async () => {
  const d = await chrome.storage.local.get(['agentCfg', 'agentRun', 'agentSteps', 'agentTask', 'agentCore', 'agentQueue']);
  core = d.agentCore || null;
  queue = d.agentQueue || [];
  renderQ();
  writeCfg(Object.assign({}, DEF, d.agentCfg || {}));
  run = d.agentRun || null;
  steps = d.agentSteps || [];
  if (d.agentTask) $('task').value = d.agentTask;
  render();
})();
