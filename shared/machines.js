// The machines: buttons, levers, plates, wires, gates, lifts, traps… (shared/pulse.js says what is on, this file draws
// them and does what they do). The bag makes it:
//
//   const machines = createMachines({ play, kit, net });
//   machines.put(x, y, z, id, dir)     a part put in by the game itself (a ruin, a temple): not kept, not told to the others
//
// Every player's own game works the machines out for itself from the same blocks, so nothing is sent while they run. Only
// what a hand does is told: a button pressed, a lever thrown. The host settles the rest: who a trap hurts, what is harvested.

import * as THREE from 'three';
import { K, KIT_BLOCKS, kitItem } from './kit.js';
import { M, BASE, AHEAD, PRESS, DIRS, createCircuit, dirOf, yawOf, isPart } from './pulse.js';

const STEP = 0.1, SHOW = 60, LIFT_UP = 24;      // seconds between two looks; how far parts are drawn; how far a lift carries
const ON = 0x5ff5d6, DIM = 0x2a5d58, STEEL = 0x4a5262, DARK = 0x2b313c, BRASS = 0xc0873f, COPPER = 0xa8633a, PALE = 0xdfe5ec;
const HOW = {
  [M.BUTTON]: 'الزر: وجّه عليه واضغط زر البناء. يعطي نبضة 3 ثواني لكل شي ملاصق له أو واصله سلك.',
  [M.LEVER]: 'ذراع التشغيل: ضغطة تشغّل وتبقى، وضغطة تطفي.',
  [M.PLATE]: 'بلاطة الدعس: تشتغل لما يمشي عليها أحد، حتى الحيوانات والوحوش.',
  [M.WIRE]: 'سلك النبض: حطّه على الأرض من الزر لين الآلة. يوصل أي مسافة، ويطلع وينزل درجة.',
  [M.LAMP]: 'ليت النبض: يضوّي لما يوصله نبض.',
  [M.GATE]: 'بوابة النبض: تنفتح لما يوصلها نبض، وكل المكعبات المتلاصقة منها تنفتح مع بعض.',
  [M.JUMP]: 'النطّاطة: لما يوصلها نبض ترمي اللي فوقها لفوق.',
  [M.LIFT]: 'مصعد النور: لما يوصله نبض يرفع اللي يوقف فيه لين السقف. اطلع منه يمين أو يسار، والنزول بزر الجلوس.',
  [M.SPIKES]: 'فخ الشوك: لما يوصله نبض يطلع شوكه ويعوّر أي أحد فوقه.',
  [M.TICK1]: 'النبّاض: يدق لحاله كل شوي. اضغط عليه تغيّر سرعته.',
  [M.NOT]: 'العاكس: يعطي نبض قدّامه لما ما يوصله نبض، ويوقف لما يوصله.',
  [M.AND]: 'شرط الاثنين: يعطي نبض قدّامه لما يوصله نبض من جهتين مع بعض.',
  [M.MEM]: 'الذاكرة: نبضة تشغّلها وتبقى، والنبضة الثانية تطفيها. تعطي قدّامها.',
  [M.BELL]: 'الجرس: يدق كل ما يوصله نبض.',
  [M.SENSOR]: 'العين الحارسة: تعطي نبض لما يقرّب منها أي أحد.',
  [M.DART]: 'رامي السهام: كل نبضة يرمي سهم للجهة اللي قدّامه.',
  [M.REAPER]: 'الحصّاد: كل نبضة يحصد الزرع الناضج اللي حوله ويزرعه من جديد. حط جنبه صندوق يجمع فيه.',
};
const SPEED = { [M.TICK1]: 'كل ثانية', [M.TICK2]: 'كل ثانيتين', [M.TICK4]: 'كل 4 ثواني' };

