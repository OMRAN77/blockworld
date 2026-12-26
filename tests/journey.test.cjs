'use strict';
// v-blockworld-journey: رحلة الشظايا الخمس وملك الظل (shared/journey.js + shared/shadowking.js)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
/** القتال وحده بلا صفحة ولا رسم. */
const load = () => import('data:text/javascript,' + encodeURIComponent(read('shared/shadowking.js').replace(/^import .*$/gm, '').replace('drops: [[K.GEM, 4], [K.GOLD, 6]]', 'drops: []')));

async function ring() {
  const { createFight, HP, ARENA } = await load(), said = [], pil = [0, 0, 0, 0], p = { x: 4, y: 70, z: 6 }, c = { x: 0, y: 70, z: 0 };
  const f = createFight({ c, players: () => [p], tell: (k, d) => said.push([k, d]), pillars: { lit: () => pil.filter(Boolean).length, light: () => pil.fill(1) }, rnd: () => 0.5 });
  const e = { x: 0, y: 75, z: 0, yaw: 0, hp: HP };
  const run = (sec, until) => { for (let t = 0; t < sec; t += 1 / 60) { f.step(e, 1 / 60); assert.ok(Math.hypot(e.x, e.z) <= ARENA && e.y >= c.y - 0.01, 'ما يطلع من الساحة'); if (until && until()) return t; } return until ? null : sec; };
  return { f, e, p, pil, said, run, HP, n: (k) => said.filter((q) => q[0] === k).length };
}

test('يرمي كرات صوب اللاعب، وبعدها ينزل ويدوخ: وقت ضربه', async () => {
  const R = await ring();
  assert.ok(R.run(15, () => R.f.mode === 'stun') !== null, 'يطيح خلال 15 ثانية');
  assert.ok(R.n('orb') >= 3); assert.equal(R.n('wave'), 0);
  R.run(0.1); assert.equal(R.n('wave'), 1);
  const y = R.e.y; assert.equal(y, 70, 'على الأرض');
  let t = 0; while (R.f.mode === 'stun') { R.f.step(R.e, 1 / 60); t += 1 / 60; } assert.ok(t > 2.5, 'وقت يكفي للضرب: ' + t.toFixed(1));
  const o = R.said.find((q) => q[0] === 'orb')[1], d = [R.p.x - o.x, R.p.z - o.z]; assert.ok(o.vx * d[0] + o.vz * d[1] > 0, 'الكرة رايحة صوب اللاعب');
});

test('عند ثلثين صحته يحط درعه، وما ينكسر إلا بالأعمدة الأربعة', async () => {
  const R = await ring();
  R.e.hp = R.HP * 0.6; R.run(3); assert.equal(R.f.part, 2); assert.equal(R.f.guard, true); assert.deepEqual(R.pil, [1, 1, 1, 1]);
  R.pil[0] = R.pil[1] = R.pil[2] = 0; R.run(5); assert.equal(R.f.guard, true, 'عمود واحد يكفي للدرع');
  R.pil[3] = 0; R.run(0.1); assert.equal(R.f.guard, false); assert.equal(R.n('break'), 1);
  assert.ok(R.run(3, () => R.f.mode === 'stun') !== null, 'يطيح أول ما ينكسر الدرع');
});

test('آخر جزء: أسرع، وكل ضربة موجتين', async () => {
  const R = await ring();
  R.e.hp = R.HP * 0.6; R.run(1); R.pil.fill(0); R.run(5); R.e.hp = R.HP * 0.2; R.run(0.1); assert.equal(R.f.part, 3);
  R.run(20, () => R.f.mode === 'drift'); R.run(20, () => R.f.mode === 'stun'); const n = R.n('wave'); R.run(1.5); assert.equal(R.n('wave') - n, 2);
});

test('محد في الساحة: يوقف مكانه', async () => {
  const { createFight, HP } = await load(), e = { x: 1, y: 72, z: 1, yaw: 0, hp: HP };
  const f = createFight({ c: { x: 0, y: 70, z: 0 }, players: () => [], tell: () => assert.fail('ما يرمي على محد'), pillars: { lit: () => 0, light() {} } });
  for (let i = 0; i < 600; i++) f.step(e, 1 / 60); assert.deepEqual([e.x, e.y, e.z], [1, 72, 1]);
});

test('خمسة معابد لخمسة عوالم، والملك موجود في كلّ عالم وما يطلع لحاله', () => {
  const j = read('shared/journey.js'), keys = [...j.matchAll(/^  \{ key: '(\w+)', name: 'شظية/gm)].map((m) => m[1]);
  const isl = [...read('shared/voyage.js').matchAll(/key: '(\w+)', name:/g)].map((m) => m[1]);
  assert.deepEqual([...keys].sort(), ['barari', 'dhalam', 'dino', 'kawkab', 'waha']); for (const k of keys) { assert.ok(isl.includes(k), 'السفينة توديه: ' + k); assert.match(j, new RegExp('\\n    ' + k + ': \\{\\n      build\\(\\)')); }
  assert.match(read('shared/beasts.js'), /return \[\.\.\.dwellers\(world\), KING\]/); assert.match(read('shared/shadowking.js'), /key: 'shadowking'[^\n]*max: 0/);
  for (const f of ['styles/barari/main.js', 'styles/kawkab/main.js', 'styles/dhalam/main.js', 'styles/waha/game.js']) assert.match(read(f), /\.\.\.extraKinds\(/, f);
});

test('الشظايا تروح مع الحساب لجهاز ثاني، وتنجمع مع اللي فيه', () => {
  const save = read('shared/save.js'); assert.match(save, /trip: window\.__GAME_JOURNEY \?/); assert.match(save, /__GAME_JOURNEY\.merge\(d\.trip\)/);
});

test('اللي حطّته اللعبة ما ينكسر، والجائزة لبس موجود', () => {
  const play = read('shared/play.js'); assert.match(play, /inp\.dig && h && h\.y > 0 && !guarded\(/); assert.match(play, /if \(guarded\(x, y, z\)\) return false;/);
  assert.match(read('shared/journey.js'), /wardrobe\.grant\('sunguard'\)/); assert.match(read('shared/outfits.js'), /key: 'sunguard'/);
});
