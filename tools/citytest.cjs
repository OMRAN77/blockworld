// node tools/citytest.cjs [outdir]  — «مدينتك الحقيقيّة» كما هي، ببدائل للمكتبات والخرائط الممنوعة من جلسات السحابة.
// Runs the real extras/real3d.html with the blocked libraries stood in for (three from vendor/, a flat stand-in for Google's tiles,
// Overpass answered from made-up data), to catch errors in the page's own code. The game's server answers 502 for OSM, as in production.
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
const js = (body) => ({ status: 200, contentType: 'text/javascript', body });
const TILES = `import * as THREE from 'three';
export class TilesRenderer { constructor() { this.group = new THREE.Group(); const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'); g.fillStyle = '#cdbb98'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#6b6b70'; for (let i = 0; i < 512; i += 64) { g.fillRect(i, 0, 10, 512); g.fillRect(0, i, 512, 10); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv) })); m.rotation.x = -Math.PI / 2; m.position.y = 3; this.group.add(m); // الظاهر خفيف للرسم والمخفيّ ثقيل للشعاع (مثل قطع Google اللي نزلت)
if (window.__heavy) { const hm = new THREE.MeshBasicMaterial({ color: 0x998866 }); for (let i = 0; i < 30; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000, i ? 150 : 40, i ? 150 : 40), hm); q.rotation.x = -Math.PI / 2; q.position.y = 3; q.visible = i === 0; this.group.add(q); } }
  this.group.updateMatrixWorld(true); this.stats = { visible: 60 }; this.errorTarget = 16; this.lruCache = { minBytesSize: 0, maxBytesSize: 0 }; this.parseQueue = { maxJobs: 5 }; }
  registerPlugin() {} setCamera() {} setResolutionFromRenderer() {} addEventListener() {} update() { this.group.updateMatrixWorld(true); } dispose() {} getAttributions() { return []; } }
export class EnvironmentControls { constructor() { this.enabled = true; } update() {} }`;
const PLUG = `export class GoogleCloudAuthPlugin {} export class GLTFExtensionsPlugin {} export class ReorientationPlugin {} export class TilesFadePlugin {}`;
const sq = (lat, lon, w, d) => { const k = Math.cos(lat * Math.PI / 180), a = w / 2 / (k * 111320), b = d / 2 / 110574; return [[lat - b, lon - a], [lat - b, lon + a], [lat + b, lon + a], [lat + b, lon - a], [lat - b, lon - a]].map(([la, lo]) => ({ lat: la, lon: lo })); };
function overpass(body) {
  const m = /around:(\d+),([\d.-]+),([\d.-]+)/.exec(decodeURIComponent(body)) || [0, 700, 25.079, 55.139], lat = +m[2], lon = +m[3], k = Math.cos(lat * Math.PI / 180);
  const at = (x, z) => [lat + z / 110574, lon - x / (k * 111320)];
  if (/building/.test(decodeURIComponent(body))) { const els = []; let id = 1; for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { if (!i && !j) continue; const [la, lo] = at(i * 70 + 25, j * 70 + 25), r = Math.hypot(i, j); els.push({ type: 'way', id: id++, tags: r < 2.5 ? { building: 'apartments', height: String(90 + ((i * 7 + j * 13 + 40) % 9) * 25) } : { building: 'yes', 'building:levels': String(2 + ((i + j + 20) % 6)) }, geometry: sq(la, lo, 34, 34) }); } return { elements: els }; }
  const els = []; for (let i = -5; i <= 5; i++) { const a = at(i * 70, -400), b = at(i * 70, 400), c = at(-400, i * 70), d = at(400, i * 70); els.push({ type: 'way', id: 900 + i, nodes: [1, 2], tags: { highway: 'residential' }, geometry: [{ lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] }] }, { type: 'way', id: 950 + i, nodes: [3, 4], tags: { highway: 'primary' }, geometry: [{ lat: c[0], lon: c[1] }, { lat: d[0], lon: d[1] }] }); } return { elements: els };
}
srv.listen(0, async () => {
  const port = srv.address().port, br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], asked = { osmServer: 0, overpass: 0, buildings: 0 };
  pg.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 400))); pg.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
  await pg.route('https://cdn.jsdelivr.net/**', (rt) => { const u = rt.request().url();
    if (/three@[\d.]+\/build\/three\.module\.js/.test(u)) return rt.fulfill(js(fs.readFileSync(path.join(ROOT, 'vendor/three.module.js'), 'utf8')));
    if (/three@[\d.]+\/build\/three\.core\.js/.test(u)) return rt.fulfill(js(fs.readFileSync(path.join(ROOT, 'vendor/three.core.js'), 'utf8')));
    if (/DRACOLoader/.test(u)) return rt.fulfill(js('export class DRACOLoader { setDecoderPath() { return this; } }'));
    if (/GLTFLoader/.test(u)) return rt.fulfill(js('export class GLTFLoader { load(u, ok, p, bad) { if (bad) bad(new Error("stand-in")); } }'));
    if (/RoomEnvironment/.test(u)) return rt.fulfill(js("import * as THREE from 'three'; export class RoomEnvironment extends THREE.Scene {}"));
    if (/index\.three\.js/.test(u)) return rt.fulfill(js(TILES));
    if (/index\.(core-plugins|three-plugins)\.js/.test(u)) return rt.fulfill(js(PLUG));
    return rt.fulfill({ status: 404, body: '' }); });
  await pg.route('**/api/system**', (rt) => { const u = rt.request().url();
    if (/maps-key/.test(u)) return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"key":"stand-in"}' });
    if (/action=osm/.test(u)) { asked.osmServer++; return rt.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"overpass_unavailable","detail":"HTTP 429"}' }); }
    return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"cars":[]}' }); });
  await pg.route(/overpass/, (rt) => { const b = rt.request().postData() || ''; asked.overpass++; if (/building/.test(decodeURIComponent(b))) asked.buildings++; return rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(overpass(b)) }); });
  if (process.env.CITY_HEAVY) await pg.addInitScript(() => { window.__heavy = true; });
  await pg.addInitScript(() => { window.__ft = []; let t = performance.now(); const f = (n) => { window.__ft.push(n - t); t = n; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await pg.goto(`http://127.0.0.1:${port}/extras/real3d.html?debug=1`);
  await pg.waitForTimeout(process.env.CITY_WAIT ? +process.env.CITY_WAIT : process.env.CITY_BENCH ? 12000 : 6000);
  const state = await pg.evaluate(() => ({ buttons: [...document.querySelectorAll('#bar button')].map((b) => b.textContent), stat: document.getElementById('lifeStat').textContent, msg: document.getElementById('msg').textContent }));
  await pg.screenshot({ path: path.join(process.argv[2] || __dirname, 'city-marina.png') });
  if (process.env.CITY_BENCH) {          // زمن الإطار على أوّل تحميل بس (النسخة المنشورة تعلّق فما تكمل الباقي)
    const ft0 = await pg.evaluate(() => { const a = window.__ft.slice(3).sort((x, y) => x - y); return { frames: a.length, medianMs: Math.round(a[a.length >> 1]), p95Ms: Math.round(a[Math.floor(a.length * 0.95)]), maxMs: Math.round(a[a.length - 1]) }; });
    console.log(JSON.stringify({ stat: state.stat, ft: ft0, errs })); await br.close(); srv.close(); return;
  }
  // the second city (برج خليفة): its parts, colours and roofs
  await pg.click('#bar button:nth-child(2)'); await pg.waitForTimeout(5000);
  const dt = await pg.evaluate(() => document.getElementById('lifeStat').textContent);
  await pg.screenshot({ path: path.join(process.argv[2] || __dirname, 'city-downtown.png') });
  await pg.evaluate(() => { const c = document.querySelector('canvas'); });
  // the car far from the middle (the owner's shot, 1 December: Sheikh Zayed Road, 1.3 km east of the Marina, no building round it)
  await pg.click('#bar button:nth-child(1)'); await pg.waitForTimeout(3500);
  const far = await pg.evaluate(async () => {
    const c = window.__city, was = c.build.state.total, built = c.build.state.built;
    c.build.near({ x: -1300, z: 0 }); await new Promise((r) => setTimeout(r, 4000));
    c.camera.position.set(-1300, 14, 90); c.camera.lookAt(-1300, 30, -400);
    await new Promise((r) => setTimeout(r, 2500));
    return { was, total: c.build.state.total, built: c.build.state.built, wasBuilt: built, status: c.build.state.status };
  });
  await pg.screenshot({ path: path.join(process.argv[2] || __dirname, 'city-far.png') });
  // a covered city: nothing is built over it
  await pg.click('#bar button:nth-child(6)'); await pg.waitForTimeout(3500);
  const ny = await pg.evaluate(() => document.getElementById('lifeStat').textContent);
  const ft = await pg.evaluate(() => { const a = window.__ft.slice(5).sort((x, y) => x - y); return { frames: a.length, medianMs: Math.round(a[a.length >> 1]), p95Ms: Math.round(a[Math.floor(a.length * 0.95)]), maxMs: Math.round(a[a.length - 1]) }; });
  console.log(JSON.stringify({ state, downtown: dt, far, ny, asked, errs, ft }, null, 1));
  await br.close(); srv.close();
});
