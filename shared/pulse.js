// The pulse: what makes the machines work (shared/machines.js draws them and gives them hands). No page, no 3D: only
// which part is on. A part that gives a pulse lights every part and wire touching it; a wire carries it any distance,
// also one step up or down; whatever it reaches works.
//
//   const c = createCircuit({ doorAt(x, y, z) -> key | null });
//   (part.force = true: on without any pulse, for what the game itself runs)
//   c.add(x, y, z, id, yaw);   c.remove(x, y, z);   c.step(dt) -> { changed, rose, open, shut } | null (nothing happened)

export const M = {
  BUTTON: 116, LEVER: 117, LEVER_ON: 118, PLATE: 119, WIRE: 126, LAMP: 127, GATE: 129, GATE_OPEN: 135, JUMP: 136, LIFT: 137, SPIKES: 138,
  TICK1: 139, TICK2: 148, TICK4: 149, NOT: 152, AND: 153, MEM: 154, MEM_ON: 155, BELL: 156, SENSOR: 157, DART: 158, REAPER: 159,
};
export const isPart = (id) => PARTS.has(id);
const PARTS = new Set(Object.values(M));
/** The id a part is kept and dug as (an open gate is a gate). */
export const BASE = { [M.LEVER_ON]: M.LEVER, [M.GATE_OPEN]: M.GATE, [M.MEM_ON]: M.MEM, [M.TICK2]: M.TICK1, [M.TICK4]: M.TICK1 };
export const PERIOD = { [M.TICK1]: 1, [M.TICK2]: 2, [M.TICK4]: 4 };
export const PRESS = 3;                                       // seconds a button stays in: long enough to walk through a gate
export const DIRS = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];      // 0..3 turn clockwise seen from above; then up, down
export const keyOf = (x, y, z) => (y * 32768 + z) * 32768 + x;
/** Which of the four ways a heading looks. */
export const dirOf = (yaw) => { const x = -Math.sin(yaw), z = -Math.cos(yaw); return Math.abs(x) > Math.abs(z) ? (x > 0 ? 1 : 3) : z > 0 ? 2 : 0; };
export const yawOf = (dir) => [0, -Math.PI / 2, Math.PI, Math.PI / 2][dir];
/** These give their pulse out of the front only. */
export const AHEAD = new Set([M.NOT, M.AND, M.MEM, M.MEM_ON]);
/** Parts that lie against others of their own kind work together: a gate of many cells, a wide lift, a floor of spikes. */
const GROUP = { [M.GATE]: 1, [M.GATE_OPEN]: 1, [M.LIFT]: 2, [M.SPIKES]: 3 };

