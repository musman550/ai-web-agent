globalThis.GB = globalThis.GB || (() => {
  const BOM = String.fromCharCode(0xFEFF);

  const DEFAULTS = {
    delayMin: 2,
    delayMax: 4,
    timeout: 120,
    retries: 2,
    onFail: 'skip',
    settle: 4,
    maxLines: 3,
    maxChars: 0,
    strip: true,
    prefix: '',
    suffix: 'Answer in maximum 1-3 lines only. No extra explanation.',
    sep: 'line',
    stripNum: true,
    dedupe: true,
    from: 1,
    autoExport: 'none',
    csvSafe: true
  };

  const num = (v, d, min, max) => {
    const n = Number(v);
    const x = Number.isFinite(n) ? n : d;
    return Math.min(max, Math.max(min, x));
  };

  const normCfg = c => {
    const o = Object.assign({}, DEFAULTS, c || {});
    o.delayMin = num(o.delayMin, 2, 0, 600);
    o.delayMax = Math.max(o.delayMin, num(o.delayMax, 4, 0, 600));
    o.timeout = num(o.timeout, 120, 10, 1800);
    o.retries = Math.round(num(o.retries, 2, 0, 10));
    o.settle = Math.round(num(o.settle, 4, 1, 20));
    o.maxLines = Math.round(num(o.maxLines, 3, 1, 50));
    o.maxChars = Math.round(num(o.maxChars, 0, 0, 100000));
    o.from = Math.round(num(o.from, 1, 1, 100000));
    o.strip = !!o.strip;
    o.stripNum = !!o.stripNum;
    o.dedupe = !!o.dedupe;
    o.csvSafe = !!o.csvSafe;
    o.prefix = String(o.prefix || '').trim();
    o.suffix = String(o.suffix || '').trim();
    o.onFail = o.onFail === 'stop' ? 'stop' : 'skip';
    o.sep = o.sep === 'blank' ? 'blank' : 'line';
    return o;
  };

  const parseQuestions = (text, cfg) => {
    const c = normCfg(cfg);
    const raw = String(text || '');
    let a = c.sep === 'blank'
      ? raw.split(/\r?\n\s*\r?\n/).map(s => s.replace(/\s*\r?\n\s*/g, ' ').trim())
      : raw.split(/\r?\n/).map(s => s.trim());
    a = a.filter(Boolean);
    if (c.stripNum) a = a.map(s => s.replace(/^(?:\d{1,4}[.)]|[-*\u2022])\s+/, '').trim()).filter(Boolean);
    if (c.dedupe) a = a.filter((s, i) => a.indexOf(s) === i);
    return a;
  };

  const buildPrompt = (q, cfg) => [cfg.prefix, q, cfg.suffix].filter(Boolean).join(' ');

  const cleanAnswer = (text, cfg) => {
    let s = String(text || '').replace(/\r/g, '');
    if (cfg.strip) {
      s = s.replace(/```[a-zA-Z0-9]*\n?/g, '')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/(\*\*|__|`)/g, '')
        .replace(/^\s*[*\u2022]\s+/gm, '- ');
    }
    s = s.split('\n').map(x => x.trim()).filter(Boolean).slice(0, cfg.maxLines).join('\n');
    if (cfg.maxChars > 0 && s.length > cfg.maxChars) s = s.slice(0, cfg.maxChars - 1).trimEnd() + '\u2026';
    return s;
  };

  const csvCell = (v, safe) => {
    let s = String(v);
    if (safe && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.split('"').join('""') + '"';
  };

  const fmt = {
    txt: r => r.map((x, i) => 'Q' + (i + 1) + ': ' + x.q + '\nA' + (i + 1) + ': ' + (x.ok ? x.a : '[FAILED] ' + (x.err || ''))).join('\n\n'),
    md: r => r.map((x, i) => '### ' + (i + 1) + '. ' + x.q + '\n\n' + (x.ok ? x.a : '_[FAILED] ' + (x.err || '') + '_')).join('\n\n'),
    json: r => JSON.stringify(r.map((x, i) => ({ n: i + 1, q: x.q, a: x.a, ok: !!x.ok, err: x.err || '' })), null, 2),
    csv: (r, safe) => BOM + '#,question,answer,status\n' + r.map((x, i) =>
      [i + 1, x.q, x.a, x.ok ? 'ok' : 'failed'].map((v, k) => (k === 0 || k === 3) ? v : csvCell(v, safe)).join(',')).join('\n')
  };

  const EXT = { txt: ['txt', 'text/plain'], md: ['md', 'text/markdown'], json: ['json', 'application/json'], csv: ['csv', 'text/csv;charset=utf-8'] };

  const stamp = () => {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  };

  const exportAs = (kind, results, safe) => {
    const e = EXT[kind];
    if (!e || !results.length) return false;
    const text = kind === 'csv' ? fmt.csv(results, safe) : fmt[kind](results);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: e[1] }));
    a.download = 'ai-answers-' + stamp() + '.' + e[0];
    (document.body || document.documentElement).appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    return true;
  };

  return { DEFAULTS, normCfg, parseQuestions, buildPrompt, cleanAnswer, fmt, exportAs };
})();
