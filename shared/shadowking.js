// «ملك الظل»: the last fight of the journey (shared/journey.js opens it). An original figure: a tall cloak of dark
// boxes with no legs, two loose hands, and a crown of five broken shards in the colours of the five worlds.
//
//   KING                 his kind, for createLife's kinds (never comes by itself: max 0)
//   createFight(o)       one fight: who he goes for, what he throws, his three parts. No page and no 3D in it, so it can be tested.
//
// Three parts: (1) he circles and throws orbs, then rises and comes down on the player; the ring that runs out from the blow
// is jumped over, and he lies stunned a while: that is when to strike. (2) At two thirds of his health he shuts himself behind a
// shield that four pillars hold up: a button on each puts it out. (3) At one third he is faster and every blow sends two rings.

import * as THREE from 'three';
import { K } from './kit.js';

export const HP = 220, ARENA = 13;                      // his health; the radius of the ring he fights in
const CROWN = [0x6fd06a, 0xffc648, 0x7df1ff, 0xc9b6ff, 0xff7a3a];

export function shadowKing() {
  const g = new THREE.Group(), m = (c, e = 0, i = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, emissive: e, emissiveIntensity: i });
  const robe = m(0x241a38), dark = m(0x120c1f), trim = m(0x7a4fd0, 0x5a2fc0, 0.9), eye = new THREE.MeshBasicMaterial({ color: 0xfff1a8, toneMapped: false });
  const add = (p, w, h, d, x, y, z, mat, rz = 0, rx = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); b.rotation.set(rx, 0, rz); p.add(b); return b; };
  // the cloak: wide at the shoulders, torn strips below
  add(g, 1.7, 0.7, 1.0, 0, 2.35, 0, robe); add(g, 1.45, 0.9, 0.9, 0, 1.6, 0, robe); add(g, 1.15, 0.5, 0.75, 0, 0.95, 0, dark);
  const strips = []; for (let i = 0; i < 5; i++) strips.push(add(g, 0.2, 0.75 - (i % 2) * 0.2, 0.2, -0.46 + i * 0.23, 0.45, (i % 2) * 0.24 - 0.12, i % 2 ? robe : dark));
  add(g, 1.76, 0.1, 1.06, 0, 2.04, 0, trim); add(g, 0.16, 1.1, 0.06, 0, 1.55, 0.47, trim);
  for (const s of [-1, 1]) add(g, 0.5, 0.35, 0.8, s * 0.98, 2.62, 0, dark, s * 0.35);
  // the hood with two eyes in the dark of it
  add(g, 0.92, 0.86, 0.86, 0, 3.12, 0, robe); add(g, 0.7, 0.6, 0.1, 0, 3.06, 0.41, dark);
  for (const s of [-1, 1]) add(g, 0.18, 0.09, 0.06, s * 0.17, 3.12, 0.47, eye, s * 0.3);
  CROWN.forEach((c, i) => { const a = (i - 2) * 0.38; add(g, 0.16, 0.5 + (i === 2 ? 0.2 : 0), 0.16, Math.sin(a) * 0.62, 3.72 - Math.abs(i - 2) * 0.05, 0.06, new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), -a * 0.7); });
  // the hands hang in the air by themselves
  const hands = [-1, 1].map((s) => { const h = new THREE.Group(); add(h, 0.42, 0.46, 0.36, 0, 0, 0, dark); for (let i = 0; i < 3; i++) add(h, 0.1, 0.3, 0.1, -0.14 + i * 0.14, -0.34, 0.06, trim); h.position.set(s * 1.45, 1.7, 0.3); g.add(h); return h; });
  g.userData.anim = (t) => {
    const u = g.userData, lift = u.arms || 0;
    hands.forEach((h, i) => { const s = i ? 1 : -1; h.position.set(s * (1.45 - lift * 0.5), 1.7 + Math.sin(t * 2.2 + i * 2) * 0.12 + lift * 1.7, 0.3); h.rotation.z = s * (0.15 + lift * 0.6); });
    strips.forEach((q, i) => { q.rotation.x = Math.sin(t * 3 + i) * 0.22; });
  };
  return g;
}

export const KING = { key: 'shadowking', name: 'ملك الظل', kind: 'monster', boss: true, make: shadowKing, hp: HP, speed: 0, radius: 1.1, height: 3.9, max: 0, dmg: 0, tame: false, drops: [[K.GEM, 4], [K.GOLD, 6]], brain: null, shield: null };

/**
 * One fight. c: the middle of the ring { x, y, z }. players(): those in the ring [{ x, y, z }]. tell(kind, data): something
 * everyone sees: 'orb' { x, y, z, vx, vy, vz }, 'wave' { x, z }, 'part' { n }, 'stun' {}. pillars.lit(): how many still hold his shield; pillars.light(): light all four.
 */
