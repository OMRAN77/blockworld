// The languages of the game. The game is written in Arabic; this file shows it in another language without touching the
// code that writes the texts: whatever Arabic text reaches the page (text, aria-label, title, placeholder, prompt) is
// looked up in shared/lang/<key>.js and replaced before it is painted. Choosing Arabic puts the original texts back.
//
//   a new language = one more line in LIST + shared/lang/<key>.js with the same keys as shared/lang/en.js
//   a new text     = one more line in every shared/lang/<key>.js (tests/lang.test.cjs names the texts that are missing)
//   player's words = put translate="no" on the element (chat lines, players' names)
//
// A classic script, first in the <head> of every page, so that a page never shows a flash of the other language.
(() => {
  if (window.__BW_LANG) return;
  const KEY = 'bw-lang';
  const LIST = [{ key: 'ar', name: 'العربية', dir: 'rtl' }, { key: 'en', name: 'English', dir: 'ltr' }];
  const AR = /[\u0621-\u064a]/, ATTRS = ['aria-label', 'title', 'placeholder'];
  const self = document.currentScript, BASE = self && self.src ? self.src : '';
  const dicts = {};
  let cur = 'ar', book = null, cache = new Map();
  const misses = new Set();
  try { const k = window.localStorage.getItem(KEY); if (LIST.some((l) => l.key === k)) cur = k; } catch (e) { /* storage may be closed: Arabic */ }

  // ---- text -> text
  const words = (s) => s.replace(/\s+/g, ' ').trim();
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /** «{}» in a key is a part that changes (a number, a name, another text). */
  function compile(dict) {
    const exact = new Map(), shapes = [];
    for (const k of Object.keys(dict)) {
      const parts = k.split('{}');
      if (parts.length === 1) { exact.set(k, dict[k]); continue; }
      shapes.push({ re: new RegExp('^' + parts.map(esc).join('(.*?)') + '$'), out: dict[k].split('{}'), size: parts.join('').length });
    }
    shapes.sort((a, b) => b.size - a.size);
    return { exact, shapes };
  }
  const JOINS = [' · ', '؛ ', '، ', ' — ', ' + ', ': ', ' و '];
  const LATIN = { ' · ': ' · ', '؛ ': '; ', '، ': ', ', ' و ': ' and ' };
  const latin = (s) => s.replace(/،/g, ',').replace(/؛/g, ';').replace(/؟/g, '?').replace(/[«»]/g, '"');
  function find(s, deep) {
    if (!AR.test(s)) return latin(s);
    const hit = book.exact.get(s); if (hit !== undefined) return hit;
    if (deep > 5) return s;
    let best = null;
    for (const sh of book.shapes) {
      const m = sh.re.exec(s); if (!m) continue;
      let out = sh.out[0], whole = true;
      for (let i = 1; i < sh.out.length; i++) { const p = put(m[i], deep + 1); if (AR.test(p)) whole = false; out += p + sh.out[i]; }
      if (whole) return out;
      if (best === null) best = out;                       // a name the player wrote stays as it is
    }
    // a number or a sign before or after: «4 خشب», «✓ …»; first the signs of a list, then anything that is not Arabic
    for (const re of [/^([\d\s×+·✓✕.,:!…-]*)([\s\S]*?)([\d\s×+·✓✕.,:!…-]*)$/, /^([^\u0600-\u06ff]*)([\s\S]*?)([^\u0600-\u06ff]*)$/]) {
      const m = re.exec(s); if (!m || !(m[1] || m[3])) continue;
      const mid = find(m[2], deep + 1); if (!AR.test(mid)) return latin(m[1]) + mid + latin(m[3]);
    }
    // two known texts one after the other
    for (let i = s.lastIndexOf(' '); i > 0; i = s.lastIndexOf(' ', i - 1)) {
      const a = book.exact.get(s.slice(0, i)); if (a === undefined) continue;
      const b = put(s.slice(i + 1), deep + 1); if (!AR.test(b)) return a + ' ' + b;
    }
    // sentences, each with its own full stop
    const said = s.replace(/([.!؟…]) /g, '$1\u0002').split('\u0002');
    if (said.length > 1) { const out = said.map((p) => put(p, deep + 1)).join(' '); if (!AR.test(out)) return out; if (out !== s) best = best === null ? out : best; }
    for (const j of JOINS) {
      if (!s.includes(j)) continue;
      const out = s.split(j).map((p) => put(p, deep + 1)).join(LATIN[j] || j);
      if (!AR.test(out)) return out;
      if (best === null && out !== s) best = out;
    }
    return best === null ? s : best;
  }
  function put(s, deep) {
    const core = words(s); if (!core) return s;
    return (/^\s/.test(s) ? ' ' : '') + find(core, deep) + (/\s$/.test(s) ? ' ' : '');
  }
  /** The text in the chosen language (Arabic: as it is). */
  function t(s) {
    if (!book || typeof s !== 'string' || !AR.test(s)) return s;
    let out = cache.get(s);
    if (out === undefined) {
      out = put(s, 0);
      if (cache.size > 6000) cache.clear();
      cache.set(s, out);
      if (AR.test(out) && misses.size < 500) misses.add(words(s));
    }
    return out;
  }

  // ---- the page
  const texts = new WeakMap(), attrs = new WeakMap();      // what was written in Arabic, and what is shown instead
  const SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1 };
  const own = (el) => !!(el && el.closest && el.closest('[translate="no"]'));
  function text(n) {
    const v = n.data, was = texts.get(n);
    if (was && was.out === v) return;
    if (!AR.test(v) || !n.parentNode || SKIP[n.parentNode.nodeName] || own(n.parentNode)) return;
    const out = t(v);
    if (out !== v) { texts.set(n, { src: v, out }); n.data = out; }
  }
  function attr(el, a) {
    const v = el.getAttribute(a); if (!v || !AR.test(v) || own(el)) return;
    let m = attrs.get(el); if (m && m[a] && m[a].out === v) return;
    const out = t(v); if (out === v) return;
    if (!m) attrs.set(el, m = {});
    m[a] = { src: v, out }; el.setAttribute(a, out);
  }
  function each(root, onText, onEl) {
    if (root.nodeType === 3) { onText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 1) onEl(root);
    const w = document.createTreeWalker(root, 5);           // elements and texts
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeType === 3) onText(n); else onEl(n);
  }
  const show = (root) => each(root, text, (el) => { for (const a of ATTRS) if (el.hasAttribute(a)) attr(el, a); });
  const back = () => each(document, (n) => { const w = texts.get(n); if (w && w.out === n.data) n.data = w.src; texts.delete(n); },
    (el) => { const m = attrs.get(el); if (m) { for (const a of Object.keys(m)) if (el.getAttribute(a) === m[a].out) el.setAttribute(a, m[a].src); attrs.delete(el); } });

  let eye = null;
  function watch(on) {
    if (eye) { eye.disconnect(); eye = null; }
    if (!on) return;
    eye = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') text(m.target);
        else if (m.type === 'attributes') attr(m.target, m.attributeName);
        else for (const n of m.addedNodes) show(n);
      }
    });
    eye.observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  // The pages are laid out for Arabic; a language written from the left turns them round, and these few places name a side.
  const CSS = `html[dir="ltr"] * { direction: ltr !important; }
html[dir="ltr"] :is(#netPanel ul, #netPanel details, #bwScan details, #playPanel ul, #playPanel .cards, #bag .rec, #bwSwitch .card) { text-align: left !important; }
html[dir="ltr"] #chatLog div b { margin: 0 6px 0 0; }
html[dir="ltr"] .lb-qback svg { transform: scaleX(-1); }
html[lang="en"] #bwVoyage .isl.here b::after { content: ' · you are here' !important; }`;
  function dress() {
    const l = LIST.find((q) => q.key === cur), h = document.documentElement;
    h.lang = l.key; h.dir = l.dir;
    if (cur !== 'ar' && !document.getElementById('bwLangCss')) { const s = document.createElement('style'); s.id = 'bwLangCss'; s.textContent = CSS; document.head.appendChild(s); }
  }
  function use() {
    cache = new Map(); misses.clear();
    book = cur === 'ar' ? null : dicts[cur] ? (dicts[cur].book || (dicts[cur].book = compile(dicts[cur].dict))) : null;
    dress();
    if (book) { show(document); watch(true); }
  }
  const src = (k) => (BASE ? new URL('lang/' + k + '.js', BASE).href : 'shared/lang/' + k + '.js');
  const fetchBook = (k) => (k === 'ar' || dicts[k] ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src(k); s.onload = () => (dicts[k] ? ok() : no(new Error('empty'))); s.onerror = () => { s.remove(); no(new Error('not reached')); };
    document.head.appendChild(s);
  }));
  /** Change the language now, everywhere on the page, and keep it for the next visits. Resolves false if it could not be fetched. */
  async function set(k) {
    if (!LIST.some((l) => l.key === k)) return false;
    try { await fetchBook(k); } catch (e) { return false; }
    watch(false); if (book) back();
    cur = k;
    try { window.localStorage.setItem(KEY, k); } catch (e) { /* not kept: used now only */ }
    use();
    window.dispatchEvent(new CustomEvent('bw-lang', { detail: { lang: k } }));
    return true;
  }
  window.__BW_LANG = {
    list: LIST, t, set, misses,
    get cur() { return cur; }, get name() { return LIST.find((l) => l.key === cur).name; },
    next() { return LIST[(LIST.findIndex((l) => l.key === cur) + 1) % LIST.length].key; },
    add(k, dict) { dicts[k] = { dict }; if (k === cur && !book) use(); },
  };
  for (const f of ['prompt', 'confirm', 'alert']) { const was = window[f]; if (typeof was === 'function') window[f] = (m, ...rest) => was.call(window, t(m), ...rest); }
  // the book comes with the page itself, before anything is drawn
  if (cur !== 'ar') { dress(); if (document.readyState === 'loading') document.write('<script src="' + src(cur) + '"><\/script>'); else fetchBook(cur).catch(() => { /* Arabic until the next visit */ }); }
})();
