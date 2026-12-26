'use strict';
// v-blockworld-machines: الآلات والأزرار (shared/pulse.js + shared/machines.js)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const load = () => import('data:text/javascript,' + encodeURIComponent(read('shared/pulse.js')));
const run = (c, s) => { const out = []; for (let t = 0; t < s - 1e-6; t += 0.1) { const r = c.step(0.1); if (r) out.push(r); } return out; };
const EAST = -Math.PI / 2;

test('الزر يفتح البوابة عن طريق السلك، وترجع تسكّر لحالها', async () => {
  const { createCircuit, M, PRESS } = await load(), c = createCircuit();
  const b = c.add(0, 5, 0, M.BUTTON);
  for (let x = 1; x < 200; x++) c.add(x, 5, 0, M.WIRE);
  const g = [c.add(200, 5, 0, M.GATE), c.add(200, 6, 0, M.GATE), c.add(200, 7, 0, M.GATE), c.add(200, 7, 1, M.GATE)];
  run(c, 0.3); assert.ok(g.every((p) => !p.on));
  b.hold = PRESS; run(c, 0.3); assert.ok(g.every((p) => p.on), '200 مكعب سلك، والبوابة كلها مع بعض');
  run(c, PRESS + 0.3); assert.ok(g.every((p) => !p.on));
});

test('السلك يطلع وينزل درجة، وينقطع إذا انكسر منه واحد', async () => {
  const { createCircuit, M } = await load(), c = createCircuit();
  c.add(0, 5, 0, M.LEVER_ON); c.add(1, 5, 0, M.WIRE); c.add(2, 6, 0, M.WIRE); c.add(3, 5, 0, M.WIRE);
  const l = c.add(4, 5, 0, M.LAMP);
  run(c, 0.2); assert.equal(l.on, true);
  c.remove(2, 6, 0); run(c, 0.2); assert.equal(l.on, false);
  c.add(2, 5, 0, M.WIRE); run(c, 0.2); assert.equal(l.on, true);
  c.add(0, 5, 0, M.LEVER); run(c, 0.2); assert.equal(l.on, false, 'الذراع نزل');
});

test('العاكس و«الاثنين» والذاكرة', async () => {
  const { createCircuit, M } = await load();
  let c = createCircuit(); c.add(1, 5, 0, M.NOT, EAST); let l = c.add(2, 5, 0, M.LAMP);
  run(c, 0.4); assert.equal(l.on, true, 'ما يوصله نبض: يعطي');
  c.add(0, 5, 0, M.LEVER_ON); run(c, 0.4); assert.equal(l.on, false);
  c = createCircuit(); c.add(1, 5, 0, M.AND, EAST); l = c.add(2, 5, 0, M.LAMP); c.add(1, 5, 1, M.LEVER_ON);
  run(c, 0.4); assert.equal(l.on, false, 'واحد ما يكفي');
  c.add(1, 5, -1, M.LEVER_ON); run(c, 0.4); assert.equal(l.on, true);
  c = createCircuit(); const m = c.add(1, 5, 0, M.MEM, EAST), b = c.add(0, 5, 0, M.BUTTON); l = c.add(2, 5, 0, M.LAMP);
  b.hold = 0.3; run(c, 1); assert.equal(l.on, true, 'ضغطة تشغّل وتبقى'); assert.equal(m.out, true);
  b.hold = 0.3; run(c, 1); assert.equal(l.on, false, 'وضغطة تطفي');
});

test('النبّاض يدق بوقته، والحلقة تنبض وما تعلّق', async () => {
  const { createCircuit, M } = await load();
  let c = createCircuit(); c.add(0, 5, 0, M.TICK1); const bell = c.add(1, 5, 0, M.BELL);
  let rings = 0; for (const r of run(c, 10)) if (r.rose.includes(bell)) rings++;
  assert.ok(rings >= 4 && rings <= 6, 'دق ' + rings);
  c = createCircuit(); c.add(0, 5, 0, M.NOT, EAST);
  for (const [x, z] of [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) c.add(x, 5, z, M.WIRE);
  const n = run(c, 5).length; assert.ok(n > 10 && n <= 50);
});

test('الباب الخشبي ينفتح ويتسكّر بالنبض، وتغيير الحالة ما ينسى الاتجاه', async () => {
  const { createCircuit, M, dirOf, yawOf } = await load(), c = createCircuit({ doorAt: (x, y, z) => (x === 2 && z === 0 && (y === 5 || y === 6) ? '2,5,0' : null) });
  const b = c.add(1, 5, 0, M.BUTTON); b.hold = 0.5;
  const all = run(c, 1.5);
  assert.deepEqual(all.flatMap((r) => r.open), ['2,5,0']); assert.deepEqual(all.flatMap((r) => r.shut), ['2,5,0']);
  for (let d = 0; d < 4; d++) assert.equal(dirOf(yawOf(d)), d);
  assert.equal(run(c, 3).length, 0, 'ساكن: ما في شغل');
});

test('المصعد العريض يشتغل مع بعض، و«force» يشغّل بدون نبض', async () => {
  const { createCircuit, M } = await load(), c = createCircuit();
  c.add(0, 5, 0, M.LEVER_ON);
  const l = []; for (let x = 1; x < 4; x++) for (let z = 0; z < 3; z++) l.push(c.add(x, 5, z, M.LIFT));
  const g = c.add(9, 5, 0, M.GATE), g2 = c.add(9, 6, 0, M.GATE), s = c.add(10, 5, 0, M.SPIKES);
  run(c, 0.3); assert.ok(l.every((p) => p.on)); assert.equal(g.on, false);
  g.force = true; c.touch(); run(c, 0.3); assert.ok(g.on && g2.on); assert.equal(s.on, false, 'البوابة ما تشغّل اللي جنبها');
  g.force = false; run(c, 0.3); assert.ok(!g.on && !g2.on);
});

test('ألف قطعة تنحسب بسرعة', async () => {
  const { createCircuit, M } = await load(), c = createCircuit();
  c.add(0, 5, 0, M.TICK1); for (let i = 1; i < 1500; i++) c.add(i, 5, 0, M.WIRE);
  run(c, 1); const t = performance.now(); run(c, 10); assert.ok(performance.now() - t < 400, 'عشر ثواني لعب');
});