/** The boxes a part is drawn with: [x, y, z, w, h, d, colour, shines], from the middle of the cell's floor, facing dir 0. */
export function shapeOf(p, arms) {
  const on = p.on, g = on ? ON : DIM;
  switch (BASE[p.id] || p.id) {
    case M.WIRE: {
      const out = [[0, 0.025, 0, 0.26, 0.05, 0.26, COPPER], [0, 0.055, 0, 0.14, 0.02, 0.14, g, on]];
      for (const a of arms) {
        const [dx, , dz] = DIRS[a.d];
        if (a.d < 4) { out.push([dx * 0.31, 0.025, dz * 0.31, dx ? 0.38 : 0.2, 0.05, dz ? 0.38 : 0.2, COPPER], [dx * 0.28, 0.055, dz * 0.28, dx ? 0.44 : 0.08, 0.02, dz ? 0.44 : 0.08, g, on]); if (a.up) out.push([dx * 0.48, 0.5, dz * 0.48, dx ? 0.04 : 0.2, 1, dz ? 0.04 : 0.2, COPPER], [dx * 0.455, 0.53, dz * 0.455, dx ? 0.02 : 0.08, 1, dz ? 0.02 : 0.08, g, on]); }
        else out.push([0, 0.5, 0, 0.16, 1, 0.16, COPPER], [0, 0.5, 0, 0.18, 0.9, 0.06, g, on]);
      }
      return out;
    }
    case M.BUTTON: return [[0, 0.14, 0, 0.74, 0.28, 0.74, STEEL], [0, 0.31, 0, 0.56, 0.06, 0.56, BRASS], [0, on ? 0.35 : 0.41, 0, 0.36, 0.14, 0.36, on ? ON : 0x35b39c, on]];
    case M.LEVER: { const s = p.id === M.LEVER_ON ? -1 : 1; return [[0, 0.12, 0, 0.7, 0.24, 0.7, STEEL], [0, 0.26, 0, 0.3, 0.06, 0.6, BRASS], [0, 0.38, s * 0.09, 0.09, 0.22, 0.09, COPPER], [0, 0.56, s * 0.17, 0.09, 0.2, 0.09, COPPER], [0, 0.72, s * 0.23, 0.18, 0.18, 0.18, on ? ON : 0x35b39c, on]]; }
    case M.PLATE: return [[0, on ? 0.02 : 0.045, 0, 0.92, on ? 0.04 : 0.09, 0.92, 0x9aa3ae], ...[[0, 0.36], [0, -0.36]].flatMap(([a, b]) => [[a, on ? 0.045 : 0.095, b, 0.8, 0.02, 0.06, g, on], [b, on ? 0.045 : 0.095, a, 0.06, 0.02, 0.8, g, on]])];
    case M.LAMP: { const out = [[0, 0.5, 0, 0.88, 0.88, 0.88, on ? 0xffe2a0 : 0x7a6a45, on], [0, 0.05, 0, 1, 0.1, 1, DARK], [0, 0.95, 0, 1, 0.1, 1, DARK]]; for (const x of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) out.push([x, 0.5, z, 0.1, 0.8, 0.1, DARK]); return out; }
    case M.GATE: {
      if (p.id === M.GATE_OPEN) { const out = []; for (const x of [-0.46, 0.46]) for (const y of [0.04, 0.96]) for (const z of [-0.46, 0.46]) out.push([x, y, z, 0.08, 0.08, 0.08, ON, true]); return out; }
      return [[0, 0.5, 0, 0.96, 0.96, 0.96, 0x35686e], [0, 0.2, 0, 1, 0.12, 1, BRASS], [0, 0.8, 0, 1, 0.12, 1, BRASS], [0, 0.5, 0, 0.99, 0.08, 0.99, DIM]];
    }
    case M.JUMP: { const y = on ? 0.4 : 0.17; return [[0, 0.05, 0, 0.92, 0.1, 0.92, STEEL], [0, y / 2 + 0.03, 0, 0.3, y, 0.3, BRASS], [0, y, 0, 0.78, 0.08, 0.78, 0xee8a3a], [0, y + 0.045, 0, 0.44, 0.02, 0.12, g, on], [0, y + 0.045, 0, 0.12, 0.02, 0.44, g, on]]; }
    case M.LIFT: return [[0, 0.04, 0, 0.96, 0.08, 0.96, STEEL], [0, 0.09, 0, 0.6, 0.03, 0.6, on ? 0xa9d2ff : 0x35527a, on], ...[[0, 0.4], [0, -0.4]].flatMap(([a, b]) => [[a, 0.09, b, 0.86, 0.04, 0.07, BRASS], [b, 0.09, a, 0.07, 0.04, 0.86, BRASS]])];
    case M.SPIKES: { const out = [[0, 0.03, 0, 0.96, 0.06, 0.96, STEEL]], h = on ? 0.7 : 0.09; for (const x of [-0.3, 0, 0.3]) for (const z of [-0.3, 0, 0.3]) out.push([x, h / 2, z, 0.11, h, 0.11, PALE], ...(on ? [[x, h + 0.06, z, 0.05, 0.14, 0.05, 0xffffff]] : [])); return out; }
    case M.TICK1: { const n = p.id === M.TICK1 ? 1 : p.id === M.TICK2 ? 2 : 4, out = [[0, 0.22, 0, 0.84, 0.44, 0.84, STEEL], [0, 0.46, 0, 0.66, 0.05, 0.66, 0xe6c040], [0, 0.5, 0, 0.22, 0.05, 0.22, g, on]]; for (let i = 0; i < n; i++) out.push([[-0.24, 0.24, -0.24, 0.24][i], 0.5, [-0.24, 0.24, 0.24, -0.24][i], 0.1, 0.05, 0.1, DARK]); return out; }
    case M.NOT: case M.AND: case M.MEM: {
      const c = p.id === M.NOT ? 0xe0568a : p.id === M.AND ? 0x4a8ae8 : 0xd9b23a, o = p.out ? ON : DIM, y = 0.21;
      return [[0, 0.08, 0, 0.92, 0.16, 0.92, STEEL], [0, 0.17, 0, 0.8, 0.05, 0.8, c],
        [0, y, -0.05, 0.12, 0.03, 0.5, o, p.out], [0, y, -0.36, 0.12, 0.03, 0.12, o, p.out], [-0.11, y, -0.25, 0.12, 0.03, 0.12, o, p.out], [0.11, y, -0.25, 0.12, 0.03, 0.12, o, p.out],
        ...(p.id === M.AND ? [[-0.28, y, 0.2, 0.14, 0.04, 0.14, PALE], [0.28, y, 0.2, 0.14, 0.04, 0.14, PALE]] : p.id === M.NOT ? [[0, y, 0.3, 0.4, 0.04, 0.1, PALE]] : [[0, y, 0.26, 0.3, 0.05, 0.3, o, p.out]])];
    }
    case M.BELL: return [[-0.4, 0.45, 0, 0.1, 0.9, 0.14, 0x6a4629], [0.4, 0.45, 0, 0.1, 0.9, 0.14, 0x6a4629], [0, 0.92, 0, 0.96, 0.1, 0.16, 0x6a4629], [0, 0.72, 0, 0.28, 0.26, 0.28, 0xf0bd3f], [0, 0.52, 0, 0.42, 0.2, 0.42, 0xf0bd3f], [0, 0.4, 0, 0.54, 0.08, 0.54, 0xd79a22], [0, 0.32, 0, 0.12, 0.12, 0.12, on ? ON : 0x7a5a10, on]];
    case M.SENSOR: return [[0, 0.06, 0, 0.6, 0.12, 0.6, DARK], [0, 0.22, 0, 0.18, 0.3, 0.18, BRASS], [0, 0.64, 0, 0.62, 0.62, 0.62, 0x4b3a78], [0, 0.64, 0, 0.66, 0.26, 0.4, PALE], [0, 0.64, 0, 0.4, 0.26, 0.66, PALE], [0, 0.64, 0, 0.7, 0.18, 0.18, on ? ON : 0x8a5fe0, on], [0, 0.64, 0, 0.18, 0.18, 0.7, on ? ON : 0x8a5fe0, on]];
    case M.DART: return [[0, 0.5, 0, 0.98, 0.98, 0.98, 0x6b727c], [0, 0.5, -0.48, 0.56, 0.56, 0.06, BRASS], [0, 0.5, -0.5, 0.36, 0.36, 0.06, 0x101318], [0, 0.99, -0.2, 0.1, 0.02, 0.5, g, on]];
    case M.REAPER: return [[0, 0.3, 0, 0.94, 0.6, 0.94, 0x4d8339], [0, 0.62, 0, 0.98, 0.06, 0.98, BRASS], [0, 0.7, 0, 0.12, 0.16, 0.12, STEEL], [0, 0.78, 0, on ? 0.14 : 0.94, 0.04, on ? 0.94 : 0.14, PALE], [0, 0.78, 0, on ? 0.6 : 0.14, 0.045, on ? 0.14 : 0.6, PALE], [0, 0.3, -0.48, 0.5, 0.2, 0.04, g, on]];
    default: return [];
  }
}
/** A box turned to one of the four ways. */
const turned = (b, dir) => { let [x, y, z, w, h, d, c, s] = b; for (let i = 0; i < dir; i++) { [x, z] = [-z, x]; [w, d] = [d, w]; } return [x, y, z, w, h, d, c, s]; };

