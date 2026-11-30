// The rules of the crystal guns (shared/blaster.js), with no imports so the tests run them as they are.
// The owner's choices (30 November): guns of light of our own design in every world; they strike monsters, dinosaurs
// and animals, never another player, never a befriended or ridden creature.

/** The fifteen guns of the armoury (the owner's picture, 30 November). id: the item in the bag (shared/kit.js) · name, kind: as the armoury shows them ·
 *  mag: shots before reloading · dmg: per hit · rate: seconds between shots · auto: held down it keeps firing ·
 *  spread: how far a shot may stray (radians, hip fire) · range: in blocks · color: the beam · pellets: beams in one shot ·
 *  zoom: how far the view closes in when aiming (else AIM.zoom) · reload: seconds (else RELOAD_S) · push: blocks a struck creature is shoved ·
 *  pierce: goes through every creature in its line · proj: 'rocket' flies straight and bursts, 'nade' arcs and bursts (blast: how wide) ·
 *  breaks: digs the block it is pointed at, this many blocks away at most */
export const GUNS = {
  pistol: { id: 304, name: 'مسدس الضوء', kind: 'مسدس', mag: 12, dmg: 5, rate: 0.26, auto: false, spread: 0.012, range: 48, color: 0x7fe6f5 },
  rifle: { id: 305, name: 'رشّاش بلّوري', kind: 'رشّاش', mag: 30, dmg: 2.6, rate: 0.095, auto: true, spread: 0.028, range: 56, color: 0xc08aff },
  smg: { id: 308, name: 'رشّاش الواحة', kind: 'رشّاش خفيف', mag: 40, dmg: 1.7, rate: 0.06, auto: true, spread: 0.045, range: 36, color: 0x5fe0c0 },
  sniper: { id: 309, name: 'قنّاص الجليد', kind: 'قنّاص', mag: 5, dmg: 16, rate: 1.1, auto: false, spread: 0.001, range: 140, color: 0x9fe8ff, zoom: 0.78, reload: 2 },
  lava: { id: 310, name: 'بندقية الحمم', kind: 'بندقية رشّ', mag: 6, dmg: 2.4, pellets: 7, rate: 0.75, auto: false, spread: 0.09, range: 20, color: 0xff8a2a },
  lmg: { id: 311, name: 'رشّاش ملك الأنياب', kind: 'رشّاش ثقيل', mag: 80, dmg: 3, rate: 0.11, auto: true, spread: 0.05, range: 60, color: 0xb8e04a, reload: 3 },
  gravity: { id: 312, name: 'مسدس الجاذبية', kind: 'مسدس يدفع', mag: 6, dmg: 6, rate: 0.6, auto: false, spread: 0.01, range: 40, color: 0x9a6aff, push: 1.4 },
  lbow: { id: 313, name: 'قوس الضوء', kind: 'قوس', mag: 1, dmg: 10, rate: 0.2, auto: false, spread: 0.004, range: 70, color: 0x5ff0e0, reload: 0.5 },
  scatter: { id: 314, name: 'بندقية البلّور', kind: 'بندقية رشّ', mag: 5, dmg: 1.8, pellets: 10, rate: 0.9, auto: false, spread: 0.12, range: 16, color: 0xbfeaff },
  rocket: { id: 315, name: 'قاذف الصحراء', kind: 'قاذف صواريخ', mag: 1, dmg: 22, rate: 0.3, auto: false, spread: 0, range: 90, color: 0xffc24a, proj: 'rocket', blast: 5, reload: 2.2 },
  breaker: { id: 316, name: 'كاسر المكعبات', kind: 'يكسر المكعبات', mag: 8, dmg: 3, pellets: 4, rate: 0.5, auto: false, spread: 0.05, range: 14, color: 0xf0bd3f, breaks: 9 },
  hawk: { id: 317, name: 'صقر الصحراء', kind: 'قنّاص', mag: 7, dmg: 11, rate: 0.7, auto: false, spread: 0.003, range: 110, color: 0xffe08a, zoom: 0.7, reload: 1.8 },
  frost: { id: 318, name: 'شعاع الصقيع', kind: 'شعاع مستمر', mag: 100, dmg: 0.8, rate: 0.045, auto: true, spread: 0.006, range: 30, color: 0xdff6ff, reload: 2 },
  mirage: { id: 319, name: 'قاذف السراب', kind: 'قاذف قنابل', mag: 6, dmg: 14, rate: 0.6, auto: false, spread: 0, range: 60, color: 0xffd84a, proj: 'nade', blast: 4.2, reload: 2.4 },
  railgun: { id: 320, name: 'مدفع الكوكب', kind: 'يخترق الكل', mag: 3, dmg: 20, rate: 1.4, auto: false, spread: 0, range: 160, color: 0x7fd8ff, pierce: true, zoom: 0.7, reload: 2.6 },
};
export const RELOAD_S = 1.3;                                            // R: seconds to put fresh cells in
export const MELEE = { dmg: 6, reach: 2.8, cool: 0.55, cone: 0.7 };     // V: a blow at arm's length, in front (cos of the half angle)
export const NADE = { fuse: 1.7, radius: 4.2, dmg: 14, speed: 15, gravity: 20 };   // G / E: thrown, it bursts after the fuse
export const AIM = { zoom: 0.42, look: 0.45, steady: 0.75 };            // right button: the view closes in, turning slows, shots stray less
export const GIFT = { cells: 48, grenades: 3 };
export const LOADOUT_KEY = 'bw-gun';                                   // the gun taken in the armoury: every world hands it to the player
export const reloadOf = (g) => g.reload || RELOAD_S;                         // once in each world: the pistol and something to fire

