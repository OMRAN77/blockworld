// The journey through the five worlds: in each a temple hangs in the air over a light lift, with one riddle of the machines
// (shared/machines.js) and one shard at its end. With the five shards the last gate opens onto the ring of the shadow king
// (shared/shadowking.js), and past him is the ending. The bag makes it:
//
//   const journey = createJourney({ play, kit, adv, machines, net, world });
//
// The temple is worked out from the world itself, so it stands in the same place for everyone and nothing of it is saved. What
// is kept (for all worlds together, 'bw-journey') is which shards this player has and how often the king was beaten.

import * as THREE from 'three';
import { K, kitItem } from './kit.js';
import { M, isPart } from './pulse.js';
import { KING, ARENA, HP, createFight } from './shadowking.js';

export const SHARDS = [      // in the order of the page; the riddle of each temple is told in `task`
  { key: 'barari', name: 'شظية الغابة', hex: '#6fd06a', at: 'البراري', temple: 'معبد الغابة', task: 'زرّين بعيدين عن بعض: لازم يكونون شغّالين مع بعض. اضغط الأول واركض للثاني.' },
  { key: 'waha', name: 'شظية الشمس', hex: '#ffc648', at: 'واحة', temple: 'معبد الشمس', task: 'اعبر الممر بين الشوك والسهام، وادعس البلاطة اللي عند البوابة.' },
  { key: 'kawkab', name: 'شظية النجوم', hex: '#7df1ff', at: 'كوكب', temple: 'معبد النجوم', task: 'خل ليتات الأذرع مثل الليتات اللي فوق البوابة.' },
  { key: 'dhalam', name: 'شظية القمر', hex: '#c9b6ff', at: 'ظلام', temple: 'معبد القمر', task: 'شوف الليتات بأي ترتيب تضوّي، وادعس البلاطات بنفس الترتيب.' },
  { key: 'dino', name: 'شظية النار', hex: '#ff7a3a', at: 'الديناصورات', temple: 'معبد النار', task: 'اقفز من نطّاطة لنطّاطة فوق الحمم لين البوابة.' },
];
// paint for each temple: [floor, floor, wall, edge, lamp] (kit ids)
const LOOK = { barari: [115, 114, 115, 108, 130], waha: [115, 100, 115, 105, 130], kawkab: [111, 103, 112, 109, 132], dhalam: [102, 103, 102, 112, 131], dino: [103, 102, 114, 105, 130] };
const LEN = 23, WIDE = 5, TALL = 6, GATE_U = 18;       // the temple runs from u = 0 to LEN along x, v = -WIDE..WIDE along z
const KEY = 'bw-journey';
export function loadJourney() { try { const d = JSON.parse(window.localStorage.getItem(KEY) || 'null') || {}; return { got: d.got || {}, won: d.won | 0, told: d.told || {} }; } catch (e) { return { got: {}, won: 0, told: {} }; } }
const star = (hex, on, size = 34) => `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true"><path d="M16 2l5 11 9 3-9 4-5 10-5-10-9-4 9-3z" fill="${on ? hex : 'rgba(255,255,255,.12)'}" stroke="${on ? '#fff' : 'rgba(255,255,255,.35)'}" stroke-width="1.200"/></svg>`;

const CSS = `
#bwKing { position: fixed; left: 50%; top: 58px; transform: translateX(-50%); z-index: 22; width: min(440px, 62vw); direction: rtl; pointer-events: none; text-align: center; color: #f3ecff; font: 800 16px/1.3 system-ui, sans-serif; text-shadow: 0 1px 4px #000; }
#bwKing[hidden] { display: none; } body:has(#bwKing:not([hidden])) .bw-point { visibility: hidden; } #bwKing i { display: block; height: 11px; margin-top: 4px; border-radius: 6px; background: rgba(10, 6, 20, .75); border: 1px solid rgba(210, 190, 255, .55); overflow: hidden; }
#bwKing i b { display: block; height: 100%; width: 100%; background: linear-gradient(90deg, #7a4fd0, #d06aff); transition: width .2s; } #bwKing.guard i b { background: linear-gradient(90deg, #7f8aa0, #d5dcea); } #bwKing small { display: block; margin-top: 3px; font-size: 13px; font-weight: 700; }
#bwEnd { position: fixed; inset: 0; z-index: 74; display: flex; align-items: center; justify-content: center; padding: 12px; direction: rtl; color: #fff8e6; text-align: center; font-family: system-ui, sans-serif; background: radial-gradient(ellipse at 50% 30%, rgba(255, 205, 110, .55), rgba(60, 26, 90, .88) 55%, rgba(8, 5, 22, .96)); opacity: 0; transition: opacity 1.2s; }
#bwEnd[hidden] { display: none; } #bwEnd.on { opacity: 1; } #bwEnd .in { box-sizing: border-box; width: min(620px, 100%); max-height: 100%; overflow: auto; }
#bwEnd .stars { display: flex; justify-content: center; gap: 10px; } #bwEnd .stars span { opacity: 0; transform: translateY(26px) scale(.4); transition: all .7s; } #bwEnd.on .stars span { opacity: 1; transform: none; }
#bwEnd h2 { margin: 12px 0 6px; font-size: 40px; font-weight: 900; text-shadow: 0 3px 20px rgba(255, 190, 80, .8); } #bwEnd p { margin: 6px 0; font-size: 17px; line-height: 1.8; } #bwEnd .n { font-size: 14.5px; opacity: .85; }
#bwEnd button { margin-top: 14px; min-width: 210px; min-height: 48px; font: inherit; font-size: 18px; font-weight: 800; color: #3a2205; background: #ffd36a; border: 0; border-radius: 12px; cursor: pointer; }
@media (max-height: 460px) { #bwEnd h2 { font-size: 26px; margin: 4px 0; } #bwEnd p { font-size: 14px; line-height: 1.5; margin: 3px 0; } #bwEnd button { min-height: 40px; margin-top: 6px; } #bwKing { top: 46px; font-size: 14px; } }
.jr { display: flex; justify-content: center; gap: 8px; margin: 2px 0 6px; } .jr span { text-align: center; font-size: 11.5px; opacity: .6; } .jr span.on { opacity: 1; } .jr svg { display: block; margin: 0 auto; }`;

