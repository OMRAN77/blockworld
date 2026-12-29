'use strict';
// v-blockworld-ease: التخفيف التلقائيّ للعوالم الثقيلة (shared/ease.js + shared/play.js)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
global.window = {};
const load = () => import('data:text/javascript,' + encodeURIComponent(read('shared/ease.js')));

function lake() {
  const rt = { width: 640, height: 360 }, seen = [];
  const water = { material: { uniforms: { uDim: { value: 1 } } }, getRenderTarget: () => rt, onBeforeRender(r, scene) { seen.push(scene.children.filter((o) => o.visible).map((o) => o.name)); } };
  const obj = (name, isLight = false) => ({ name, visible: true, isLight });
  const sky = obj('sky'), scene = { matrixWorldAutoUpdate: true, children: [sky, obj('world'), obj('lamp', true)] };
  const cam = { position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } };
  return { water, seen, sky, scene, cam, rt, frame: () => water.onBeforeRender(null, scene, cam) };
}

test('انعكاس البحيرة ينرسم مرّة كلّ ثلاث إطارات، وفورًا إذا تحرّك اللاعب أو تغيّر المقاس', async () => {
  const { easeLake } = await load();
  window.__GAME_QUALITY = { mode: 'balanced', detail: 0 };
  const L = lake(); easeLake(L.water, { keep: [L.sky] });
  for (let i = 0; i < 9; i++) L.frame();
  assert.equal(L.seen.length, 3);
  assert.deepEqual(L.seen[0], ['sky', 'world', 'lamp'], 'بدون تخفيف ينعكس كلّ شيء');
  L.frame(); const n = L.seen.length;
  L.cam.position.x = 5; L.frame(); assert.equal(L.seen.length, n + 1);
  L.rt.width = 320; L.frame(); assert.equal(L.seen.length, n + 2);
  assert.equal(L.scene.matrixWorldAutoUpdate, true, 'يرجع كما كان');
  window.__GAME_QUALITY = { mode: 'sharp', detail: 0 };
  const S = lake(); easeLake(S.water, { keep: [S.sky] });
  for (let i = 0; i < 5; i++) S.frame();
  assert.equal(S.seen.length, 5, '«واضحة دايم» ترسمه كلّ إطار');
});

test('على جهاز بطيء ينعكس الباقي في keep فقط، والأنوار ما تنطفي، وكلّ شيء يرجع ظاهر', async () => {
  const { easeLake } = await load();
  window.__GAME_QUALITY = { mode: 'balanced', detail: 1 };
  const L = lake(); easeLake(L.water, { keep: [L.sky], dim: 0.3 });
  L.frame();
  assert.deepEqual(L.seen[0], ['sky', 'lamp']);
  assert.equal(L.water.material.uniforms.uDim.value, 0.3);
  assert.ok(L.scene.children.every((o) => o.visible));
  window.__GAME_QUALITY.detail = 0; L.frame();
  assert.equal(L.water.material.uniforms.uDim.value, 1, 'رجوع الدرجة يبان في نفس الإطار');
});

test('التوهّج بنصف المقاس، والتنعيم ينزل مع الدرجة ويرجع', async () => {
  const { easePost } = await load();
  let freed = 0; const sizes = [];
  const t = () => ({ samples: 4, dispose() { freed++; } });
  const composer = { renderTarget1: t(), renderTarget2: t(), _width: 1000, _height: 500, _pixelRatio: 1 }, bloom = { enabled: true, setSize: (w, h) => sizes.push([w, h]) };
  window.__GAME_QUALITY = { mode: 'balanced', detail: 0 };
  const apply = easePost({ composer, bloom });
  apply(); apply();
  assert.deepEqual(sizes, [[500, 250]]); assert.equal(freed, 0);
  window.__GAME_QUALITY.detail = 2; apply();
  assert.equal(bloom.enabled, false); assert.equal(composer.renderTarget2.samples, 0); assert.equal(freed, 2);
  window.__GAME_QUALITY = { mode: 'sharp', detail: 0 }; apply();
  assert.equal(bloom.enabled, true); assert.equal(composer.renderTarget1.samples, 4); assert.deepEqual(sizes.at(-1), [1000, 500]);
});

