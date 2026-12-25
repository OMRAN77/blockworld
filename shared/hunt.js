// The deer that hunts (the dark world). One deer at a time runs after a player until they are inside a house;
// a player it catches dies. shared/life.js moves the brown deer (kind.hunts), shared/friends.js the shadow deer.
//
//   window.__GAME_HUNT = createHunt({ play, world, homes: [{ x, z, r, y0, y1 }] })
//
// A house is one of `homes` (the camp), or any place with a roof and walls on three sides at least: the player's own.
// It does not hunt while monsters are off, in a peaceful world, in the creative mode, or in the first seconds of a life.

export const CHASE = 5.4;                          // cells a second: faster than walking (4.4), slower than running (6.8)
export const SIGHT = 20, LOST = 30, CATCH = 1.3;   // it sees a player this near, gives up beyond, and catches at arm's length
export const GRACE = 20;                           // seconds of peace at the start and after each catch

export function createHunt({ play, world, homes = [] }) {
  const st = play.state;
  let grace = GRACE, who = null, whoAt = 0, clock = 0, toldRun = -99, toldSafe = true;
  const solid = (x, y, z) => world.inb(x, y, z) && play.isSolid(world.get(x, y, z));
  /** A roof over the head and walls on at least three sides, within a room's reach. */
  function indoors(p) {
    const x = Math.floor(p.x), y = Math.floor(p.y + 0.2), z = Math.floor(p.z);
    let roof = false;
    for (let k = 2; k <= 9 && !roof; k++) roof = solid(x, y + k, z);
    if (!roof) return false;
    let walls = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 1; k <= 9; k++) if (solid(x + dx * k, y + 1, z + dz * k)) { walls++; break; }
    return walls >= 3;
  }
  const wet = (x, y, z) => play.isLiquid(world.get(x, y, z));
  /** Where a deer at height y can stand in column (x, z): one step up, three down, never in water; null if nowhere. */
  function stand(x, z, y) {
    if (x < 2 || z < 2 || x > world.sx - 3 || z > world.sz - 3) return null;
    for (let k = y + 1; k >= Math.max(1, y - 3); k--) if (solid(x, k - 1, z) && !solid(x, k, z) && !solid(x, k + 1, z)) return wet(x, k, z) ? null : k;
    return null;
  }
  /** The way from e to p round trees, stumps and rocks: cells [x, y, z], or as near as it gets. A* over at most `limit` cells. */
  function route(e, p, limit = 700) {
    const gx = Math.floor(p.x), gz = Math.floor(p.z), W = 128, ox = Math.floor(e.x) - 64, oz = Math.floor(e.z) - 64;
    const left = (x, z) => { const a = Math.abs(x - gx), b = Math.abs(z - gz); return Math.max(a, b) + 0.4 * Math.min(a, b); };
    const start = { x: Math.floor(e.x), y: Math.round(e.y), z: Math.floor(e.z), g: 0, from: null }; start.f = left(start.x, start.z);
    const heap = [start], cost = new Map([[(start.x - ox) + (start.z - oz) * W, 0]]);
    const push = (n) => { let i = heap.push(n) - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j].f <= n.f) break; heap[i] = heap[j]; i = j; } heap[i] = n; };
    const pop = () => { const top = heap[0], n = heap.pop(); if (heap.length) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= heap.length) break; if (j + 1 < heap.length && heap[j + 1].f < heap[j].f) j++; if (heap[j].f >= n.f) break; heap[i] = heap[j]; i = j; } heap[i] = n; } return top; };
    let best = start, bestLeft = start.f;
    for (let seen = 0; heap.length && seen < limit; seen++) {
      const n = pop(), l = n.f - n.g;
      if (l < bestLeft) { best = n; bestLeft = l; }
      if (l < 1) break;
      const open = {};
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (dx && dz && !(open[dx + ',0'] && open['0,' + dz])) continue;            // no squeezing past a corner
        const x = n.x + dx, z = n.z + dz, y = stand(x, z, n.y);
        if (y === null) continue;
        open[dx + ',' + dz] = 1;
        const k = (x - ox) + (z - oz) * W, g = n.g + (dx && dz ? 1.4 : 1);
        if (x < ox || z < oz || x >= ox + W || z >= oz + W || (cost.has(k) && cost.get(k) <= g)) continue;
        cost.set(k, g); push({ x, y, z, g, f: g + left(x, z), from: n });
      }
    }
    const way = [];
    for (let n = best; n.from; n = n.from) way.push([n.x + 0.5, n.y, n.z + 0.5]);
    return way.reverse();
  }
  const inCamp = (p) => homes.some((h) => Math.hypot(p.x - h.x, p.z - h.z) < h.r && p.y > h.y0 && p.y < h.y1);
  const api = {
    homes, indoors,
    safe: (p) => inCamp(p) || indoors(p),
    get grace() { return grace; }, set grace(v) { grace = v; },
    tick(dt) { clock += dt; if (grace > 0) grace -= dt; },
    /** May a deer hunt at all just now? */
    on() {
      const life = window.__GAME_LIFE, diff = window.__GAME_DIFF, rules = window.__GAME_RULES;
      return grace <= 0 && !(life && !life.monsters) && !(diff && diff.mobs === 0) && !(rules && rules.creative);
    },
    /** Deer e takes up the hunt; false while another one is at it. mine: it runs after this player. */
    claim(e, mine = true) {
      if (who && who !== e && clock - whoAt < 1.5) return false;
      const fresh = who !== e || clock - whoAt > 3;
      who = e; whoAt = clock;
      if (mine && fresh && clock - toldRun > 6) { toldRun = clock; toldSafe = false; play.notice('الغزال يلاحقك! اركض وادخل بيتك.', false, 3500); if (play.sound) play.sound.ui(); }
      return true;
    },
    route,
    /** Deer e runs dt seconds toward p. */
    run(e, p, dt) {
      if (!e.way || clock > e.wayAt) { e.way = route(e, p); e.wayAt = clock + 0.6 + Math.random() * 0.2; }
      let go = CHASE * dt;
      e.moving = false;
      while (go > 0) {
        const near = Math.hypot(p.x - e.x, p.z - e.z) < 1.6, t = near || !e.way.length ? [p.x, e.y, p.z] : e.way[0];
        if (!near && !e.way.length) break;                        // no way any nearer
        const dx = t[0] - e.x, dz = t[2] - e.z, d = Math.hypot(dx, dz);
        if (d > 0.01) e.yaw += (((Math.atan2(dx, dz) - e.yaw + 9.4248) % 6.2832) - 3.1416) * Math.min(1, 9 * dt);
        const s = Math.min(go, d);
        if (d > 0.01) { e.x += dx / d * s; e.z += dz / d * s; e.moving = true; }
        e.y += (t[1] - e.y) * Math.min(1, 12 * dt);
        go -= s;
        if (near) break;
        if (d - s < 0.05) { e.y = t[1]; e.way.shift(); }
      }
    },
    /** The player it was after is inside. */
    shut(e, mine = true) {
      if (who === e) who = null;
      if (mine && !toldSafe) { toldSafe = true; play.notice('انت في بيتك. الغزال ما يقدر يدخل.', false, 3000); }
    },
    /** It has this player. */
    caught() {
      who = null; toldSafe = true; grace = GRACE;
      const v = window.__GAME_VITALS;
      return !!(v && v.kill('مسكك الغزال ومتّ. رجعت لنقطة البداية.'));
    },
    /** It has another player of a shared game (the host tells them). */
    caughtOther() { who = null; grace = GRACE; },
  };
  return api;
}