export function createMachines({ play, kit, net }) {
  const st = play.state, w = kit.world, scene = kit.scene;
  const guest = () => !!(net && net.role === 'guest');
  const life = () => (window.__GAME_LIFE && window.__GAME_LIFE.life) || null;
  const doorAt = (x, y, z) => { const d = KIT_BLOCKS[w.get(x, y, z)]; return d && d.door ? x + ',' + (d.door === 2 ? y - 1 : y) + ',' + z : null; };
  const c = createCircuit({ doorAt });
  let told = {}, stale = true;
  try { told = JSON.parse(window.localStorage.getItem('bw-machines-told') || '{}') || {}; } catch (e) { told = {}; }

  // ---- parts come and go with the blocks of the world
  const placed0 = kit.placed.bind(kit), broke0 = kit.broke.bind(kit), interact0 = kit.interact.bind(kit);
  kit.placed = (x, y, z, id, yaw) => {
    placed0(x, y, z, id, yaw);
    if (!isPart(id)) { if (KIT_BLOCKS[id] && KIT_BLOCKS[id].door) c.touch(); return; }
    kit.glow.delete(x + ',' + y + ',' + z);
    c.add(x, y, z, id, yaw); stale = true;
  };
  kit.broke = (h) => { broke0(h); if (c.remove(h.x, h.y, h.z)) stale = true; };
  /** Another state of the same part: here, in the save, and (told) for the others. */
  function setState(p, id, tell) {
    kit.setBlock(p.x, p.y, p.z, id);
    p.id = id; if (id === M.MEM || id === M.MEM_ON) p.out = id === M.MEM_ON;
    c.touch(); stale = true;
    if (net) for (let i = net.log.length - 1; i >= 0; i--) { const a = net.log[i]; if (a[1] === p.x && a[2] === p.y && a[3] === p.z) { if (a[0] === 'put') net.log[i] = [...a.slice(0, 4), id, ...a.slice(5)]; break; } }
    if (tell && net && net.role) net.say(null, { t: 'mset', x: p.x, y: p.y, z: p.z, id });
  }
  const beside = (x, z, y, r) => Math.hypot(x - st.pos.x, z - st.pos.z) < r && Math.abs(y - st.pos.y) < r;
  const sound = (name, p, r = 20, arg) => { if (play.sound && play.sound[name] && beside(p.x + 0.5, p.z + 0.5, p.y, r)) play.sound[name](arg); };
  function press(p, tell) { p.hold = PRESS; sound('click', p, 14, true); if (tell && net && net.role) net.say(null, { t: 'mpress', x: p.x, y: p.y, z: p.z }); }
  kit.interact = (h) => {
    const p = h && isPart(h.id) ? c.at(h.x, h.y, h.z) : null;
    if (!p) return interact0(h);
    if (p.id === M.BUTTON) press(p, true);
    else if (p.id === M.LEVER || p.id === M.LEVER_ON) { sound('click', p, 14, p.id === M.LEVER); setState(p, p.id === M.LEVER ? M.LEVER_ON : M.LEVER, true); }
    else if (SPEED[p.id]) { setState(p, p.id === M.TICK1 ? M.TICK2 : p.id === M.TICK2 ? M.TICK4 : M.TICK1, true); sound('click', p, 14, true); play.notice('النبّاض يدق ' + SPEED[p.id] + '.', false, 1800); }
    else return null;                                    // the rest have nothing to press: the button builds against them
    st.worked = (st.worked || 0) + 1;
    return 'door';
  };
  if (net) {
    const cellOf = (m) => (m && [m.x, m.y, m.z].every(Number.isInteger) ? c.at(m.x, m.y, m.z) : null);
    net.on('mpress', (m) => { const p = cellOf(m); if (!p || p.id !== M.BUTTON) return; press(p, false); if (net.role === 'host') net.say(null, { t: 'mpress', x: p.x, y: p.y, z: p.z }); });
    net.on('mset', (m) => { const p = cellOf(m); if (!p || !isPart(m.id) || (BASE[m.id] || m.id) !== (BASE[p.id] || p.id) || m.id === p.id || m.id === M.GATE_OPEN || m.id === M.GATE) return; setState(p, m.id, net.role === 'host'); });
    net.on('mclock', (m) => { if (net.role === 'guest' && Number.isFinite(m.c)) c.clock = m.c; });
  }
  // the first of each kind the player puts down says how it works
  play.onTick(() => {
    const s = st.slots[st.sel], id = s && s.id;
    if (!id || !HOW[id] || told[id] || !(st.put && st.put[id])) return;
    told[id] = 1; try { window.localStorage.setItem('bw-machines-told', JSON.stringify(told)); } catch (e) { /* told again next time */ }
    play.notice(HOW[id], false, 7000);
  });

  // ---- what the parts do
  const everyone = () => { const out = [{ x: st.pos.x, y: st.pos.y, z: st.pos.z, me: true }]; if (net) for (const o of net.others.values()) if (o.s) out.push(o); return out; };
  const inCell = (q, x, y, z, h = 1.8) => Math.floor(q.x) === x && Math.floor(q.z) === z && q.y + h > y && q.y < y + 1;
  const touches = (q, x, y, z) => q.x + 0.3 > x && q.x - 0.3 < x + 1 && q.z + 0.3 > z && q.z - 0.3 < z + 1 && q.y + 1.8 > y + 0.01 && q.y < y + 0.99;
  const late = new Set();                                // gates and doors that wait for someone to step out before they shut
  function gate(p, people) {
    const want = p.on ? M.GATE_OPEN : M.GATE;
    if (p.id === want) { late.delete(p); return; }
    if (want === M.GATE && people.some((q) => touches(q, p.x, p.y, p.z))) { late.add(p); return; }
    late.delete(p); p.id = want; kit.setBlock(p.x, p.y, p.z, want); stale = true;
  }
  const shutLater = new Set();
  function door(k, open) {
    const [x, y, z] = k.split(',').map(Number), d = KIT_BLOCKS[w.get(x, y, z)];
    if (!d || !d.door || !!d.open === open) { shutLater.delete(k); return; }
    kit.remoteDoor(x, y, z);
    const now = KIT_BLOCKS[w.get(x, y, z)];
    if (now && !!now.open === open) { shutLater.delete(k); sound('place', { x, y, z }); } else if (!open) shutLater.add(k);
  }
  const hurtMe = (d) => { const v = window.__GAME_VITALS; if (v) v.hurt(d); };
  const RIPE = [[K.CROP3, K.CROP0, [[K.WHEAT, 1], [K.SEEDS, 1]]], [K.CARROT0 + 3, K.CARROT0, [[K.CARROT, 2]]], [K.POTATO0 + 3, K.POTATO0, [[K.POTATO, 2]]]];
  function harvest(p) {
    let box = null;
    for (const [dx, dy, dz] of DIRS) if (w.get(p.x + dx, p.y + dy, p.z + dz) === K.CHEST) { box = kit.chestAt(p.x + dx, p.y + dy, p.z + dz); break; }
    if (!box && !beside(p.x + 0.5, p.z + 0.5, p.y, 12)) return 0;           // nobody to take it
    const got = new Map();
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -1; dy <= 1; dy++) {
      const x = p.x + dx, y = p.y + dy, z = p.z + dz, r = RIPE.find((q) => q[0] === w.get(x, y, z));
      if (!r) continue;
      play.put(x, y, z, r[1]);
      for (const [id, n] of r[2]) got.set(id, (got.get(id) || 0) + n);
    }
    for (const [id, n] of got) {
      const it = kitItem(id, n);
      if (box) { const pile = box.find((q) => q && q.id === id && q.n + n <= 999), i = box.indexOf(null); if (pile) pile.n += n; else if (i >= 0) box[i] = it; else play.give(it); } else play.give(it);
    }
    if (got.size) { st.reaped = (st.reaped || 0) + 1; sound('brk', p); }
    return got.size;
  }
  // the darts in the air
  const darts = [], dartGeo = new THREE.BoxGeometry(0.07, 0.07, 0.7), dartMat = new THREE.MeshBasicMaterial({ color: 0xf2e6c8 }), spare = [];
  function shoot(p) {
    const [dx, , dz] = DIRS[p.dir], m = spare.pop() || new THREE.Mesh(dartGeo, dartMat);
    m.visible = true; m.rotation.y = yawOf(p.dir); scene.add(m);
    darts.push({ m, x: p.x + 0.5 + dx * 0.7, y: p.y + 0.5, z: p.z + 0.5 + dz * 0.7, dx, dz, far: 0 });
    sound('swing', p, 24);
  }
  function fly(dt) {
    const l = life();
    for (let i = darts.length - 1; i >= 0; i--) {
      const d = darts[i]; let gone = false;
      for (let left = Math.min(1.5, 24 * dt); left > 0 && !gone; left -= 0.25) {
        const s = Math.min(0.25, left); d.x += d.dx * s; d.z += d.dz * s; d.far += s;
        const X = Math.floor(d.x), Y = Math.floor(d.y), Z = Math.floor(d.z);
        if (d.far > 18 || !w.inb(X, Y, Z) || play.isSolid(w.get(X, Y, Z))) { gone = true; break; }
        if (Math.abs(st.pos.x - d.x) < 0.4 && Math.abs(st.pos.z - d.z) < 0.4 && d.y > st.pos.y && d.y < st.pos.y + 1.8) { hurtMe(12); gone = true; break; }
        const e = l && l.ents.find((q) => !q.dead && Math.abs(q.x - d.x) < q.k.radius + 0.25 && Math.abs(q.z - d.z) < q.k.radius + 0.25 && d.y > q.y + (q.lift || 0) - 0.2 && d.y < q.y + (q.lift || 0) + Math.max(0.9, q.k.height) + 0.2);
        if (e) { if (!guest()) l.hurtEntity(e, 7); gone = true; }
      }
      d.m.position.set(d.x, d.y, d.z);
      if (gone) { scene.remove(d.m); spare.push(d.m); darts.splice(i, 1); }
    }
  }
  const reach = (p) => { let n = 1; while (n < LIFT_UP && p.y + n < w.sy && !play.isSolid(w.get(p.x, p.y + n, p.z))) n++; return n; };      // a lift ends under the first roof

  let t = 0, audit = 0, clockT = 0, biteT = 0;
  const lifts = [], pads = [], traps = [];
  function sense() {
    let people = null; const l = life();
    for (const p of c.parts.values()) {
      if (p.id !== M.PLATE && p.id !== M.SENSOR) continue;
      people ||= everyone();
      const X = p.x + 0.5, Z = p.z + 0.5;
      const here = p.id === M.PLATE
        ? people.some((q) => Math.abs(q.x - X) < 0.65 && Math.abs(q.z - Z) < 0.65 && q.y > p.y - 0.3 && q.y < p.y + 0.4) || (l && l.ents.some((e) => !e.dead && !(e.lift > 0.5) && Math.abs(e.x - X) < 0.6 && Math.abs(e.z - Z) < 0.6 && Math.abs(e.y - p.y) < 0.5))
        : people.some((q) => Math.hypot(q.x - X, q.y + 0.9 - p.y - 0.5, q.z - Z) < 4) || (l && l.ents.some((e) => !e.dead && Math.hypot(e.x - X, e.y - p.y, e.z - Z) < 4));
      if (here) { if (p.hold <= 0) sound('click', p, 10, true); p.hold = p.id === M.PLATE ? 0.6 : 0.5; }
    }
  }
  function step(dt) {
    sense();
    const people = everyone();
    if ((audit += dt) > 2) { audit = 0; for (const p of [...c.parts.values()]) if ((BASE[w.get(p.x, p.y, p.z)] || w.get(p.x, p.y, p.z)) !== (BASE[p.id] || p.id)) { c.remove(p.x, p.y, p.z); late.delete(p); stale = true; } }      // taken away some other way
    if (net && net.role === 'host' && (clockT += dt) > 5) { clockT = 0; net.say(null, { t: 'mclock', c: +c.clock.toFixed(2) }); }
    for (const p of [...late]) { if (c.at(p.x, p.y, p.z) === p) gate(p, people); else late.delete(p); }
    for (const k of [...shutLater]) door(k, false);
    const r = c.step(dt);
    if (!r) return;
    stale = true;
    let heard = false;
    for (const p of r.changed) {
      if (p.id === M.GATE || p.id === M.GATE_OPEN) { gate(p, people); if (!heard) { heard = true; sound('gate', p, 20, p.on); } }
      else if (p.id === M.LAMP) { if (p.on) kit.lit(p.x, p.y, p.z, M.LAMP); else kit.unlit(p.x, p.y, p.z); }
    }
    for (const p of r.rose) {
      if (p.id === M.BELL) sound('bell', p, 40);
      else if (p.id === M.DART) shoot(p);
      else if (p.id === M.REAPER) { if (!guest()) harvest(p); }
      else if ((p.id === M.MEM || p.id === M.MEM_ON) && !guest() && (p.id === M.MEM_ON) !== p.out) { const id = p.out ? M.MEM_ON : M.MEM; setState(p, id, true); }
    }
    for (const k of r.open) door(k, true);
    for (const k of r.shut) door(k, false);
  }

  // ---- drawing: every part near the player in two sets of boxes, the plain ones and the shining ones
  const box = new THREE.BoxGeometry(1, 1, 1), root = new THREE.Group(); scene.add(root);
  const sets = [new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.15 }), new THREE.MeshBasicMaterial({ toneMapped: false })].map((mat) => ({ mat, mesh: null, cap: 0, n: 0 }));
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x8fc4ff, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), beams = [];
  const _m = new THREE.Matrix4(), _c = new THREE.Color(), at = { x: 1e9, y: 0, z: 1e9 };
  function fill(set, list) {
    if (list.length > set.cap) { if (set.mesh) { root.remove(set.mesh); set.mesh.dispose(); } set.cap = Math.max(64, Math.ceil(list.length * 1.5)); set.mesh = new THREE.InstancedMesh(box, set.mat, set.cap); set.mesh.frustumCulled = false; set.mesh.castShadow = false; set.mesh.receiveShadow = false; set.mesh.setColorAt(0, _c.set(0xffffff)); root.add(set.mesh); }
    if (!set.mesh) return;
    list.forEach((b, i) => { _m.makeScale(b[3], b[4], b[5]); _m.setPosition(b[0], b[1], b[2]); set.mesh.setMatrixAt(i, _m); set.mesh.setColorAt(i, _c.set(b[6])); });
    set.mesh.count = list.length; set.mesh.visible = list.length > 0; set.mesh.instanceMatrix.needsUpdate = true; set.mesh.instanceColor.needsUpdate = true;
  }
  function armsOf(p) {
    const out = [];
    for (let d = 0; d < 5; d++) {
      const [dx, dy, dz] = DIRS[d], q = c.at(p.x + dx, p.y + dy, p.z + dz);
      const joins = q || (d < 4 && doorAt(p.x + dx, p.y + dy, p.z + dz) !== null);
      const up = d < 4 && c.at(p.x + dx, p.y + 1, p.z + dz), down = d < 4 && c.at(p.x + dx, p.y - 1, p.z + dz);
      if (d === 4 ? q && q.id === M.WIRE : joins || (up && up.id === M.WIRE) || (down && down.id === M.WIRE)) out.push({ d, up: !!(up && up.id === M.WIRE) });
    }
    return out;
  }
  function draw() {
    stale = false; at.x = Math.floor(st.pos.x); at.y = Math.floor(st.pos.y); at.z = Math.floor(st.pos.z);
    root.position.set(at.x, at.y, at.z);                 // the boxes are counted from here: far from the start a small number keeps them steady
    const plain = [], shine = []; let b = 0;
    lifts.length = pads.length = traps.length = 0;
    for (const p of c.parts.values()) {
      if (p.id === M.LIFT) { p.top = reach(p); lifts.push(p); } else if (p.id === M.JUMP) pads.push(p); else if (p.id === M.SPIKES) traps.push(p);
      if (Math.abs(p.x - at.x) > SHOW || Math.abs(p.z - at.z) > SHOW) continue;
      const dir = AHEAD.has(p.id) || p.id === M.DART || p.id === M.REAPER || p.id === M.LEVER || p.id === M.LEVER_ON ? p.dir : 0;
      for (const raw of shapeOf(p, p.id === M.WIRE ? armsOf(p) : [])) { const q = dir ? turned(raw, dir) : raw; (q[7] ? shine : plain).push([p.x - at.x + 0.5 + q[0], p.y - at.y + q[1], p.z - at.z + 0.5 + q[2], q[3], q[4], q[5], q[6]]); }
      if (p.id === M.LIFT && p.on) {
        const m = beams[b] || (beams[b] = new THREE.Mesh(box, beamMat)); if (!m.parent) root.add(m); b++;
        m.visible = true; m.scale.set(0.8, p.top, 0.8); m.position.set(p.x - at.x + 0.5, p.y - at.y + p.top / 2, p.z - at.z + 0.5);
      }
    }
    for (let i = b; i < beams.length; i++) beams[i].visible = false;
    fill(sets[0], plain); fill(sets[1], shine);
  }

  play.onTick((s, dt) => {
    if (dt <= 0 || (st.modal && !play.shared) || !c.parts.size) { if (stale && !c.parts.size) draw(); return; }
    t += dt;
    for (let n = 0; t >= STEP && n < 4; n++) { t -= STEP; step(STEP); }
    if (t > STEP) t = 0;
    if (stale || Math.abs(st.pos.x - at.x) > 12 || Math.abs(st.pos.z - at.z) > 12) draw();
    if (darts.length) fly(dt);
    // the lifts and the springs move the player's own body
    st.lifted = Math.max(0, (st.lifted || 0) - dt);
    if (!st.flying && !st.boat) {
      for (const p of lifts) {
        if (Math.floor(st.pos.x) !== p.x || Math.floor(st.pos.z) !== p.z || st.pos.y < p.y - 0.2 || st.pos.y > p.y + p.top + 0.5) continue;
        const room = p.y + p.top - 1.85 - st.pos.y, low = play.input.crouch || play.input.down;
        if (p.on && !low) { st.vel.y = room > 0.05 ? Math.min(5.5, room * 8 + 0.4) : 0.45; if (!st.lifted) sound('spring', p, 8); st.lifted = 1; }
        else if (st.vel.y < -4) st.vel.y = -4;            // let down gently
      }
      for (const p of pads) if (p.on && inCell(st.pos, p.x, p.y, p.z, 0.3) && st.vel.y < 6 && !(p.wait > st.time)) { st.vel.y = 14.6; st.onGround = false; p.wait = st.time + 0.4; sound('spring', p); }
    }
    if ((biteT -= dt) <= 0) {
      biteT = 0.5; const l = life();
      for (const p of traps) if (p.on) {
        if (inCell(st.pos, p.x, p.y, p.z, 0.2)) hurtMe(8);
        if (l && !guest()) for (const e of [...l.ents]) if (!e.dead && !(e.lift > 0.8) && Math.floor(e.x) === p.x && Math.floor(e.z) === p.z && Math.abs(e.y - p.y) < 0.9) l.hurtEntity(e, 4);
      }
    }
  });

  const api = {
    circuit: c, press, harvest, shoot, setState, get darts() { return darts; }, get shown() { return sets.map((q) => (q.mesh ? q.mesh.count : 0)); },
    put(x, y, z, id, dir = 0) { if (!w.inb(x, y, z)) return null; kit.setBlock(x, y, z, id); stale = true; return c.add(x, y, z, id, yawOf(dir)); },
    away(x, y, z) { c.remove(x, y, z); stale = true; },
    redraw() { stale = true; },
  };
  window.__GAME_MACHINES = api;
  return api;
}