export function createFight({ c, players, tell, pillars, rnd = Math.random }) {
  const f = { part: 1, mode: 'drift', t: 2, turn: 0, a: 0, shots: 0, waves: 0, guard: false, arms: 0 };
  const go = (mode, t) => { f.mode = mode; f.t = t; };
  const quick = () => (f.part === 3 ? 0.62 : 1);
  function throwAt(e, p, spread) {
    const from = { x: e.x, y: e.y + 2.3, z: e.z }, dx = p.x - from.x, dy = p.y + 1 - from.y, dz = p.z - from.z, l = Math.hypot(dx, dy, dz) || 1, s = f.part === 3 ? 10.5 : 8.5;
    const a = spread, vx = (dx * Math.cos(a) - dz * Math.sin(a)) / l * s, vz = (dx * Math.sin(a) + dz * Math.cos(a)) / l * s;
    tell('orb', { x: from.x, y: from.y, z: from.z, vx, vy: dy / l * s, vz });
  }
  function toward(e, x, y, z, speed, dt) { const dx = x - e.x, dy = y - e.y, dz = z - e.z, l = Math.hypot(dx, dy, dz); if (l < 0.01) return true; const s = Math.min(l, speed * dt); e.x += dx / l * s; e.y += dy / l * s; e.z += dz / l * s; return l <= speed * dt; }
  f.step = (e, dt) => {
    const list = players(); if (!list.length) return;
    let p = list[0]; for (const q of list) if (Math.hypot(q.x - e.x, q.z - e.z) < Math.hypot(p.x - e.x, p.z - e.z)) p = q;
    const want = Math.atan2(p.x - e.x, p.z - e.z); if (f.mode !== 'stun') e.yaw += (((want - e.yaw + 9.4248) % 6.2832) - 3.1416) * Math.min(1, 6 * dt);
    e.moving = f.mode !== 'stun'; f.arms += ((f.mode === 'rise' || f.mode === 'shield' ? 1 : 0) - f.arms) * Math.min(1, 6 * dt);
    if (e.obj) { e.obj.userData.arms = f.arms; }
    // his health says which part of the fight it is
    if (f.part === 1 && e.hp <= HP * 2 / 3) { f.part = 2; f.guard = true; pillars.light(); go('shield', 0); tell('part', { n: 2 }); }
    if (f.part === 2 && !f.guard && e.hp <= HP / 3) { f.part = 3; tell('part', { n: 3 }); }
    f.t -= dt;
    if (f.waves > 0 && (f.waveT -= dt) <= 0) { f.waves--; f.waveT = 0.75; tell('wave', { x: e.x, z: e.z }); }
    if (f.mode === 'shield') {
      toward(e, c.x, c.y + 3.2, c.z, 7, dt);
      if (!pillars.lit()) { f.guard = false; go('fall', 3); tell('break', {}); return; }
      if ((f.shots -= dt) <= 0) { f.shots = 1.9; throwAt(e, p, 0); }
    } else if (f.mode === 'drift') {
      f.a += dt * (f.part === 3 ? 0.95 : 0.6);
      const r = 6.5; let x = p.x + Math.sin(f.a) * r, z = p.z + Math.cos(f.a) * r; const d = Math.hypot(x - c.x, z - c.z), lim = ARENA - 3; if (d > lim) { x = c.x + (x - c.x) / d * lim; z = c.z + (z - c.z) / d * lim; }
      toward(e, x, c.y + 1.9 + Math.sin(f.a * 3) * 0.4, z, f.part === 3 ? 7 : 5, dt);
      if (f.t <= 0) { f.turn++; if (f.turn % 2) { f.left = f.part + 2; f.shots = 0; go('throw', 0.4); } else go('rise', 1.5 * quick()); }
    } else if (f.mode === 'throw') {
      if (f.t <= 0) { throwAt(e, p, (rnd() - 0.5) * 0.24); f.t = 0.42 * quick(); if (--f.left <= 0) go('drift', 2.2 * quick()); }
    } else if (f.mode === 'rise') {
      toward(e, p.x, c.y + 6, p.z, 9, dt);
      if (f.t <= 0) go('fall', 3);
    } else if (f.mode === 'fall') {
      e.y = Math.max(c.y, e.y - 17 * dt);
      if (e.y <= c.y + 0.01) { f.waves = f.part === 3 ? 2 : 1; f.waveT = 0; go('stun', f.part === 3 ? 2.6 : 3.4); tell('stun', {}); }
    } else if (f.mode === 'stun') {
      e.y = c.y; if (f.t <= 0) go('drift', 2.4 * quick());
    }
    // never out of the ring
    const d = Math.hypot(e.x - c.x, e.z - c.z), lim = ARENA - 1.5; if (d > lim) { e.x = c.x + (e.x - c.x) / d * lim; e.z = c.z + (e.z - c.z) / d * lim; }
  };
  return f;
}