export function createJourney({ play, kit, adv, machines, net, world }) {
  const mine = SHARDS.find((q) => q.key === world);
  if (!mine || !machines) return null;
  const st = play.state, w = kit.world, scene = kit.scene, c = machines.circuit, data = loadJourney();
  const keep = () => { try { window.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* not kept */ } };
  const count = () => SHARDS.filter((q) => data.got[q.key]).length;
  const life = () => (window.__GAME_LIFE && window.__GAME_LIFE.life) || null;
  const hurt = (d) => { const v = window.__GAME_VITALS, f = window.__GAME_DIFF ? window.__GAME_DIFF.dmg : 1; if (v) v.hurt(d * Math.max(0.4, f)); };      // he was called on purpose: even a peaceful world feels it a little
  const say = (m) => { if (net && net.role) net.say(null, m); };
  const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);

  // ---------------------------------------------------------------- where it stands
  const spawn = { x: Math.floor(st.pos.x), y: Math.floor(st.pos.y), z: Math.floor(st.pos.z) };
  const topOf = (x, z) => { for (let y = w.sy - 3; y > 0; y--) { const id = w.get(x, y, z); if (id) return play.isLiquid(id) ? -y : y; } return 0; };      // negative: water
  function highest(x0, z0, x1, z1) { let m = 0; for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) m = Math.max(m, Math.abs(topOf(x, z))); return m; }
  function place() {
    let best = null;
    for (const d of [34, 42, 50, 58, 66]) for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2 + 0.3, px = Math.floor(spawn.x + Math.sin(a) * d), pz = Math.floor(spawn.z + Math.cos(a) * d);      // the middle of the lift, on the ground
      if (px < 30 || pz < 30 || px > w.sx - 30 || pz > w.sz - 30) continue;
      if (adv && adv.treasure && Math.hypot(adv.treasure.x - px, adv.treasure.z - pz) < 7) continue;
      let lo = 1e9, hi = -1e9; for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) { const y = topOf(px + dx, pz + dz); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      if (lo <= 0 || hi - lo > 9) continue;
      const g = topOf(px, pz) + 1, under = highest(px - 4, pz - WIDE - 1, px + LEN - 2, pz + WIDE + 1), y = Math.max(under + 5, g + 9);
      if (y - g > 19 || y + TALL + 5 > w.sy) continue;
      const cost = (hi - lo) * 3 + (y - g) + (d - 34) * 0.4;
      if (!best || cost < best.cost) best = { x0: px - 3, z0: pz, y, g, px, pz, cost };
    }
    return best;
  }
  const T = place();
  if (!T) return null;
  const at = (u, v) => [T.x0 + u, T.z0 + v];
  const own = new Map();      // what the game itself put: a block the player had there before stays theirs
  const lay = (x, y, z, id) => { kit.setBlock(x, y, z, id); own.set(x + ',' + y + ',' + z, id); };
  const set = (u, h, v, id) => { const [x, z] = at(u, v); lay(x, T.y + h, z, id); };
  const part = (u, h, v, id, dir) => { const [x, z] = at(u, v); return machines.put(x, T.y + h, z, id, dir); };
  const inTemple = (x, y, z) => x >= T.x0 && x <= T.x0 + LEN && z >= T.z0 - WIDE && z <= T.z0 + WIDE && y >= T.y - 4 && y <= T.y + TALL + 4;
  const onPad = (x, y, z) => Math.abs(x - T.px) <= 2 && Math.abs(z - T.pz) <= 2 && y >= T.g - 3 && y < T.y;
  const L = LOOK[world], [F1, F2, WALL, EDGE, LAMP] = L, GLASS = K.GLASS;
  const lamp = (u, h, v) => { set(u, h, v, LAMP); const [x, z] = at(u, v); kit.lit(x, T.y + h, z, LAMP); };

  function build() {
    // the lift: a stone step on the ground, nine lifts and the lever that starts them; the shaft above is cleared, before the floor of the temple is laid over it
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const x = T.px + dx, z = T.pz + dz, inner = Math.abs(dx) <= 1 && Math.abs(dz) <= 1;
      for (let y = T.g - 1; y > Math.max(1, T.g - 10) && (y === T.g - 1 || !play.isSolid(w.get(x, y, z))); y--) lay(x, y, z, inner ? 101 : EDGE);
      for (let y = T.g; y < T.y; y++) if (w.get(x, y, z)) kit.setBlock(x, y, z, 0);
      if (inner) machines.put(x, T.g, z, M.LIFT);
    }
    T.lever = machines.put(T.px, T.g, T.pz + 2, M.LEVER, 2);
    const hole = (u, v) => u >= 2 && u <= 4 && Math.abs(v) <= 1;
    for (let u = 0; u <= LEN; u++) for (let v = -WIDE; v <= WIDE; v++) {
      const rim = u === 0 || u === LEN || Math.abs(v) === WIDE;
      if (!hole(u, v)) { set(u, -1, v, rim ? EDGE : (u + v) & 1 ? F1 : F2); for (const [h, a, b, q] of [[-2, 1, LEN - 1, 4], [-3, 5, LEN - 3, 3], [-4, 9, LEN - 8, 1]]) if (u >= a && u <= b && Math.abs(v) <= q) set(u, h, v, (u * 5 + v * 3) % 4 ? F2 : WALL); }
      for (let h = 0; h < TALL; h++) {
        if (rim) { const s = u === 0 || u === LEN ? v + 40 : u + 1; set(u, h, v, h === 0 || h === TALL - 1 || s % 4 === 0 ? EDGE : h > 0 && h < 4 && s % 4 === 2 ? GLASS : WALL); }
        else if (u === 7 || u === GATE_U) { const door = Math.abs(v) <= 1 && h < 3; if (!door) set(u, h, v, h === 3 || h === TALL - 1 ? EDGE : WALL); else if (w.get(...((q) => [q[0], T.y + h, q[1]])(at(u, v)))) set(u, h, v, 0); }
      }
      set(u, TALL, v, rim ? EDGE : GLASS);
      // three steps of roof, each smaller than the one under it
      for (const [h, a, b, q] of [[1, 3, LEN - 3, 3], [2, 7, LEN - 7, 2], [3, 10, LEN - 10, 1]]) if (u >= a && u <= b && Math.abs(v) <= q) set(u, TALL + h, v, u === a || u === b || Math.abs(v) === q ? (h === 2 ? WALL : EDGE) : GLASS);
    }
    for (const u of [0, LEN]) for (const v of [-WIDE, WIDE]) { set(u, TALL + 1, v, WALL); set(u, TALL + 2, v, EDGE); lamp(u, TALL + 3, v); }
    for (const [u, v] of [[1, -4], [1, 4], [6, -4], [6, 4], [19, -4], [19, 4], [22, -4], [22, 4]]) lamp(u, 0, v);
    T.gate = []; for (let v = -1; v <= 1; v++) for (let h = 0; h < 3; h++) T.gate.push(part(GATE_U, h, v, M.GATE));
    set(20, 0, 0, K.GOLD);
    RIDDLE[world].build();
  }

  // ---------------------------------------------------------------- the riddles
  let solved = false, blink = 0;
  function open(told) {
    if (solved) return;
    solved = true; for (const p of T.gate) p.force = true; c.touch();
    if (!told) { say({ t: 'jopen' }); play.notice('انحل اللغز! البوابة انفتحت.', false, 3600); if (play.sound && play.sound.level) play.sound.level(); }
  }
  const foot = () => ({ u: st.pos.x - T.x0, v: st.pos.z - T.z0, h: st.pos.y - T.y });
  const force = (p, on) => { if (!!p.force !== on) { p.force = on; c.touch(); } };
  const seed = adv ? adv.rngFor('temple') : Math.random;
  const R = {};
  const RIDDLE = {
    barari: {
      build() {      // two buttons far from each other, both wired to «شرط الاثنين», whose front is the gate
        const wire = (list) => { for (const [u, v] of list) part(u, 0, v, M.WIRE); };
        part(9, 0, -4, M.BUTTON); part(16, 0, 4, M.BUTTON);
        const a = []; for (let u = 10; u <= 17; u++) a.push([u, -4]); for (let v = -3; v <= -1; v++) a.push([17, v]); wire(a);
        wire([[17, 4], [17, 3], [17, 2], [17, 1]]);
        R.and = part(17, 0, 0, M.AND, 1);
      },
      step() { if (R.and.out) open(); },
    },
    waha: {
      build() {
        R.rows = [9, 12, 15].map((u) => { const row = []; for (let v = -4; v <= 4; v++) row.push(part(u, 0, v, M.SPIKES)); return row; });
        R.darts = [part(11, 0, -4, M.DART, 2), part(14, 0, 4, M.DART, 0)]; part(17, 0, 0, M.PLATE);
      },
      step() {
        const beat = Math.floor(c.clock / 1.6);
        if (!solved) { R.rows.forEach((row, i) => force(row[0], (beat + i) % 2 === 0)); if (beat !== R.beat) { R.beat = beat; if (near(26)) machines.shoot(R.darts[beat % 2]); } } else R.rows.forEach((row) => force(row[0], false));
        const [x, z] = at(17, 0), p = c.at(x, T.y, z); if (p && p.on) open();
      },
    },
    kawkab: {
      build() {
        do R.want = [0, 1, 2, 3].map(() => seed() > 0.5); while (R.want.every((q) => !q) || R.want.every((q) => q));
        R.lev = []; R.goal = [];
        [-3, -1, 1, 3].forEach((v, i) => { R.lev.push(part(11, 0, v, M.LEVER, 1)); part(12, 0, v, M.LAMP); const p = part(GATE_U, 4, v, M.LAMP); p.force = R.want[i]; R.goal.push(p); });
      },
      step() { if (R.lev.every((p, i) => (p.id === M.LEVER_ON) === R.want[i])) open(); },
    },
    dhalam: {
      build() {
        R.plates = []; R.lamps = []; R.seq = Array.from({ length: 5 }, () => Math.floor(seed() * 4)); for (let i = 1; i < 5; i++) if (R.seq[i] === R.seq[i - 1]) R.seq[i] = (R.seq[i] + 1) % 4;
        [-3, -1, 1, 3].forEach((v) => { R.plates.push(part(13, 0, v, M.PLATE)); R.lamps.push(part(GATE_U, 4, v, M.LAMP)); });
        R.need = 3; R.done = 0; R.t = 0; R.was = [0, 0, 0, 0];
      },
      step(dt) {
        if (solved) { R.lamps.forEach((p) => force(p, true)); return; }
        R.t += dt;
        const down = R.plates.map((p) => p.on); let hit = -1; down.forEach((q, i) => { if (q && !R.was[i]) hit = i; }); R.was = down;
        if (hit >= 0) {
          if (R.seq[R.done] === hit) { R.done++; if (play.sound) play.sound.bell(); } else { if (R.done && play.sound) play.sound.hurt(); if (R.done) play.notice('مو هذا الترتيب. شوف الليتات مرة ثانية.', false, 2400); R.done = R.seq[0] === hit ? 1 : 0; }
          R.t = -1.2;
          if (R.done >= R.need) { if (R.need >= 5) { open(); return; } R.need++; R.done = 0; R.t = -0.8; play.notice('صح! الحين ' + R.need + ' ليتات.', false, 2400); if (play.sound && play.sound.level) play.sound.level(); }
        }
        // the lamps play the order over and over; while the player answers they show what was stepped on
        const beat = 0.75, n = Math.floor(R.t / beat), i = R.t < 0 ? -1 : n % (R.need + 3), lit = R.done && R.t < 3 ? R.seq[R.done - 1] : i >= 0 && i < R.need && (R.t % beat) < 0.52 ? R.seq[i] : -1;
        if (R.done && R.t > 6) { R.done = 0; R.t = 0; }
        R.lamps.forEach((p, k) => force(p, k === lit));
      },
    },
    dino: {
      build() {
        for (const [a, b] of [[9, 11], [15, 16]]) for (let u = a; u <= b; u++) for (let v = -4; v <= 4; v++) { set(u, -1, v, 0); set(u, -2, v, 105); if ((u * 3 + v * 5 + 60) % 7 === 0) { const [x, z] = at(u, v); set(u, -1, v, K.FIRE); kit.lit(x, T.y - 1, z, K.FIRE); } }
        for (const u of [8, 13, 14]) for (const v of [-2, 0, 2]) part(u, 0, v, M.JUMP).force = true;      // a walker comes down at 13, a runner at 14
        part(17, 0, 0, M.PLATE);
      },
      step() {
        const f = foot(); const pit = (f.u >= 9 && f.u < 12) || (f.u >= 15 && f.u < 17);
        if (pit && Math.abs(f.v - 0.5) < 5 && f.h < -0.25 && f.h > -3) { hurt(9); const [x, z] = at(7, 0); st.pos.set(x + 0.5, T.y + 0.02, z + 0.5); st.vel.set(0, 0, 0); play.notice('الحمم رجّعتك. اركض وادعس النطّاطة وانت متوجّه للبوابة.', false, 3200); }
        const [x, z] = at(17, 0), p = c.at(x, T.y, z); if (p && p.on) open();
      },
    },
  };
  const near = (r) => Math.hypot(st.pos.x - (T.x0 + LEN / 2), st.pos.z - T.z0) < r && Math.abs(st.pos.y - T.y) < r;
  build();
  if (data.got[world]) { solved = true; for (const p of T.gate) p.force = true; c.touch(); }

  // ---------------------------------------------------------------- the shard, the star over the temple, the last gate
  const gem = new THREE.OctahedronGeometry(0.5, 0), glow = (hex, o = 1) => new THREE.MeshBasicMaterial({ color: hex, transparent: o < 1, opacity: o, depthWrite: o === 1, toneMapped: false, fog: false });
  const shard = new THREE.Mesh(gem, glow(mine.hex)); { const [x, z] = at(20, 0); shard.position.set(x + 0.5, T.y + 1.9, z + 0.5); shard.scale.set(0.8, 1.35, 0.8); }
  const beacon = new THREE.Mesh(gem, glow(mine.hex)); beacon.position.set(T.x0 + 12, T.y + TALL + 7.4, T.z0 + 0.5); beacon.scale.set(2.2, 3.6, 2.2);
  shard.visible = !data.got[world]; scene.add(shard, beacon);
  function ring(x, y, z) {
    const g = new THREE.Group(), stones = [];
    for (let i = 0; i < 15; i++) { const a = i / 15 * Math.PI * 2, b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.42), glow(SHARDS[i % 5].hex)); b.position.set(0, 1.55 + Math.sin(a) * 1.4, Math.cos(a) * 1.4); b.rotation.x = -a; g.add(b); stones.push(b); }
    const veil = new THREE.Mesh(new THREE.CircleGeometry(1.28, 20), glow('#5a2fc0', 0.55)); veil.rotation.y = -Math.PI / 2; veil.position.y = 1.55; veil.material.side = THREE.DoubleSide; g.add(veil);
    g.position.set(x, y, z); scene.add(g);
    return { g, stones, veil, x, y, z };
  }
  const last = ring(...((q) => [q[0] + 0.45, T.y, q[1] + 0.5])(at(22, 0)));
  const paintGate = () => { last.stones.forEach((b, i) => { const on = data.got[SHARDS[i % 5].key]; b.material.color.set(on ? SHARDS[i % 5].hex : '#3a3d46'); }); last.veil.visible = count() === 5; };
  paintGate();
  function take() {
    if (data.got[world]) return;
    data.got[world] = 1; keep(); shard.visible = false; paintGate();
    st.xp = (st.xp || 0) + 30; play.give(kitItem(K.GEM, 2)); if (play.sound && play.sound.level) play.sound.level();
    const n = count(), rest = SHARDS.filter((q) => !data.got[q.key]);
    play.notice('أخذت ' + mine.name + '! عندك ' + n + ' من 5. (+30 خبرة وألماستين) ' + (n === 5 ? 'اكتملت الشظايا: البوابة الأخيرة قدّامك انفتحت.' : 'الباقي في: ' + rest.map((q) => q.at).join('، ') + '. سفينة الجزر توديك.'), false, 9000);
    if (n === 5) buildArena();
  }

  // ---------------------------------------------------------------- the ring of the last fight
  const A = (() => {      // over the lowest ground near the temple, clear of everything
    const y = w.sy - 20; let best = null;
    for (const d of [40, 52, 64]) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, x = Math.floor(T.px + Math.sin(a) * d), z = Math.floor(T.pz + Math.cos(a) * d); if (x < 40 || z < 40 || x > w.sx - 40 || z > w.sz - 40) continue; const m = highest(x - 14, z - 14, x + 14, z + 14) + (Math.hypot(x - spawn.x, z - spawn.z) < 26 ? 8 : 0); if (!best || m < best.m) best = { x, z, y, m }; }
    return best && best.m < y - 3 ? best : null;
  })();
  let pillars = [], back = null, built = false;
  const inRing = (p, more = 0) => !!A && Math.hypot(p.x - A.x - 0.5, p.z - A.z - 0.5) < ARENA + 1.5 + more && p.y > A.y - 3 && p.y < A.y + 14;
  function buildArena() {
    if (built || !A) return;
    built = true;
    const put = (dx, h, dz, id) => lay(A.x + dx, A.y + h, A.z + dz, id), R0 = ARENA + 1;
    for (let dx = -R0; dx <= R0; dx++) for (let dz = -R0; dz <= R0; dz++) {
      const d = Math.hypot(dx, dz); if (d > R0 + 0.3) continue;
      const edge = d > R0 - 0.9;
      put(dx, -1, dz, edge ? 112 : Math.abs(d - 5) < 0.5 ? 133 : (dx + dz) & 1 ? 103 : 102);
      if (d < R0 - 3) put(dx, -2, dz, 103);
      if (edge) { put(dx, 0, dz, 112); put(dx, 1, dz, GLASS); put(dx, 2, dz, GLASS); }
    }
    pillars = [[8, 8], [-8, 8], [8, -8], [-8, -8]].map(([dx, dz]) => {
      const x = A.x + dx, z = A.z + dz;
      for (let h = 0; h < 3; h++) put(dx, h, dz, h === 1 ? 112 : 103);
      const crystal = machines.put(x, A.y + 3, z, M.LAMP), button = machines.put(x - Math.sign(dx), A.y, z, M.BUTTON);
      return { crystal, button, on: false };
    });
    back = ring(A.x + 0.5, A.y, A.z - ARENA + 1.6); back.g.rotation.y = Math.PI / 2;
    for (let a = 0; a < 8; a++) { const dx = Math.round(Math.sin(a * 0.785 + 0.39) * 12.4), dz = Math.round(Math.cos(a * 0.785 + 0.39) * 12.4); put(dx, 0, dz, 131); kit.lit(A.x + dx, A.y, A.z + dz, 131); }
  }
  if (count() === 5) buildArena();
  const ours = (x, y, z) => { const id = w.get(x, y, z); return !id || isPart(id) || own.get(x + ',' + y + ',' + z) === id; };
  play.onGuard((x, y, z) => ours(x, y, z) && (inTemple(x, y, z) || onPad(x, y, z) || (built && Math.hypot(x - A.x, z - A.z) < ARENA + 2.5 && y > A.y - 4 && y < A.y + 12)));

  // ---- the fight
  let fight = null, king = null, deaths = 0, empty = 0;
  const bar = document.createElement('div'); bar.id = 'bwKing'; bar.hidden = true; bar.innerHTML = '<span>ملك الظل</span><i><b></b></i><small></small>'; document.body.appendChild(bar);
  const orbs = [], waves = [], orbGeo = new THREE.IcosahedronGeometry(0.34, 0), orbMat = glow('#c86bff'), waveGeo = new THREE.TorusGeometry(1, 0.05, 5, 48), waveMat = glow('#e6b0ff', 0.85);
  const shieldBall = new THREE.Mesh(new THREE.SphereGeometry(2.5, 14, 10), glow('#b8a2ff', 0.24)); shieldBall.visible = false; scene.add(shieldBall);
  const party = () => { const l = []; if (inRing(st.pos) && !(st.deaths > deaths)) l.push(st.pos); if (net && net.role === 'host') for (const o of net.others.values()) if (o.s && inRing(o)) l.push(o); return l; };
  const lightPillars = (n) => { for (const p of pillars) { p.on = n > 0; p.crystal.force = p.on; p.button.hold = 0; } c.touch(); };
  function effect(kind, d) {
    if (kind === 'orb') { const m = new THREE.Mesh(orbGeo, orbMat); m.position.set(d.x, d.y, d.z); scene.add(m); orbs.push({ m, vx: d.vx, vy: d.vy, vz: d.vz, t: 0 }); if (play.sound) play.sound.zap(true); }
    else if (kind === 'wave') { const m = new THREE.Mesh(waveGeo, waveMat); m.rotation.x = Math.PI / 2; m.position.set(d.x, A.y + 0.25, d.z); scene.add(m); waves.push({ m, r: 1, hit: false }); if (play.sound) play.sound.boom(); if (Math.hypot(st.pos.x - d.x, st.pos.z - d.z) < 2 && st.pos.y < A.y + 2.5) hurt(10); }
    else if (kind === 'part') { if (d.n === 2) { lightPillars(4); play.notice('حط درعه! اضغط زر كل عمود من الأربعة عشان ينطفي الدرع.', false, 6000); } else play.notice('ملك الظل عصّب! صار أسرع، وكل ضربة منه موجتين.', false, 5000); }
    else if (kind === 'break') play.notice('انكسر الدرع! اضربه الحين.', false, 3600);
    else if (kind === 'stun' && !data.told.stun) { data.told.stun = 1; keep(); play.notice('طاح على الأرض! قرّب واضربه قبل ما يقوم. والموجة تقفز فوقها.', false, 5200); }
  }
  const tell = (kind, d) => { effect(kind, d); say({ t: 'jfx', k: kind, d }); };
  function start() {
    const l = life();
    if (!l || !built || king) return;
    if (net && net.role === 'guest') { say({ t: 'jstart' }); return; }
    lightPillars(0); l.quiet = true; for (const e of [...l.ents]) if (inRing(e, 4)) l.retire(e);
    king = l.summon(KING.key, A.x + 0.5, A.y + 5, A.z + 0.5); if (!king) { l.quiet = false; return; }
    fight = createFight({ c: { x: A.x + 0.5, y: A.y, z: A.z + 0.5 }, players: party, tell, pillars: { lit: () => pillars.filter((p) => p.on).length, light: () => lightPillars(4) } });
    KING.brain = (e, dt) => { if (fight && e === king) fight.step(e, dt); };
    KING.shield = (e) => { if (!fight || e !== king || !fight.guard) return false; if (!(e.say > st.time)) { e.say = st.time + 3; play.notice('الدرع يحميه: طفّي الأعمدة الأربعة أول.', false, 2600); } return true; };
    empty = 0;
  }
  function clear() {
    for (const o of orbs) scene.remove(o.m); for (const q of waves) scene.remove(q.m); orbs.length = waves.length = 0;
    shieldBall.visible = false; bar.hidden = true; if (pillars.length) lightPillars(0);
  }
  function stopFight() { const l = life(); if (king && l && l.ents.includes(king) && !king.dead) l.retire(king); if (l) l.quiet = false; king = null; fight = null; clear(); }
  function enter() {
    if (count() < 5) { play.notice('البوابة الأخيرة تبي الشظايا الخمس. عندك ' + count() + '.', false, 3600); return; }
    if (!built) { play.notice('ما في مكان للساحة في هذا العالم. جرّب بوابة معبد ثاني.', false, 4000); return; }
    play.setFlying(false); st.pos.set(A.x + 0.5 + (net && net.role ? (net.role === 'host' ? -2 : 1 + Math.random() * 3) : 0), A.y + 0.05, A.z + 8.5); st.vel.set(0, 0, 0); st.yaw = 0; st.pitch = 0.12; deaths = st.deaths || 0;
    play.notice('هذي ساحة ملك الظل. تفادى الكرات، واقفز فوق الموجة، واضربه لما يطيح.', false, 6500);
    start();
  }
  function leave() { const [x, z] = at(20, 2); st.pos.set(x + 0.5, T.y + 0.05, z + 0.5); st.vel.set(0, 0, 0); st.yaw = Math.PI / 2; }

  // ---- the ending
  const end = document.createElement('div'); end.id = 'bwEnd'; end.hidden = true; document.body.appendChild(end);
  function win() {
    const first = !data.won; data.won++; keep(); clear();
    st.xp = (st.xp || 0) + 100; play.give(kitItem(K.GEM, first ? 5 : 2));
    if (adv && adv.wardrobe) adv.wardrobe.grant('sunguard');
    const sky = window.__GAME_SKY; if (sky && sky.set && !sky.locked) sky.set('morning', false);
    const mins = Math.round((st.played || 0) / 60);
    end.innerHTML = `<div class="in" role="dialog" aria-label="النهاية"><div class="stars">${SHARDS.map((q, i) => `<span style="transition-delay:${0.5 + i * 0.35}s">${star(q.hex, true, 52)}</span>`).join('')}</div><h2>رجع النور</h2>
<p>انكسر تاج ملك الظل، والشظايا الخمس رجعت شمس وحدة.</p><p>الغابة والواحة والكوكب والظلام وأرض الديناصورات: كلها صارت بأمان، والفضل لك.</p>
<p class="n">${mins > 0 ? 'لعبت في هذا العالم ' + mins + ' دقيقة · ' : ''}كسرت ${st.broken || 0} مكعب · حطّيت ${st.placed || 0}</p><p class="n">${first ? 'جائزتك: لبس «حارس الشمس»، و5 ألماسات، و100 خبرة.' : 'هزمته ' + data.won + ' مرات. جائزتك: ألماستين و100 خبرة.'}</p><button type="button">كمّل اللعب</button></div>`;
    end.hidden = false; play.setModal(true); if (play.sound && play.sound.level) play.sound.level();
    requestAnimationFrame(() => requestAnimationFrame(() => end.classList.add('on')));
    end.querySelector('button').onclick = () => { end.classList.remove('on'); end.hidden = true; leave(); play.setModal(false); };
  }

  if (net) {
    net.on('jopen', () => { open(true); if (net.role === 'host') say({ t: 'jopen' }); });
    net.on('jstart', () => { if (net.role === 'host') { buildArena(); start(); } });
    net.on('jfx', (m) => { if (net.role !== 'guest' || !m.d || typeof m.d !== 'object') return; buildArena(); if (!built) return; if (m.k === 'orb' && ![m.d.x, m.d.y, m.d.z, m.d.vx, m.d.vy, m.d.vz].every(Number.isFinite)) return; if (m.k === 'wave' && ![m.d.x, m.d.z].every(Number.isFinite)) return; effect(m.k, m.d); });
    net.on('jwin', () => { if (net.role === 'guest' && inRing(st.pos)) win(); });
  }

  // ---------------------------------------------------------------- every frame
  const tag = document.createElement('div');
  tag.style.cssText = 'position:fixed;left:50%;top:58%;transform:translateX(-50%);z-index:20;pointer-events:none;direction:rtl;padding:5px 12px;border-radius:8px;background:rgba(8,11,16,.82);border:1px solid rgba(255,255,255,.28);color:#f1f4f8;font:700 13px/1.4 system-ui,sans-serif;white-space:nowrap;';
  tag.hidden = true; document.body.appendChild(tag);
  const task = document.createElement('div');
  task.style.cssText = 'position:fixed;left:12px;top:22%;z-index:19;box-sizing:border-box;width:min(230px,32vw);pointer-events:none;direction:rtl;padding:7px 11px;border-radius:9px;background:rgba(8,11,16,.72);border-right:3px solid ' + mine.hex + ';color:#f1f4f8;font:600 13px/1.55 system-ui,sans-serif;';
  task.textContent = mine.task; task.hidden = true; document.body.appendChild(task);
  let gateNear = null, t = 0, tick = 0, visit = '';
  const by = (r) => Math.hypot(st.pos.x - r.x, st.pos.z - r.z) < 2.6 && Math.abs(st.pos.y - r.y) < 2.5;
  play.onUseFirst(() => { if (!gateNear || st.modal) return false; if (gateNear === last) enter(); else { stopFight(); leave(); } return true; });
  play.onTick((s, dt) => {
    if (dt <= 0) return;
    t += dt; tick += dt;
    shard.rotation.y = beacon.rotation.y = t * 1.2; shard.position.y = T.y + 1.9 + Math.sin(t * 2) * 0.12;
    beacon.visible = !data.got[world] || count() === 5;
    const f = foot(), inside = f.u > 0 && f.u < LEN + 1 && Math.abs(f.v - 0.5) < WIDE + 0.5 && f.h > -3.5 && f.h < TALL + 0.5;
    if ((inside || (built && inRing(st.pos))) && st.flying) { play.setFlying(false); play.notice('هني ما في طيران.', false, 2000); }
    if (inside && visit !== 'in') { visit = 'in'; if (!data.told[world] && !data.got[world]) { data.told[world] = 1; keep(); } if (!data.got[world]) play.notice('هذا ' + mine.temple + '. حل لغزه تنفتح البوابة.', false, 5000); } else if (!inside && !near(18)) visit = '';
    const ask = inside && !solved && !st.modal; if (task.hidden === ask) task.hidden = !ask;
    if (inside && !data.got[world] && solved && Math.hypot(st.pos.x - shard.position.x, st.pos.z - shard.position.z) < 1.7) take();
    if (tick >= 0.1) { const d = tick; tick = 0; if (near(40)) RIDDLE[world].step(d); else if (world === 'dhalam') R.t = 0; }
    gateNear = !st.modal && inside && by(last) ? last : !st.modal && back && by(back) && (!king || king.dead) ? back : null;
    if (tag.hidden === !!gateNear) tag.hidden = !gateNear;
    if (gateNear) { const text = gateNear === back ? 'ارجع للمعبد · اضغط زر البناء' : count() === 5 ? 'البوابة الأخيرة: ساحة ملك الظل · اضغط زر البناء' : 'البوابة الأخيرة · عندك ' + count() + ' من 5 شظايا'; if (tag.textContent !== text) tag.textContent = text; }
    // the first word about the journey, once the start's own notes are read
    if (!data.told.start && t > 24 && !st.modal && !inside) { data.told.start = 1; keep(); play.notice('شايف النجمة اللي تدور في السما؟ تحتها معبد فيه ' + mine.name + '. اجمع الشظايا الخمس من العوالم الخمسة. مكانها ' + where() + '.', false, 9000); }
    if (!built) return;
    // ---- the fight, as this player sees it
    const l = life(), k = l && l.ents.find((e) => e.k === KING);
    if (k) {
      const hp = Math.max(0, k.hp), guard = pillars.some((p) => p.on);
      bar.hidden = !inRing(st.pos, 6); bar.classList.toggle('guard', guard); bar.querySelector('b').style.width = (hp / HP * 100).toFixed(1) + '%';
      const note = guard ? 'الدرع: باقي ' + pillars.filter((p) => p.on).length + ' أعمدة' : ''; const sm = bar.querySelector('small'); if (sm.textContent !== note) sm.textContent = note;
      shieldBall.visible = guard && !k.dead; shieldBall.position.set(k.x, k.y + 1.9, k.z);
    } else if (!bar.hidden) { bar.hidden = true; shieldBall.visible = false; }
    for (const p of pillars) if (p.on && p.button.hold > 0) { p.on = false; p.crystal.force = false; c.touch(); if (play.sound) play.sound.bell(); }
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i], q = o.m.position; o.t += dt; q.x += o.vx * dt; q.y += o.vy * dt; q.z += o.vz * dt; o.m.rotation.x += dt * 5; o.m.rotation.y += dt * 4;
      const met = Math.hypot(q.x - st.pos.x, q.z - st.pos.z) < 0.7 && q.y > st.pos.y - 0.2 && q.y < st.pos.y + 2;
      if (met) { hurt(8); st.vel.x += o.vx * 0.5; st.vel.z += o.vz * 0.5; }
      if (met || o.t > 5 || q.y < A.y || Math.hypot(q.x - A.x, q.z - A.z) > ARENA + 0.6 || play.isSolid(w.get(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z)))) { scene.remove(o.m); orbs.splice(i, 1); }
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      const q = waves[i]; q.r += 8.5 * dt; q.m.scale.set(q.r, q.r, 6);
      const d = Math.hypot(st.pos.x - q.m.position.x, st.pos.z - q.m.position.z);
      if (!q.hit && Math.abs(d - q.r) < 0.45 && st.pos.y < A.y + 0.55 && inRing(st.pos)) { q.hit = true; hurt(11); st.vel.y = 6; st.onGround = false; }
      if (q.r > ARENA * 2) { scene.remove(q.m); waves.splice(i, 1); }
    }
    if (!king) return;
    if (king.dead || king.hp <= 0) { const l2 = life(); if (l2) l2.quiet = false; king = null; fight = null; say({ t: 'jwin' }); setTimeout(() => { if (inRing(st.pos)) win(); else clear(); }, 900); return; }
    if (!l.ents.includes(king)) { stopFight(); return; }
    if (party().length) empty = 0; else if ((empty += dt) > 1.5) { stopFight(); play.notice('ملك الظل بعده ينتظرك في ساحته. البوابة الأخيرة في المعبد ترجعك له.', false, 6000); }
  });
  const where = () => (window.__GAME_FARM ? window.__GAME_FARM.towards(T.px + 0.5, T.pz + 0.5) : '');

  const api = {
    /** The shards of a save from another device (the account) are added to the ones here. */
    merge(d) {
      if (!d || typeof d !== 'object') return;
      for (const q of SHARDS) if (d.got && d.got[q.key]) data.got[q.key] = 1;
      data.won = Math.max(data.won, d.won | 0); keep(); paintGate();
      if (data.got[world]) { shard.visible = false; open(true); }
      if (count() === 5) buildArena();
    },
    temple: T, arena: A, data, shards: SHARDS, open, take, enter, leave, start, stopFight, win, riddle: R, get solved() { return solved; }, get king() { return king; }, get fight() { return fight; }, get pillars() { return pillars; }, get count() { return count(); }, where, inRing, buildArena,
    /** The first part of the quests page. */
    page() {
      const n = count();
      return `<h3>رحلة الشظايا الخمس ${n}/5</h3><div class="jr">${SHARDS.map((q) => `<span class="${data.got[q.key] ? 'on' : ''}">${star(q.hex, data.got[q.key])}${q.at}</span>`).join('')}</div><p class="hint">`
        + (n === 5 ? (data.won ? 'هزمت ملك الظل ' + data.won + ' مرة. البوابة الأخيرة تفتح لك من أي معبد.' : 'اكتملت الشظايا! ادخل البوابة الأخيرة في آخر المعبد، وواجه ملك الظل.') : data.got[world] ? 'أخذت شظية هذا العالم. الباقي في: ' + SHARDS.filter((q) => !data.got[q.key]).map((q) => q.at).join('، ') + '.' : 'في كل عالم معبد طاير تحته مصعد نور، وفي آخره شظية. اجمع الخمس تنفتح لك البوابة الأخيرة.')
        + `</p><p class="hint">${mine.temple}: ${where()}</p>`;
    },
  };
  window.__GAME_JOURNEY = api;
  return api;
}