test('العالمان اللي فيهم بحيرة عاكسة يستعملون التخفيف، والدرجة تنحفظ لكلّ عالم وكرت شاشة', () => {
  for (const w of ['kawkab', 'dhalam']) { const s = read(`styles/${w}/main.js`); assert.match(s, /easeLake\(/, w); assert.match(s, /applyEase\(\);/, w); assert.match(s, /\* detailNow\(\)/, w); }
  const play = read('shared/play.js');
  assert.match(play, /'bw-ease ' \+ window\.location\.pathname \+ ' ' \+ gpu/);
  assert.match(play, /get detail\(\) \{ return res\.mode === 'sharp' \? 0 : /);
  const k = read('styles/kawkab/main.js');
  assert.match(k, /shadowMap\.autoUpdate = false/);
  for (const on of ['onBreak(h) { shadowsChanged();', 'onPlace(x, y, z, id) { shadowsChanged();']) assert.ok(k.includes(on), on);
});

test('النور البعيد أو الطافي ما ينحسب على أي سطح (shared/lean.js)، وكلّ العوالم تستعمله', async () => {
  const src = read('shared/lean.js'), { leaner } = await import('data:text/javascript,' + encodeURIComponent(src.replace(/^import .*$/m, '').replace(/const next = [\s\S]*$/, '')));
  const lib = read('vendor/three.module.js') + read('vendor/three.core.js'), m = /var lights_fragment_begin = ("(?:[^"\\]|\\.)*")/.exec(lib);
  assert.ok(m, 'المكتبة فيها lights_fragment_begin'); const code = JSON.parse(m[1]), out = leaner(code);
  assert.ok(out, 'شكل المكتبة تغيّر: راجع shared/lean.js'); assert.equal(out.split('if ( directLight.visible )').length, 2);
  const at = out.indexOf('if ( directLight.visible )'); assert.ok(at > out.indexOf('NUM_POINT_LIGHTS; i ++') && at < out.indexOf('NUM_SPOT_LIGHTS; i ++'), 'للمصابيح بس');
  assert.equal(leaner('شي ثاني'), null);
  assert.match(read('shared/stage.js'), /import '\.\/lean\.js';/);
  assert.match(read('shared/play.js'), /inWork/, 'كرت الشاشة ما تتراكم عليه أكثر من صورتين');
});

test('«واحة» تخفّ تأثيراتها على الجهاز الضعيف، والعوالم اللي صورتها تجهز في المؤلّف ما تنعّم الشاشة مرتين', () => {
  assert.match(read('styles/waha/game.js'), /const applyEase = easePost\(rig\.post\);/);
  assert.match(read('styles/waha/game.js'), /onFrame\(st, dt\) \{\n      applyEase\(\);/);
  for (const w of ['waha', 'kawkab', 'dhalam']) assert.match(read(`styles/${w}/main.js`), /createStage\(\{[^}]*antialias: false \}\)/, w);
  assert.match(read('styles/kawkab/sky.js'), /if \(h > 0\.015 && h < 0\.42\) \{/, 'الغيوم تنحسب مكانها بس');
});

test('«كوكب»: الأرض ينرسم عمقها أول، والتلوين والإخراج مرحلة وحدة، والصورة نفسها', () => {
  const stream = read('shared/stream.js'), main = read('styles/kawkab/main.js');
  assert.match(stream, /const depthOnly = opts\.depthFirst \? new THREE\.MeshBasicMaterial\(\{ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 \}\) : null;/);
  assert.match(stream, /if \(depthOnly && b\.kind === 'solid'\) \{[^\n]*d\.renderOrder = -5;[^\n]*mesh\.add\(d\); \}/, 'قبل الرسم الكامل، وللمكعبات المصمتة بس');
  assert.match(main, /onMesh: worldSpaceUv, depthFirst: true,/);
  assert.ok(!main.includes('ShaderPass') && main.split('composer.addPass(').length === 4, 'ثلاث مراحل: الرسم، التوهّج، الإخراج');
  // the two lines of the library the merged pass is written into are still there
  const out = read('vendor/addons/shaders/OutputShader.js');
  assert.ok(out.includes('gl_FragColor = texture2D( tDiffuse, vUv );') && out.includes('varying vec2 vUv;'));
});

test('صورة الخريطة تنسوّى شوي شوي من بداية اللعب، وفتح صفحة المهام ما ينتظرها', () => {
  const adv = read('shared/adventure.js');
  assert.match(adv, /mapOf\(\) \{ return api\.mapImage \|\| null; \}/);
  assert.match(adv, /if \(\(J\.x & 15\) === 0 && performance\.now\(\) - t0 > ms\) \{[^\n]*return; \}/, 'بميزانية وقت لكل صورة، والساعة تنشاف كل 16 مكعب');
  assert.match(adv, /for \(; J\.z < AH; J\.z\+\+, J\.x = 0\) \{/, 'يكمل من نفس المكعب اللي وقف عنده');
  assert.match(adv, /play\.onTick\(\(s, dt\) => \{\n    mapStep\(mapJob\.wait \? 8 : 2\);/);
  assert.match(adv, /if \(api\.mapImage\) paintMap\(cv\); else mapJob\.wait = cv;/, 'اللي فتح قبل ما تجهز تنرسم له أول ما تجهز');
  assert.match(read('shared/gadgets.js'), /const img = adv\.mapOf \? adv\.mapOf\(\) : null;\n    if \(!img\) return;/);
  // the same thing in a real world: tools/steps/map.cjs opens the page before the picture is ready
  assert.match(adv, /mapRedo\(\) \{ api\.mapImage = null; mapJob\.z = mapJob\.x = 0;/);
  assert.match(read('tools/steps/map.cjs'), /a\.mapRedo\(\);[^\n]*\.click\(\);/);
});
