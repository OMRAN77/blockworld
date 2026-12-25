'use strict';
// v-blockworld-deer-hunt: الغزال في «الظلام» يلاحق اللاعب إلى أن يدخل بيته (shared/hunt.js)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const load = () => import('data:text/javascript,' + encodeURIComponent(read('shared/hunt.js')));

/** أرض مستوية على ارتفاع 10، والجدران تُضاف. */
async function field(homes) {
  const { createHunt, ...K } = await load();
  const cells = new Map(), key = (x, y, z) => x + ',' + y + ',' + z, said = [];
  const world = { sx: 128, sy: 40, sz: 128, inb: (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < 128 && y < 40 && z < 128, get: (x, y, z) => cells.get(key(x, y, z)) ?? (y < 10 ? 1 : 0) };
  const play = { state: { pos: { x: 64.5, y: 10, z: 64.5 } }, isSolid: (id) => id === 1, isLiquid: (id) => id === 2, notice: (t) => said.push(t) };
  const killed = [];
  global.window = { __GAME_LIFE: { monsters: true }, __GAME_DIFF: { mobs: 1 }, __GAME_RULES: { creative: false }, __GAME_VITALS: { kill: (t) => (killed.push(t), true) } };
  const hunt = createHunt({ play, world, homes });
  return { hunt, K, said, killed, p: play.state.pos, set: (x, y, z, id) => cells.set(key(x, y, z), id), deer: (x, z) => ({ x, y: 10, z, yaw: 0 }) };
}
const chase = (F, e, sec) => { for (let t = 0; t < sec; t += 1 / 30) { F.hunt.tick(1 / 30); F.hunt.run(e, F.p, 1 / 30); if (Math.hypot(e.x - F.p.x, e.z - F.p.z) < F.K.CATCH) return t; } return null; };

test('أسرع من المشي وأبطأ من الركض: اللي يركض ينجو', async () => {
  const { CHASE } = await load(), m = /walk: ([\d.]+), sprint: ([\d.]+)/.exec(read('shared/play.js'));
  assert.ok(CHASE > +m[1] && CHASE < +m[2]);
});

test('يوصل للاعب ويدور حول الجدار والماء', async () => {
  const F = await field();
  assert.ok(chase(F, F.deer(76.5, 64.5), 5) !== null, 'أرض مفتوحة');
  for (let z = 56; z <= 72; z++) for (let y = 10; y < 13; y++) F.set(70, y, z, 1);
  assert.ok(chase(F, F.deer(76.5, 64.5), 8) !== null, 'حول الجدار');
  for (let z = 50; z <= 80; z++) F.set(60, 9, z, 2);
  const e = F.deer(52.5, 64.5); let wet = false;
  for (let t = 0; t < 12; t += 1 / 30) { F.hunt.tick(1 / 30); F.hunt.run(e, F.p, 1 / 30); if (Math.floor(e.x) === 60 && e.z > 50 && e.z < 81) wet = true; }
  assert.equal(wet, false, 'ما يدخل الماء');
});

test('البيت: المخيّم، أو سقف وثلاثة جدران على الأقل', async () => {
  const F = await field([{ x: 20, z: 20, r: 7, y0: 8, y1: 18 }]);
  assert.equal(F.hunt.safe({ x: 22, y: 10, z: 22 }), true, 'المخيّم');
  assert.equal(F.hunt.safe({ x: 22, y: 30, z: 22 }), false, 'فوقه طاير');
  assert.equal(F.hunt.safe(F.p), false, 'العراء');
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) F.set(64 + dx, 13, 64 + dz, 1);
  assert.equal(F.hunt.safe(F.p), false, 'سقف بلا جدران');
  for (let d = -2; d <= 2; d++) for (let y = 10; y < 13; y++) { F.set(62, y, 64 + d, 1); F.set(66, y, 64 + d, 1); F.set(64 + d, y, 62, 1); }
  assert.equal(F.hunt.safe(F.p), true, 'بيت بابه مفتوح');
});

test('المسكة موت، وبعدها هدنة، وما في مطاردة بلا وحوش أو في السلمي أو الإبداعي', async () => {
  const F = await field(), a = {}, b = {};
  assert.equal(F.hunt.on(), false, 'هدنة أول اللعب');
  F.hunt.tick(F.K.GRACE + 1); assert.equal(F.hunt.on(), true);
  assert.equal(F.hunt.claim(a), true); assert.equal(F.hunt.claim(b), false, 'واحد يلاحق في المرة');
  assert.equal(F.said.length, 1);
  F.hunt.shut(a); assert.equal(F.said.length, 2, 'يقول له إنه في بيته'); assert.equal(F.hunt.claim(b), true);
  assert.equal(F.hunt.caught(), true); assert.equal(F.killed.length, 1); assert.equal(F.hunt.on(), false);
  F.hunt.tick(F.K.GRACE + 1);
  window.__GAME_LIFE.monsters = false; assert.equal(F.hunt.on(), false); window.__GAME_LIFE.monsters = true;
  window.__GAME_DIFF.mobs = 0; assert.equal(F.hunt.on(), false); window.__GAME_DIFF.mobs = 1;
  window.__GAME_RULES.creative = true; assert.equal(F.hunt.on(), false);
});

test('في «الظلام» فقط، والغزالان الاثنان يلاحقان', () => {
  const beasts = read('shared/beasts.js');
  assert.equal(beasts.match(/hunts: true/g).length, 1);
  assert.ok(beasts.indexOf('hunts: true') > beasts.indexOf("if (world === 'dhalam') return ["));
  assert.match(read('styles/dhalam/main.js'), /__GAME_HUNT = createHunt\(/);
  for (const w of ['kawkab', 'waha', 'barari', 'dino']) assert.ok(!read(`styles/${w}/main.js`).includes('createHunt'), w);
  assert.match(read('shared/friends.js'), /hunt\.run\(deer, st\.pos, dt\)/);
  assert.match(read('shared/net.js'), /m\.by === 'deer'\) l\.caught\(\)/, 'في الغرفة: صاحبها يحرّك الغزال والمسكة توصل للضيف');
});
