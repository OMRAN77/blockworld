// «Get 6»: لعبة لوحة لاعبين على فكرة Connect6 (قواعد عامّة)، بسيّارات قطعًا وشخصيّات بقدرات. منطق اللعبة كله هني بلا رسم.
// القواعد: لوحة ١٩×١٩؛ الأسود يبدأ بحجر واحد بس، وبعدها كل دور حجرين؛ ستّة أو أكثر ورا بعض (أفقي، عمودي، قطري) تفوز.
// الإضافات (المالك ٢ ديسمبر): شخصيّات لها قدرة مرّة بالمباراة، عقبات (أقماع) تقطع الخطوط، مناطق تيربو تعطي حجرًا زيادة الدور الجاي،
// وحدّ أدوار ضدّ التعادل: إذا خلصت الأدوار يفوز صاحب أطول خطّ.
//
//   const g = newGame({ size, cones, turbo, maxTurns, chars: [a, b] });   play(g, x, y)   useAbility(g, ...)   aiMove(g)

export const N = 19, WIN = 6, EMPTY = 0, BLACK = 1, WHITE = 2, CONE = 3;
export const CHARS = [
  { id: 'speed', face: '⚡', ar: 'السريع', en: 'Speedy', what: ['ثلاث سيّارات في دور واحد (مرّة)', 'Three pieces in one turn (once)'] },
  { id: 'tow', face: '🪝', ar: 'السحّاب', en: 'Tow', what: ['يشيل سيّارة للخصم (مرّة)', 'Remove one rival piece (once)'] },
  { id: 'guard', face: '🚧', ar: 'الحارس', en: 'Guard', what: ['يحطّ قمعين يسكّرون خانات (مرّة)', 'Place two cones to block (once)'] },
  { id: 'pause', face: '⏸️', ar: 'الحكم', en: 'Referee', what: ['الخصم يحطّ سيّارة وحدة بس دوره الجاي (مرّة)', 'Rival places only one piece next turn (once)'] },
];
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
const rnd = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export function newGame({ size = N, cones = 0, turbo = 0, maxTurns = 0, chars = ['', ''], seed = 1 } = {}) {
  const g = { n: size, b: new Uint8Array(size * size), turbo: new Uint8Array(size * size), turn: BLACK, left: 1, moves: [], turns: 0, maxTurns, winner: 0, line: null, chars: { [BLACK]: chars[0] || '', [WHITE]: chars[1] || '' }, used: { [BLACK]: false, [WHITE]: false }, bonus: { [BLACK]: 0, [WHITE]: 0 }, short: { [BLACK]: false, [WHITE]: false }, pending: null };
  const R = rnd(seed), c = (size - 1) / 2;
  for (let k = 0; k < cones; k++) for (let t = 0; t < 50; t++) { const x = Math.floor(R() * size), y = Math.floor(R() * size); if (Math.abs(x - c) + Math.abs(y - c) > 2 && !g.b[y * size + x]) { g.b[y * size + x] = CONE; break; } }
  for (let k = 0; k < turbo; k++) for (let t = 0; t < 50; t++) { const x = Math.floor(R() * size), y = Math.floor(R() * size); if (!g.b[y * size + x] && !g.turbo[y * size + x]) { g.turbo[y * size + x] = 1; break; } }
  return g;
}
export const at = (g, x, y) => (x < 0 || y < 0 || x >= g.n || y >= g.n ? -1 : g.b[y * g.n + x]);
const other = (p) => (p === BLACK ? WHITE : BLACK);
/** أطول خطّ يمرّ بـ(x, y) للاعب p، وأطرافه. */
export function lineAt(g, x, y, p) {
  let best = { len: 0, cells: [] };
  for (const [dx, dy] of DIRS) {
    const cells = [[x, y]];
    for (let k = 1; at(g, x + dx * k, y + dy * k) === p; k++) cells.push([x + dx * k, y + dy * k]);
    for (let k = 1; at(g, x - dx * k, y - dy * k) === p; k++) cells.unshift([x - dx * k, y - dy * k]);
    if (cells.length > best.len) best = { len: cells.length, cells };
  }
  return best;
}
export function longest(g, p) { let m = 0; for (let y = 0; y < g.n; y++) for (let x = 0; x < g.n; x++) if (at(g, x, y) === p) m = Math.max(m, lineAt(g, x, y, p).len); return m; }
function endTurn(g) {
  const p = g.turn, q = other(p);
  g.turns++;
  g.turn = q;
  g.left = g.short[q] ? 1 : 2 + g.bonus[q]; g.short[q] = false; g.bonus[q] = 0;
  if (!g.b.includes(EMPTY)) { g.winner = -1; return; }          // اللوحة تعبّت: تعادل
  if (g.maxTurns && g.turns >= g.maxTurns * 2) { const a = longest(g, BLACK), b = longest(g, WHITE); g.winner = a > b ? BLACK : b > a ? WHITE : -1; g.byLimit = true; }
}
/** يحطّ اللاعب اللي دوره سيّارة في (x, y). يرجع true لو انقبلت. */
export function play(g, x, y) {
  if (g.winner || at(g, x, y) !== EMPTY) return false;
  if (g.pending) return applyPending(g, x, y);
  const p = g.turn, i = y * g.n + x;
  g.b[i] = p; g.moves.push({ p, x, y });
  if (g.turbo[i]) { g.turbo[i] = 0; g.bonus[p]++; }          // تيربو: حجر زيادة الدور الجاي
  const L = lineAt(g, x, y, p);
  if (L.len >= WIN) { g.winner = p; g.line = L.cells; return true; }
  if (--g.left <= 0) endTurn(g);
  return true;
}
/** قدرة الشخصيّة (مرّة بالمباراة). السريع والحكم فوريّة؛ السحّاب والحارس تنتظر نقرة على اللوحة. */
export function useAbility(g) {
  const p = g.turn, c = g.chars[p];
  if (g.winner || !c || g.used[p] || g.pending) return false;
  if (c === 'speed') { g.left++; }
  else if (c === 'pause') { g.short[other(p)] = true; }
  else if (c === 'tow') { if (!g.b.includes(other(p))) return false; g.pending = { kind: 'tow', left: 1 }; }
  else if (c === 'guard') { g.pending = { kind: 'guard', left: 2 }; }
  else return false;
  g.used[p] = true; g.moves.push({ p, ability: c });
  return true;
}
function applyPending(g, x, y) {
  const pd = g.pending, i = y * g.n + x;
  if (pd.kind === 'guard') { g.b[i] = CONE; g.moves.push({ p: g.turn, cone: true, x, y }); if (--pd.left <= 0) g.pending = null; return true; }
  return false;
}
/** السحّاب: نقرة على سيّارة الخصم تشيلها. */
export function tow(g, x, y) {
  if (!g.pending || g.pending.kind !== 'tow' || at(g, x, y) !== other(g.turn)) return false;
  g.b[y * g.n + x] = EMPTY; g.moves.push({ p: g.turn, tow: true, x, y }); g.pending = null; return true;
}

