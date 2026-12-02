#!/usr/bin/env node
// node tools/citynet.cjs [outdir] — «مدينتك الحقيقيّة» مع الربع، في متصفّحين: صاحب الغرفة يفتحها، الثاني يدخل بالكود، الأوّل يدخّله،
// كل واحد يشوف سيّارة الثاني باسمه ولون فريقه، الكلام يوصل والكلمة الممنوعة نجوم، وسباق النقاط يحسب نقطة لفريق اللي وصل.
// وسيط الغرف الحقيقي (api/play-room.js) على تخزين في الذاكرة، والاتّصال بين المتصفّحين WebRTC حقيقي على هذا الجهاز.
// المكتبات الممنوعة من جلسات السحابة بدائل مثل tools/citytest.cjs؛ المدينة المارينا (مربّعاتها محفوظة في اللعبة).
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || path.join(ROOT, 'out', '_citynet');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
function memoryKV() {
  const data = new Map();
  const run = ([cmd, key, ...a]) => {
    if (cmd === 'RPUSH') { const l = data.get(key) || []; l.push(a[0]); data.set(key, l); return l.length; }
    if (cmd === 'RPOP') { const l = data.get(key) || []; return l.pop() ?? null; }
    if (cmd === 'LPOP') { const l = data.get(key) || []; const out = l.splice(0, Number(a[0])); return out.length ? out : null; }
    if (cmd === 'EXPIRE') return 1;
    if (cmd === 'DEL') return data.delete(key) ? 1 : 0;
    if (cmd === 'GET') return typeof data.get(key) === 'string' ? data.get(key) : null;
    if (cmd === 'ZADD') { const z = data.get(key) || new Map(); z.set(a[1], Number(a[0])); data.set(key, z); return 1; }
    if (cmd === 'ZREM') { const z = data.get(key); return z && z.delete(a[0]) ? 1 : 0; }
    if (cmd === 'ZREMRANGEBYSCORE') return 1;
    if (cmd === 'ZRANGE') return [];
    throw new Error('unexpected command ' + cmd);
  };
  const one = (f) => async (...a) => f(...a);
  return { kvGetRaw: one((k) => (typeof data.get(k) === 'string' ? data.get(k) : null)), kvSetRaw: one((k, v) => { data.set(k, String(v)); }), kvSetIfAbsent: one((k, v) => { if (data.has(k)) return false; data.set(k, String(v)); return true; }),
    kvIncr: one((k) => { const n = Number(data.get(k) || 0) + 1; data.set(k, String(n)); return n; }), kvExpire: one(() => {}), kvPipeline: async (cmds) => cmds.map(run) };
}
const TILES = `import * as THREE from 'three';
export class TilesRenderer { constructor() { this.group = new THREE.Group(); this.stats = { visible: 60 }; } registerPlugin() {} setCamera() {} setResolutionFromRenderer() {} addEventListener() {} update() {} dispose() {} getAttributions() { return []; } }
export class EnvironmentControls { constructor() { this.enabled = true; } update() {} }`;
const js = (body) => ({ status: 200, contentType: 'text/javascript', body });
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { act } = require(path.join(ROOT, 'api', 'play-room.js')), K = memoryKV();
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/api/play-room') { let body = ''; q.on('data', (c) => { body += c; }); q.on('end', async () => { let j = null; try { j = JSON.parse(body); } catch (e) { j = null; } const out = await act(j, '127.0.0.1', K); r.writeHead(out.status, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(out.json)); }); return; }
    if (u.pathname.startsWith('/api/')) { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end('{"cars":[]}'); return; }
    const f = path.join(ROOT, decodeURIComponent(u.pathname)); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b); });
  });
  await new Promise((res) => srv.listen(0, '127.0.0.1', res));
  const port = srv.address().port;
  const br = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
  const checks = [], errs = [], check = (name, ok, detail) => { checks.push({ name, ok: !!ok, detail }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };
  const tap = (pg, sel) => pg.evaluate((q) => { const e = document.querySelector(q); if (!e) throw new Error('no ' + q); e.click(); }, sel);
  const typeIn = (pg, sel, v) => pg.evaluate(([q, x]) => { const e = document.querySelector(q); e.value = x; e.dispatchEvent(new Event('input')); }, [sel, v]);
  const open = async (who) => {
    const pg = await br.newPage({ viewport: { width: 1000, height: 600 } });
    pg.on('pageerror', (e) => errs.push(who + ': ' + String(e).slice(0, 300)));
    pg.on('console', (m) => { if (/error|warn/.test(m.type()) && !/Failed to load resource/.test(m.text())) console.log('[' + who + ' ' + m.type() + '] ' + m.text().slice(0, 200)); });
    await pg.route('https://cdn.jsdelivr.net/**', (rt) => { const u = rt.request().url();
      if (/three@[\d.]+\/build\/three\.module\.js/.test(u)) return rt.fulfill(js(fs.readFileSync(path.join(ROOT, 'vendor/three.module.js'), 'utf8')));
      if (/three@[\d.]+\/build\/three\.core\.js/.test(u)) return rt.fulfill(js(fs.readFileSync(path.join(ROOT, 'vendor/three.core.js'), 'utf8')));
      if (/DRACOLoader/.test(u)) return rt.fulfill(js('export class DRACOLoader { setDecoderPath() { return this; } }'));
      if (/GLTFLoader/.test(u)) return rt.fulfill(js('export class GLTFLoader { load(u, ok, p, bad) { if (bad) bad(new Error("stand-in")); } }'));
      if (/RoomEnvironment/.test(u)) return rt.fulfill(js("import * as THREE from 'three'; export class RoomEnvironment extends THREE.Scene {}"));
      if (/index\.three\.js/.test(u)) return rt.fulfill(js(TILES));
      if (/index\.(core-plugins|three-plugins)\.js/.test(u)) return rt.fulfill(js('export class GoogleCloudAuthPlugin {} export class GLTFExtensionsPlugin {} export class ReorientationPlugin {} export class TilesFadePlugin {}'));
      return rt.fulfill({ status: 404, body: '' }); });
    await pg.addInitScript((n) => { try { localStorage.setItem('bw-name', n); } catch (e) { /* ما ينحفظ */ } }, who);
    await pg.goto('http://127.0.0.1:' + port + '/extras/real3d.html?debug=1&p=0');
    await pg.waitForFunction(() => window.__city && window.__city.dropAt && (window.__city.life.state.lanes || []).length > 5, null, { timeout: 120000 });
    return pg;
  };
  try {
    const A = await open('سارة'), B = await open('فاطمة');
    // صاحب الغرفة يفتحها (فريق الصقر)، والثانية تدخل (فريق الموج)
    await tap(A, '#cnBtn'); await tap(A, '#cnHost');
    const code = await A.waitForFunction(() => { const e = document.querySelector('#cnPanel .code'); return e && /^\d{4}$/.test(e.textContent) && e.textContent; }, null, { timeout: 20000 }).then((h) => h.jsonValue());
    check('صاحب الغرفة أخذ كود', /^\d{4}$/.test(code), code);
    await tap(B, '#cnBtn'); await tap(B, '#cnPanel [data-team="b"]'); await typeIn(B, '#cnCode', code); await tap(B, '#cnJoin');
    await A.waitForFunction(() => document.querySelector('#cnPanel [data-admit]'), null, { timeout: 30000 }); await tap(A, '#cnPanel [data-admit]');
    await B.waitForFunction(() => window.__city.net.role === 'guest', null, { timeout: 40000 });
    check('الثانية دخلت الغرفة', true);
    // سيّارتان متقاربتان على نفس الشارع
    const lane = await A.evaluate(() => { const v = window.__city.life.state.lanes.find((x) => x.line.len > 80).line.v; return { x: v[0].x, z: v[0].z, x2: v[1].x, z2: v[1].z }; });
    await A.evaluate((l) => window.__city.dropAt(l.x, l.z, 'sports'), lane);
    await B.evaluate((l) => window.__city.dropAt(l.x + 8, l.z + 8, 'suv'), lane);
    const seenA = await A.waitForFunction(() => { const o = [...window.__city.net.others.values()][0]; return o && o.mesh.visible && o.name + ':' + o.team; }, null, { timeout: 20000 }).then((h) => h.jsonValue()).catch(() => '');
    const seenB = await B.waitForFunction(() => { const o = [...window.__city.net.others.values()][0]; return o && o.mesh.visible && o.name + ':' + o.team; }, null, { timeout: 20000 }).then((h) => h.jsonValue()).catch(() => '');
    check('صاحبة الغرفة تشوف سيّارة الثانية باسمها وفريقها', seenA === 'فاطمة:b', seenA);
    check('الثانية تشوف سيّارة صاحبة الغرفة', seenB === 'سارة:r', seenB);
    // تتحرّك السيّارة عند الثاني
    await B.evaluate(() => { window.__city.DRV.car.position.x += 30; });
    const moved = await A.waitForFunction((x0) => { const o = [...window.__city.net.others.values()][0]; return o && o.p && Math.abs(o.p[0] - x0) > 25; }, lane.x + 8, { timeout: 15000 }).then(() => true).catch(() => false);
    check('حركة الثانية توصل', moved);
    // الكلام: الكلمة الممنوعة نجوم
    await B.evaluate(() => { const i = document.querySelector('#cnSay input'); i.value = 'هلا يا كلب'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    const heard = await A.waitForFunction(() => { const d = [...document.querySelectorAll('#cnChat div')].map((x) => x.textContent).join('|'); return d.includes('هلا') && d; }, null, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => '');
    check('الكلام يوصل والكلمة الممنوعة نجوم', heard.includes('هلا يا ***') && !heard.includes('كلب'), heard);
    await A.screenshot({ path: path.join(OUT, 'host.png') }); await B.screenshot({ path: path.join(OUT, 'guest.png') });
    // سباق النقاط: صاحبة الغرفة تطلقه، والثانية توصل أوّل ← نقطة للموج
    await tap(A, '#cnRace').catch(async () => { await tap(A, '#cnBtn'); await tap(A, '#cnRace'); });
    const goal = await B.waitForFunction(() => { const s = document.getElementById('cnScore'); return s && s.textContent.includes('🏁') && window.__city.net && true; }, null, { timeout: 15000 }).then(() => true).catch(() => false);
    check('الثانية شافت نقطة السباق', goal);
    const g = await A.evaluate(() => { const b = window.__city.scene.children.find((o) => o.geometry && o.geometry.type === 'CylinderGeometry' && o.material && o.material.color && o.material.color.getHex() === 0xffd23f); return b ? { x: b.position.x, z: b.position.z } : null; });
    if (g) await B.evaluate((q) => { window.__city.DRV.car.position.set(q.x, 0, q.z); }, g);
    const scored = await A.waitForFunction(() => window.__city.net.score.b === 1, null, { timeout: 15000 }).then(() => true).catch(() => false);
    check('نقطة لفريق الموج لمّا الثانية وصلت أوّل', scored);
    await A.screenshot({ path: path.join(OUT, 'race.png') });
  } catch (e) { check('ما انكسر شي', false, String(e).slice(0, 300)); for (const pg of (await br.contexts()).flatMap((c) => c.pages())) console.log('links:', await pg.evaluate(() => JSON.stringify(window.__city.net.links())).catch(() => '')); }
  check('بلا أخطاء في الصفحات', !errs.length, errs.join(' | '));
  await br.close(); srv.close();
  process.exit(checks.every((c) => c.ok) ? 0 : 1);
})();
