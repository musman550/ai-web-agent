(() => {
  if (window.__agent && window.__agent.v === 4) return;
  const A = { v: 4, map: new Map() };
  window.__agent = A;

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const T = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const INT = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=checkbox],[role=radio],[role=switch],[role=tab],[role=menuitem],[role=option],[role=combobox],[role=textbox],[role=searchbox],[contenteditable=""],[contenteditable=true],[onclick],[tabindex]:not([tabindex="-1"])';
  const CAPTCHA_SRC = /recaptcha|hcaptcha|turnstile|challenges\.cloudflare|arkoselabs|funcaptcha|geetest|captcha/i;
  const BOT_TEXT = /verify you are (a )?human|are you a robot|unusual traffic|checking your browser|press (and|&) hold|complete the security check/i;
  const OTP_RE = /\b(otp|one[- ]time|verification code|security code|6[- ]digit|authenticator|2fa)\b/i;

  function allElements(root) {
    const out = [];
    const stack = [root || document];
    while (stack.length) {
      const r = stack.pop();
      for (const el of r.querySelectorAll('*')) {
        out.push(el);
        if (el.shadowRoot) stack.push(el.shadowRoot);
      }
    }
    return out;
  }
  function shadowRoots() {
    const out = [];
    for (const el of allElements(document)) if (el.shadowRoot) out.push(el.shadowRoot);
    return out;
  }
  function isVisible(el, r) {
    r = r || el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  function labelOf(el) {
    const tag = el.tagName;
    let l = el.getAttribute('aria-label') || '';
    if (!l && el.getAttribute('aria-labelledby')) {
      l = T(el.getAttribute('aria-labelledby').split(/\s+/).map(i => { const e = document.getElementById(i); return e ? e.textContent : ''; }).join(' '));
    }
    if (!l && el.labels && el.labels.length) l = T(el.labels[0].textContent);
    if (!l && /^(INPUT|TEXTAREA|SELECT)$/.test(tag)) {
      if (/^(submit|button|reset)$/i.test(el.type)) l = el.value || '';
      if (!l) { const cl = el.closest('label'); if (cl) l = T(cl.textContent); }
      if (!l) l = el.placeholder || el.title || '';
      if (!l) { const p = el.previousElementSibling; if (p && /^(LABEL|SPAN|DIV|P)$/.test(p.tagName)) l = T(p.textContent); }
      if (!l) l = el.name || el.id || '';
    }
    if (!l) l = T(el.innerText || el.textContent);
    if (!l) { const im = el.querySelector('img[alt],svg title'); if (im) l = T(im.getAttribute('alt') || im.textContent); }
    if (!l) l = el.title || el.getAttribute('alt') || el.getAttribute('data-tooltip') || '';
    return T(l).slice(0, 80);
  }
  const looksGen = s => /\d{4,}|:|^[a-f0-9]{8,}$|^(ember|react|radix|mui|headlessui)/i.test(s);
  const esc = s => (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/[^\w-]/g, '\\$&');
  const uniq = s => { try { return document.querySelectorAll(s).length === 1; } catch (e) { return false; } };
  function selectorFor(el) {
    const tag = el.tagName.toLowerCase();
    const inShadow = el.getRootNode() !== document;
    const tries = [];
    if (el.id && !looksGen(el.id)) tries.push('#' + esc(el.id));
    for (const a of ['data-testid', 'data-test', 'data-qa', 'data-cy']) if (el.getAttribute(a)) tries.push('[' + a + '="' + el.getAttribute(a) + '"]');
    if (el.getAttribute('name')) {
      const n = tag + '[name="' + el.getAttribute('name') + '"]';
      tries.push(n);
      if (/^(radio|checkbox)$/.test(el.type) && el.value) tries.push(n + '[value="' + el.value + '"]');
    }
    if (el.getAttribute('aria-label')) tries.push(tag + '[aria-label="' + el.getAttribute('aria-label').replace(/"/g, '\\"') + '"]');
    if (el.getAttribute('placeholder')) tries.push(tag + '[placeholder="' + el.getAttribute('placeholder').replace(/"/g, '\\"') + '"]');
    if (tag === 'a' && el.getAttribute('href') && el.getAttribute('href').length < 80) tries.push('a[href="' + el.getAttribute('href') + '"]');
    if (!inShadow) for (const s of tries) if (uniq(s)) return s;
    let path = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.documentElement) {
      const par = cur.parentElement || (cur.getRootNode() instanceof ShadowRoot ? null : null);
      let part = cur.tagName.toLowerCase();
      if (cur.id && !looksGen(cur.id)) { path.unshift('#' + esc(cur.id)); break; }
      if (par) {
        const sib = Array.from(par.children).filter(c => c.tagName === cur.tagName);
        if (sib.length > 1) part += ':nth-of-type(' + (sib.indexOf(cur) + 1) + ')';
      }
      path.unshift(part);
      if (!par) { const host = cur.getRootNode().host; if (host) { cur = host; path.unshift(cur.tagName.toLowerCase()); const h = cur.parentElement; cur = h || null; if (!h) break; continue; } break; }
      cur = par;
      if (!inShadow && path.length >= 5 && uniq(path.join(' > '))) break;
    }
    return path.join(' > ');
  }

  function collect(opts) {
    const vh = window.innerHeight;
    const out = [];
    for (const el of allElements(document)) {
      let ok = el.matches(INT);
      let r = null;
      if (!ok) {
        if (!/^(DIV|SPAN|LI|IMG|SVG|TD|P|H[1-6])$/i.test(el.tagName)) continue;
        r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8 || r.width > 900) continue;
        if (getComputedStyle(el).cursor !== 'pointer') continue;
        if (el.parentElement && el.parentElement.closest(INT + ',[style*="cursor: pointer"]')) continue;
        if (el.querySelector(INT)) continue;
        ok = true;
      }
      r = r || el.getBoundingClientRect();
      let vis = isVisible(el, r);
      if (!vis && /^(checkbox|radio)$/.test(el.type || '') && el.labels && el.labels[0]) vis = isVisible(el.labels[0]);
      if (!vis) continue;
      if (!opts.all && (r.bottom < -vh || r.top > vh * 2)) continue;
      out.push({ el, r });
    }
    return out;
  }

  function describe(el, id) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    const d = { id, tag, label: labelOf(el), sel: selectorFor(el) };
    if (type) d.type = type;
    const role = el.getAttribute('role');
    if (role) d.role = role;
    if (/^(input|textarea|select)$/.test(tag)) {
      if (type === 'password') d.val = el.value ? '\u2022'.repeat(Math.min(el.value.length, 12)) : '';
      else if (type === 'checkbox' || type === 'radio') d.checked = !!el.checked;
      else d.val = String(el.value || '').slice(0, 60);
      if (el.getAttribute('placeholder')) d.ph = el.getAttribute('placeholder').slice(0, 40);
      if (el.required || el.getAttribute('aria-required') === 'true') d.req = true;
      if (tag === 'select') {
        d.opts = Array.from(el.options).slice(0, 15).map(o => T(o.text).slice(0, 30));
        d.val = el.selectedIndex >= 0 ? T(el.options[el.selectedIndex].text).slice(0, 30) : '';
      }
      if (el.getAttribute('autocomplete')) d.ac = el.getAttribute('autocomplete');
    } else if (el.isContentEditable) {
      d.val = T(el.innerText).slice(0, 60);
      d.editable = true;
    } else if (role === 'checkbox' || role === 'switch' || role === 'radio') {
      d.checked = el.getAttribute('aria-checked') === 'true';
    }
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') d.disabled = true;
    if (tag === 'a' && el.getAttribute('href')) d.href = el.getAttribute('href').slice(0, 70);
    if (el.getRootNode() !== document) d.shadow = true;
    if (el.getAttribute('aria-expanded')) d.expanded = el.getAttribute('aria-expanded') === 'true';
    if (/^(input|textarea|select)$/.test(tag) && el.validationMessage && el.value) d.err = el.validationMessage.slice(0, 60);
    return d;
  }

  function flagsNow() {
    const f = [];
    let cap = false;
    for (const fr of document.querySelectorAll('iframe')) {
      const r = fr.getBoundingClientRect();
      if (CAPTCHA_SRC.test((fr.src || '') + (fr.title || '')) && r.width >= 40 && r.height >= 30 && isVisible(fr, r)) cap = true;
    }
    for (const e of document.querySelectorAll('.g-recaptcha,.h-captcha,.cf-turnstile,[data-sitekey]')) if (isVisible(e)) cap = true;
    if (cap) f.push('captcha-widget');
    const body = (document.body && document.body.innerText || '').slice(0, 4000);
    if (BOT_TEXT.test(body)) f.push('bot-check-text');
    for (const i of document.querySelectorAll('input')) {
      if (!isVisible(i)) continue;
      const s = (i.getAttribute('autocomplete') || '') + ' ' + (i.placeholder || '') + ' ' + (i.name || '') + ' ' + (i.id || '') + ' ' + labelOf(i);
      if (/one-time-code/.test(s) || OTP_RE.test(s)) { f.push('otp-field'); break; }
    }
    if (Array.from(document.querySelectorAll('input[type=password]')).some(i => isVisible(i))) f.push('password-field');
    const nf = document.querySelectorAll('iframe').length;
    if (nf) f.push('iframes:' + nf);
    return f;
  }

  A.snapshot = (opts) => {
    opts = Object.assign({ maxElements: 120, textChars: 2500, all: false }, opts || {});
    A.map = new Map();
    const items = collect(opts);
    items.sort((a, b) => (Math.round(a.r.top / 14) - Math.round(b.r.top / 14)) || (a.r.left - b.r.left));
    const truncated = items.length > opts.maxElements;
    const els = [];
    items.slice(0, opts.maxElements).forEach((it, i) => {
      const id = i + 1;
      A.map.set(id, it.el);
      els.push(describe(it.el, id));
    });
    const vh = window.innerHeight;
    const docH = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
    const text = T(document.body ? document.body.innerText : '').slice(0, opts.textChars);
    const snap = { url: location.href, title: document.title, y: Math.round(window.scrollY), vh, docH, flags: flagsNow(), elements: els, truncated, text };
    snap.render = A.render(snap);
    return snap;
  };

  A.render = s => {
    const lines = [];
    lines.push('URL: ' + s.url + ' | Title: ' + s.title);
    lines.push('Scroll: ' + s.y + '/' + Math.max(0, s.docH - s.vh) + ' (viewport ' + s.vh + 'px)' + (s.y + s.vh < s.docH - 20 ? ' [more below]' : '') + (s.y > 20 ? ' [more above]' : ''));
    if (s.flags.length) lines.push('FLAGS: ' + s.flags.join(', '));
    lines.push('ELEMENTS' + (s.truncated ? ' (truncated, scroll for more)' : '') + ':');
    for (const e of s.elements) {
      let l = '[' + e.id + '] ' + e.tag + (e.type ? '(' + e.type + ')' : '') + (e.role ? '{' + e.role + '}' : '') + ' "' + e.label + '"';
      if (e.ph && e.ph !== e.label) l += ' ph="' + e.ph + '"';
      if (e.val !== undefined && e.val !== '') l += ' val="' + e.val + '"';
      if (e.checked !== undefined) l += e.checked ? ' [checked]' : ' [unchecked]';
      if (e.opts) l += ' opts=[' + e.opts.join(' | ') + ']';
      if (e.req) l += ' *required';
      if (e.disabled) l += ' (disabled)';
      if (e.expanded !== undefined) l += e.expanded ? ' (expanded)' : ' (collapsed)';
      if (e.href) l += ' -> ' + e.href;
      if (e.err) l += ' !' + e.err;
      lines.push(l);
    }
    lines.push('PAGE TEXT: ' + s.text);
    return lines.join('\n');
  };

  A.q = sel => {
    try {
      const all = document.querySelectorAll(sel);
      for (const e of all) if (isVisible(e)) return e;
      if (all.length) return all[0];
    } catch (e) { return null; }
    for (const r of shadowRoots()) { try { const e = r.querySelector(sel); if (e) return e; } catch (x) {} }
    const last = String(sel).split(/\s*>\s*|\s+/).pop();
    if (last && last !== sel) for (const r of shadowRoots()) { try { const e = r.querySelector(last); if (e) return e; } catch (x) {} }
    return null;
  };

  function byText(txt) {
    const want = T(txt).toLowerCase();
    if (!want) return null;
    const items = collect({ all: true });
    let best = null;
    for (const it of items) {
      const l = labelOf(it.el).toLowerCase();
      if (l === want) return it.el;
      if (!best && l.includes(want)) best = it.el;
    }
    return best;
  }

  function resolve(t) {
    if (t.id != null && t.id !== '') {
      const el = A.map.get(Number(t.id));
      if (!el) throw new Error('Element [' + t.id + '] not found - page changed, use the latest snapshot ids');
      if (!el.isConnected) throw new Error('Element [' + t.id + '] is stale (page re-rendered) - use the latest snapshot ids');
      return el;
    }
    let el = null;
    if (t.sel) el = A.q(t.sel);
    if (!el && t.txt) el = byText(t.txt);
    if (!el) throw new Error('Element not found: ' + (t.sel || t.txt || '?'));
    return el;
  }

  A.settle = (maxMs, quiet) => new Promise(res => {
    maxMs = maxMs || 2500; quiet = quiet || 300;
    let timer = null;
    const t0 = Date.now();
    const done = () => { obs.disconnect(); res(); };
    const obs = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(done, quiet); if (Date.now() - t0 > maxMs) done(); });
    obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
    timer = setTimeout(done, quiet);
    setTimeout(done, maxMs);
  });

  const mouse = (el, type, o) => {
    const Ctor = /^pointer/.test(type) && window.PointerEvent ? PointerEvent : MouseEvent;
    el.dispatchEvent(new Ctor(type, o));
  };
  function fireClick(el) {
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, pointerId: 1, isPrimary: true };
    ['pointerover', 'mouseover', 'pointerenter', 'mouseenter', 'pointerdown', 'mousedown'].forEach(t => mouse(el, t, o));
    if (el.focus) el.focus({ preventScroll: true });
    ['pointerup', 'mouseup'].forEach(t => mouse(el, t, o));
    el.click();
  }
  function submitFrom(el) {
    const form = el.form || el.closest('form');
    if (form) {
      if (form.requestSubmit) { form.requestSubmit(); return 'form.requestSubmit'; }
      form.submit();
      return 'form.submit';
    }
    const o = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    el.dispatchEvent(new KeyboardEvent('keydown', o));
    el.dispatchEvent(new KeyboardEvent('keypress', o));
    el.dispatchEvent(new KeyboardEvent('keyup', o));
    return 'enter-key';
  }
  function setText(el, text, clear) {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    el.focus({ preventScroll: true });
    if (el.isContentEditable) {
      if (clear) document.execCommand('selectAll', false, null);
      if (!document.execCommand('insertText', false, text)) el.textContent = (clear ? '' : el.textContent) + text;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      return T(el.innerText);
    }
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    const next = clear ? text : el.value + text;
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    setter.call(el, next);
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    el.dispatchEvent(new KeyboardEvent('keyup', { key: 'a', bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return el.value;
  }

  const desc = el => { const l = labelOf(el); return el.tagName.toLowerCase() + (l ? ' "' + l + '"' : ''); };

  A.act = async (a) => {
    try {
      const k = a.a || a.action;
      switch (k) {
        case 'click': {
          const el = resolve(a);
          if (el.disabled) throw new Error('Element is disabled: ' + desc(el));
          fireClick(el);
          await A.settle();
          return { ok: true, msg: 'clicked ' + desc(el) };
        }
        case 'type': {
          const el = resolve(a);
          if (el.disabled || el.readOnly) throw new Error('Field is disabled/readonly: ' + desc(el));
          const got = setText(el, String(a.text == null ? '' : a.text), a.clear !== false);
          let extra = '';
          if (a.submit) { await sleep(120); extra = ' + submit(' + submitFrom(el) + ')'; }
          await A.settle();
          const isPw = el.type === 'password';
          if (!isPw && !el.isContentEditable && String(got) !== String(a.clear === false ? el.value : a.text)) return { ok: true, msg: 'typed into ' + desc(el) + extra + ' (WARNING: field value differs: "' + String(got).slice(0, 40) + '")' };
          return { ok: true, msg: 'typed into ' + desc(el) + extra };
        }
        case 'select': {
          const el = resolve(a);
          if (el.tagName !== 'SELECT') throw new Error('Not a <select>: ' + desc(el) + ' - click it and click the option instead');
          const want = T(a.value != null ? a.value : a.text).toLowerCase();
          const opts = Array.from(el.options);
          let o = opts.find(x => x.value.toLowerCase() === want || T(x.text).toLowerCase() === want) || opts.find(x => T(x.text).toLowerCase().includes(want));
          if (!o) throw new Error('Option not found: "' + want + '". Options: ' + opts.slice(0, 15).map(x => T(x.text)).join(' | '));
          el.focus({ preventScroll: true });
          el.value = o.value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          await A.settle();
          return { ok: true, msg: 'selected "' + T(o.text) + '" in ' + desc(el) };
        }
        case 'check': {
          const el = resolve(a);
          const want = a.checked !== false;
          const cur = el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.getAttribute('aria-checked') === 'true';
          if (cur !== want) {
            fireClick(el);
            await A.settle(800, 150);
            const now = el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.getAttribute('aria-checked') === 'true';
            if (now !== want && el.labels && el.labels[0]) { fireClick(el.labels[0]); await A.settle(800, 150); }
          }
          const fin = el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.getAttribute('aria-checked') === 'true';
          if (fin !== want) throw new Error('Could not set checked=' + want + ' on ' + desc(el));
          return { ok: true, msg: (want ? 'checked ' : 'unchecked ') + desc(el) };
        }
        case 'press': {
          const key = String(a.key || 'Enter');
          const el = (a.id != null || a.sel || a.txt) ? resolve(a) : (document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body);
          if (el.focus) el.focus({ preventScroll: true });
          const codes = { Enter: 13, Tab: 9, Escape: 27, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, Backspace: 8, ' ': 32 };
          const o = { key, code: key.length === 1 ? 'Key' + key.toUpperCase() : key, keyCode: codes[key] || key.charCodeAt(0), which: codes[key] || key.charCodeAt(0), bubbles: true, cancelable: true };
          const dn = el.dispatchEvent(new KeyboardEvent('keydown', o));
          el.dispatchEvent(new KeyboardEvent('keypress', o));
          el.dispatchEvent(new KeyboardEvent('keyup', o));
          if (dn && key === 'Enter' && /^(INPUT|SELECT)$/.test(el.tagName) && (el.form || el.closest('form'))) submitFrom(el);
          if (dn && key === 'Tab') {
            const f = Array.from(document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])')).filter(x => !x.disabled && isVisible(x));
            const n = f[f.indexOf(el) + (a.shift ? -1 : 1)];
            if (n) n.focus();
          }
          await A.settle(1500, 200);
          return { ok: true, msg: 'pressed ' + key };
        }
        case 'scroll': {
          const dir = a.dir || 'down';
          const target = (a.id != null || a.sel) ? resolve(a) : null;
          const host = target || window;
          const vh = target ? target.clientHeight : window.innerHeight;
          const amt = Number(a.amount) || Math.round(vh * 0.8);
          const before = target ? target.scrollTop : window.scrollY;
          if (dir === 'top') host.scrollTo({ top: 0, behavior: 'instant' });
          else if (dir === 'bottom') host.scrollTo({ top: 1e9, behavior: 'instant' });
          else host.scrollBy({ top: dir === 'up' ? -amt : amt, behavior: 'instant' });
          await sleep(150);
          await A.settle(1200, 200);
          const after = target ? target.scrollTop : window.scrollY;
          return { ok: true, msg: 'scrolled ' + dir + ' (' + Math.round(before) + ' -> ' + Math.round(after) + ')' + (before === after ? ' [no movement: at edge]' : '') };
        }
        case 'hover': {
          const el = resolve(a);
          el.scrollIntoView({ block: 'center', behavior: 'instant' });
          const r = el.getBoundingClientRect();
          const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
          ['pointerover', 'mouseover', 'pointerenter', 'mouseenter', 'pointermove', 'mousemove'].forEach(t => mouse(el, t, o));
          await A.settle(800, 200);
          return { ok: true, msg: 'hovered ' + desc(el) };
        }
        case 'extract': {
          let out;
          if (a.list) out = Array.from(document.querySelectorAll(a.list)).slice(0, 60).map(e => T(a.attr ? e.getAttribute(a.attr) : e.innerText)).filter(Boolean);
          else if (a.id != null || a.sel || a.txt) { const el = resolve(a); out = a.attr ? el.getAttribute(a.attr) : T(el.innerText || el.value || el.textContent); }
          else if (a.what === 'links') out = Array.from(document.querySelectorAll('a[href]')).slice(0, 80).map(e => T(e.innerText).slice(0, 60) + ' -> ' + e.href);
          else out = T(document.body.innerText);
          const s = typeof out === 'string' ? out.slice(0, 4000) : out;
          return { ok: true, msg: 'extracted', data: s };
        }
        case 'wait_for': {
          const end = Date.now() + (Number(a.timeout) || 8000);
          while (Date.now() < end) {
            const hasText = a.text ? T(document.body.innerText).toLowerCase().includes(String(a.text).toLowerCase()) : null;
            const hasSel = a.selector ? !!A.q(a.selector) : null;
            const ok = (hasText === null || hasText) && (hasSel === null || hasSel);
            if (a.gone ? !ok : ok) return { ok: true, msg: 'condition met' };
            await sleep(150);
          }
          throw new Error('wait_for timed out');
        }
        case 'locate': {
          const el = resolve(a);
          el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
          await sleep(60);
          const r = el.getBoundingClientRect();
          const x = r.left + r.width / 2, y = r.top + r.height / 2;
          let top = document.elementFromPoint(x, y);
          while (top && top.shadowRoot && el.getRootNode() === top.shadowRoot) { const inner = top.shadowRoot.elementFromPoint(x, y); if (!inner || inner === top) break; top = inner; }
          const lab = el.labels ? Array.from(el.labels) : [];
          const hit = top && (top === el || el.contains(top) || top.contains(el) || lab.some(l => l.contains(top)) || (el.getRootNode() !== document && el.getRootNode().host === top));
          return { ok: true, x, y, covered: !hit || r.width < 4 || r.height < 4, blocker: !hit && top ? desc(top) : '', disabled: !!el.disabled, desc: desc(el) };
        }
        case 'focus': {
          const el = resolve(a);
          el.scrollIntoView({ block: 'center', behavior: 'instant' });
          el.focus({ preventScroll: true });
          if (/^(INPUT|TEXTAREA)$/.test(el.tagName) && !/^(checkbox|radio|file)$/.test(el.type)) {
            try { if (a.noselect) { const n = (el.value || '').length; el.setSelectionRange(n, n); } else el.select(); } catch (e) {}
          } else if (el.isContentEditable) { if (!a.noselect) document.execCommand('selectAll', false, null); }
          return { ok: document.activeElement === el || el.contains(document.activeElement) || el.getRootNode() !== document, msg: 'focused ' + desc(el), desc: desc(el) };
        }
        case 'clear': {
          const el = resolve(a);
          if (el.isContentEditable) document.execCommand('delete', false, null);
          else if (/^(INPUT|TEXTAREA)$/.test(el.tagName)) {
            const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
            Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, '');
            el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }));
          }
          return { ok: true };
        }
        case 'commit': {
          const el = resolve(a);
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return { ok: true, value: el.isContentEditable ? T(el.innerText) : String(el.value || ''), isPw: el.type === 'password' };
        }
        case 'mark': {
          const el = resolve(a);
          document.querySelectorAll('[data-wa-target]').forEach(e => e.removeAttribute('data-wa-target'));
          el.setAttribute('data-wa-target', '1');
          return { ok: true };
        }
        case 'settle': await A.settle(a.max || 1500, 250); return { ok: true, msg: 'settled' };
        case 'page_info': {
          const q = (s, n) => Array.from(document.querySelectorAll(s)).slice(0, n);
          const fw = [];
          if (document.querySelector('#__next')) fw.push('Next.js');
          if (document.querySelector('#__nuxt')) fw.push('Nuxt');
          if (document.querySelector('[data-reactroot],#root[data-reactroot]')) fw.push('React');
          if (document.querySelector('[ng-version]')) fw.push('Angular');
          if (document.querySelector('[data-v-app],[data-server-rendered]')) fw.push('Vue');
          if (document.querySelector('script[src*="wp-content"],script[src*="wp-includes"]')) fw.push('WordPress');
          const gen = document.querySelector('meta[name=generator]');
          if (gen) fw.push('generator=' + gen.content);
          const data = {
            url: location.href, title: document.title, frameworks: fw,
            forms: Array.from(document.forms).slice(0, 10).map(f => ({ id: f.id, action: f.getAttribute('action'), method: f.method, fields: Array.from(f.elements).filter(e => e.name || e.id).slice(0, 25).map(e => e.tagName.toLowerCase() + (e.type ? '(' + e.type + ')' : '') + ':' + (e.name || e.id)) })),
            headings: q('h1,h2,h3', 12).map(h => T(h.innerText).slice(0, 80)),
            scripts: Array.from(document.scripts).slice(0, 40).map(s => s.src || 'inline:' + T(s.textContent).slice(0, 100)),
            meta: q('meta[name],meta[property]', 20).map(m => (m.getAttribute('name') || m.getAttribute('property')) + '=' + String(m.content || '').slice(0, 80)),
            iframes: q('iframe', 15).map(f => f.src || '(srcdoc)'),
            counts: { links: document.links.length, images: document.images.length, buttons: document.querySelectorAll('button').length, inputs: document.querySelectorAll('input,select,textarea').length },
            storage: { local: Object.keys(localStorage).slice(0, 30), session: Object.keys(sessionStorage).slice(0, 30), cookies: document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(Boolean).slice(0, 30) },
            api: performance.getEntriesByType('resource').filter(e => /fetch|xmlhttprequest/.test(e.initiatorType)).slice(-25).map(e => e.name.slice(0, 140))
          };
          return { ok: true, msg: 'page_info', data };
        }
        case 'get_source': {
          const root = (a.id != null || a.sel) ? resolve(a) : document.documentElement;
          let html;
          if (a.scripts) html = Array.from(document.scripts).filter(s => !s.src).map((s, i) => '/* inline script ' + (i + 1) + ' */\n' + s.textContent).join('\n\n');
          else {
            const c = root.cloneNode(true);
            if (a.strip !== false) c.querySelectorAll('script,style,svg,noscript,link[rel=stylesheet]').forEach(n => n.remove());
            html = c.outerHTML.replace(/\s+/g, ' ');
          }
          const max = Number(a.max) || 12000;
          return { ok: true, msg: 'source ' + html.length + ' chars' + (html.length > max ? ' (truncated to ' + max + ')' : ''), data: html.slice(0, max) };
        }
        case 'snapshot': return { ok: true, snap: A.snapshot(a.opts) };
        default: throw new Error('Unknown action: ' + k);
      }
    } catch (e) {
      return { ok: false, msg: String(e && e.message || e) };
    }
  };
})();