export function createCircuit({ doorAt = () => null } = {}) {
  const parts = new Map();
  let clock = 0, dirty = false, last = '', doors = new Set();
  const at = (x, y, z) => parts.get(keyOf(x, y, z));
  function add(x, y, z, id, yaw = 0) {
    const k = keyOf(x, y, z), was = parts.get(k);
    // the same part in another state (a lever thrown, a gate open) keeps what it was doing
    if (was && (BASE[was.id] || was.id) === (BASE[id] || id)) { if (was.id !== id || was.dir !== dirOf(yaw)) dirty = true; was.id = id; was.dir = dirOf(yaw); return was; }
    const p = { k, x, y, z, id, dir: dirOf(yaw), on: false, out: id === M.MEM_ON, hold: 0 };
    parts.set(k, p); dirty = true;
    return p;
  }
  function remove(x, y, z) { const had = parts.delete(keyOf(x, y, z)); if (had) dirty = true; return had; }
  /** Is this part giving a pulse? */
  function gives(p) {
    if (p.id === M.BUTTON || p.id === M.PLATE || p.id === M.SENSOR) return p.hold > 0;
    if (p.id === M.LEVER_ON) return true;
    if (PERIOD[p.id]) return clock % (2 * PERIOD[p.id]) < PERIOD[p.id];
    return AHEAD.has(p.id) && p.out;
  }
  /** Where a wire goes on: its six sides, and the wire one step up or down beside it. */
  function links(p) {
    const out = [];
    for (const [dx, dy, dz] of DIRS) {
      const q = at(p.x + dx, p.y + dy, p.z + dz);
      if (q && q.id === M.WIRE) out.push(q);
      if (!dy) for (const s of [1, -1]) { const u = at(p.x + dx, p.y + s, p.z + dz); if (u && u.id === M.WIRE) out.push(u); }
    }
    return out;
  }
  function flood(sources) {
    const lit = new Map(), next = new Set(), queue = [];      // lit: part -> the sides its pulse came in by
    const reach = (p, d) => {
      const [dx, dy, dz] = DIRS[d], x = p.x + dx, y = p.y + dy, z = p.z + dz, q = at(x, y, z);
      if (!q) { const door = doorAt(x, y, z); if (door !== null) next.add(door); return; }
      const side = d < 4 ? (d + 2) % 4 : 9 - d;
      if (AHEAD.has(q.id) && side === q.dir) return;             // nothing goes in at the front
      const seen = lit.get(q);
      if (seen) { seen.add(side); return; }
      lit.set(q, new Set([side]));
      if (q.id === M.WIRE || GROUP[q.id]) queue.push(q);
    };
    for (const p of sources) if (p.force && !lit.has(p)) { lit.set(p, new Set([0])); if (GROUP[p.id]) queue.push(p); }
    for (const p of sources) { if (p.force) continue; if (AHEAD.has(p.id)) reach(p, p.dir); else for (let d = 0; d < 6; d++) reach(p, d); }
    while (queue.length) {
      const p = queue.pop();
      if (GROUP[p.id]) {
        for (let d = 0; d < 6; d++) { const q = at(p.x + DIRS[d][0], p.y + DIRS[d][1], p.z + DIRS[d][2]); if (q && GROUP[q.id] === GROUP[p.id] && !lit.has(q)) { lit.set(q, new Set([0])); queue.push(q); } }
        continue;
      }
      for (let d = 0; d < 6; d++) reach(p, d);
      for (const q of links(p)) if (!lit.has(q)) { lit.set(q, new Set([0])); queue.push(q); }
    }
    return { lit, next };
  }
  /** dt seconds pass. */
  function step(dt) {
    clock += dt;
    if (!parts.size && !doors.size) return null;
    const src = [];
    for (const p of parts.values()) { if (p.force || gives(p)) src.push(p); if (p.hold > 0) p.hold -= dt; }
    const sig = src.map((p) => p.k).join();
    if (sig === last && !dirty) return null;
    last = sig; dirty = false;
    const { lit, next } = flood(src), changed = [], rose = [], now = new Set(src);
    for (const p of parts.values()) {
      const inn = lit.get(p), got = !!inn;
      if (AHEAD.has(p.id)) {
        const was = p.out;
        if (p.id === M.NOT) p.out = !got;
        else if (p.id === M.AND) p.out = got && inn.size >= 2;
        else if (got && !p.fed) p.out = !p.out;
        p.fed = got;
        if (p.out !== was) { p.on = p.out; dirty = true; changed.push(p); if (p.id === M.MEM || p.id === M.MEM_ON) rose.push(p); }      // felt one step later, so a loop beats instead of locking up
        else if (p.on !== p.out) { p.on = p.out; changed.push(p); }
        continue;
      }
      const on = got || now.has(p);
      if (on !== p.on) { p.on = on; changed.push(p); if (on) rose.push(p); }
    }
    const open = [...next].filter((k) => !doors.has(k)), shut = [...doors].filter((k) => !next.has(k));
    doors = next;
    return changed.length || open.length || shut.length ? { changed, rose, open, shut } : null;
  }
  return { parts, at, add, remove, step, links, get clock() { return clock; }, set clock(v) { clock = v; }, touch() { dirty = true; } };
}