/** A creature a shot, a blow or a blast may strike. */
export const canHit = (e) => !!e && !e.dead && e.hp > 0 && !e.tamed && !e.ridden && !e.owner;

/** What a blast does at distance d from its middle: all of it close by, nothing at the edge. */
export const blastAt = (d, r = NADE.radius, dmg = NADE.dmg) => (d >= r ? 0 : Math.max(1, Math.round(dmg * (1 - d / r))));

/** How far a shot strays: less aiming, crouched or standing still; more on the move. */
export const spreadOf = (gun, aim, crouched, moving) => gun.spread * (1 - AIM.steady * aim) * (crouched ? 0.7 : 1) * (moving ? 1.4 : 1);

/**
 * The first creature along a ray, nearer than `limit` (where a block stops the shot).
 * o, d: {x, y, z} (d of length 1). ents: [{ x, y, z, lift?, k: { radius, height } }]. Returns { e, t } or null.
 */
export function rayHit(o, d, ents, limit) {
  let best = null, bt = limit;
  for (const e of ents) {
    if (!canHit(e)) continue;
    const cx = e.x - o.x, cy = e.y + (e.lift || 0) + e.k.height * 0.5 - o.y, cz = e.z - o.z;
    const t = cx * d.x + cy * d.y + cz * d.z;
    if (t < 0 || t > bt + e.k.radius) continue;
    const d2 = cx * cx + cy * cy + cz * cz - t * t, r = Math.max(e.k.radius, e.k.height * 0.45);
    if (d2 < r * r && t - r * 0.5 < bt) { best = e; bt = Math.max(0, t - r * 0.5); }
  }
  return best ? { e: best, t: bt } : null;
}

/** Every creature along a ray up to `limit`, nearest first (a shot that goes through them all). [{ e, t }] */
export function rayHitAll(o, d, ents, limit) {
  const out = [];
  for (const e of ents) {
    if (!canHit(e)) continue;
    const cx = e.x - o.x, cy = e.y + (e.lift || 0) + e.k.height * 0.5 - o.y, cz = e.z - o.z;
    const t = cx * d.x + cy * d.y + cz * d.z;
    if (t < 0 || t > limit + e.k.radius) continue;
    const d2 = cx * cx + cy * cy + cz * cz - t * t, r = Math.max(e.k.radius, e.k.height * 0.45);
    if (d2 < r * r) out.push({ e, t: Math.max(0, t - r * 0.5) });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Take up to n of id from piles in the given lists (the hotbar, then the backpack); returns how many were taken. */
export function takeFrom(lists, id, n) {
  let got = 0;
  for (const list of lists) for (let i = 0; i < list.length && got < n; i++) {
    const q = list[i];
    if (!q || q.id !== id || q.tool || !(q.n > 0)) continue;
    const k = Math.min(n - got, q.n); q.n -= k; got += k;
    if (q.n <= 0) list[i] = null;                         // the caller puts its own empty square back in the hotbar
  }
  return got;
}
export const countIn = (lists, id) => lists.reduce((a, l) => a + l.reduce((b, q) => b + (q && q.id === id && !q.tool ? q.n || 0 : 0), 0), 0);