// ------------------------------------------------------------------ الكمبيوتر: نوافذ الستّة
// كل نافذة ٦ خانات ما فيها خصم ولا قمع: كل ما زادت سيّاراتي فيها زادت قيمتها. الحركة: فوز فوري إن أمكن، وإلّا سدّ تهديدات الخصم
// (نافذة فيها ٤ أو ٥ له)، وإلّا أعلى قيمة هجوم + دفاع.
const VAL = [0, 1, 6, 40, 400, 3000, 1e6];
function windows(g, fn) {
  for (let y = 0; y < g.n; y++) for (let x = 0; x < g.n; x++) for (const [dx, dy] of DIRS) {
    const ex = x + dx * (WIN - 1), ey = y + dy * (WIN - 1); if (ex < 0 || ey < 0 || ex >= g.n || ey >= g.n) continue;
    let b = 0, w = 0, blocked = false; const cells = [];
    for (let k = 0; k < WIN; k++) { const v = at(g, x + dx * k, y + dy * k); if (v === CONE) { blocked = true; break; } if (v === BLACK) b++; else if (v === WHITE) w++; else cells.push((y + dy * k) * g.n + x + dx * k); }
    if (!blocked) fn(b, w, cells);
  }
}
export function scoreCells(g, p) {
  const s = new Float64Array(g.n * g.n), q = other(p);
  windows(g, (b, w, cells) => {
    const mine = p === BLACK ? b : w, theirs = p === BLACK ? w : b;
    if (mine && theirs) return;
    const v = theirs ? VAL[theirs] * 1.1 : VAL[mine];          // الدفاع أثقل شوي
    for (const c of cells) s[c] += v;
  });
  void q;
  return s;
}
/** أفضل خانة للّاعب اللي دوره. */
export function aiMove(g) {
  if (g.winner) return null;
  const p = g.turn, q = other(p);
  if (!g.moves.some((m) => m.x != null)) { const c = (g.n - 1) >> 1; return at(g, c, c) === EMPTY ? [c, c] : null; }
  // فوز بالحجارة الباقية: نافذة لي ناقصها ≤ left
  let win = null; windows(g, (b, w, cells) => { const mine = p === BLACK ? b : w, theirs = p === BLACK ? w : b; if (!win && !theirs && cells.length && cells.length <= g.left && mine + cells.length >= WIN) win = cells[0]; });
  if (win != null) return [win % g.n, Math.floor(win / g.n)];
  // تهديد الخصم: نافذة له ناقصها خانة أو خانتين (يقدر يكمّلها دوره الجاي)
  let block = null, bestT = 0; windows(g, (b, w, cells) => { const theirs = q === BLACK ? b : w, mine = q === BLACK ? w : b; if (!mine && theirs >= 4 && theirs > bestT) { bestT = theirs; block = cells[0]; } });
  if (block != null) return [block % g.n, Math.floor(block / g.n)];
  const s = scoreCells(g, p); let best = -1, bi = -1;
  for (let i = 0; i < s.length; i++) if (g.b[i] === EMPTY && s[i] + (g.turbo[i] ? 25 : 0) > best) { best = s[i] + (g.turbo[i] ? 25 : 0); bi = i; }
  return bi < 0 ? null : [bi % g.n, Math.floor(bi / g.n)];
}
/** هل يستعمل الكمبيوتر قدرته الحين؟ (السحّاب يشيل من خطّ الخصم الخطير، الحارس يسدّ، السريع لمّا عنده نافذة ناقصها ثلاث) */
export function aiAbility(g) {
  const p = g.turn, c = g.chars[p]; if (!c || g.used[p] || g.pending || g.winner) return null;
  const q = other(p); let threat = 0; windows(g, (b, w) => { const t = q === BLACK ? b : w, m = q === BLACK ? w : b; if (!m) threat = Math.max(threat, t); });
  let mineBest = 0; windows(g, (b, w) => { const m = p === BLACK ? b : w, t = p === BLACK ? w : b; if (!t) mineBest = Math.max(mineBest, m); });
  if (c === 'speed' && mineBest >= 3 && g.left === 2) return 'use';
  if ((c === 'tow' || c === 'guard' || c === 'pause') && threat >= 4) return 'use';
  return null;
}
/** للسحّاب: أخطر سيّارة للخصم (في أكثر نوافذه امتلاءً). */
export function aiTowTarget(g) {
  const q = other(g.turn), s = new Float64Array(g.n * g.n);
  windows(g, (b, w) => { void b; void w; });
  for (let y = 0; y < g.n; y++) for (let x = 0; x < g.n; x++) if (at(g, x, y) === q) s[y * g.n + x] = lineAt(g, x, y, q).len * 10 + Math.random();
  let bi = -1, bv = -1; for (let i = 0; i < s.length; i++) if (s[i] > bv) { bv = s[i]; bi = i; }
  return bi < 0 ? null : [bi % g.n, Math.floor(bi / g.n)];
}
