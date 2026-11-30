// The rules of the crystal guns (shared/blaster.js), with no imports so the tests run them as they are.
// The owner's choices (30 November): guns of light of our own design in every world; they strike monsters, dinosaurs
// and animals, never another player, never a befriended or ridden creature.

/** mag: shots before reloading · dmg: per hit · rate: seconds between shots · auto: held down it keeps firing ·
 *  spread: how far a shot may stray (radians, hip fire) · range: in blocks · color: the beam */
export const GUNS = {
  pistol: { mag: 12, dmg: 5, rate: 0.26, auto: false, spread: 0.012, range: 48, color: 0x7fe6f5 },
  rifle: { mag: 30, dmg: 2.6, rate: 0.095, auto: true, spread: 0.028, range: 56, color: 0xc08aff },
};
export const RELOAD_S = 1.3;                                            // R: seconds to put fresh cells in
export const MELEE = { dmg: 6, reach: 2.8, cool: 0.55, cone: 0.7 };     // V: a blow at arm's length, in front (cos of the half angle)
export const NADE = { fuse: 1.7, radius: 4.2, dmg: 14, speed: 15, gravity: 20 };   // G / E: thrown, it bursts after the fuse
export const AIM = { zoom: 0.42, look: 0.45, steady: 0.75 };            // right button: the view closes in, turning slows, shots stray less
export const GIFT = { cells: 48, grenades: 3 };                         // once in each world: the pistol and something to fire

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
