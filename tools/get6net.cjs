#!/usr/bin/env node
// node tools/get6net.cjs — GET 6 أونلاين في متصفّحين: صاحب الغرفة (الأسود) يفتحها، الثاني (الأبيض) يدخل بالكود، والحركات توصل للطرفين.
// وسيط الغرف الحقيقي (api/play-room.js) على تخزين في الذاكرة، والاتّصال WebRTC حقيقي على هذا الجهاز.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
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
(async () => {
  const { act } = require(path.join(ROOT, 'api', 'play-room.js')), K = memoryKV();
  const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x');
    if (u.pathname === '/api/play-room') { let body = ''; q.on('data', (c) => { body += c; }); q.on('end', async () => { let j = null; try { j = JSON.parse(body); } catch (e) { j = null; } const out = await act(j, '127.0.0.1', K); r.writeHead(out.status, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(out.json)); }); return; }
    const f = path.join(ROOT, decodeURIComponent(u.pathname)); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(b); }); });
  await new Promise((res) => srv.listen(0, '127.0.0.1', res));
  const br = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
  const checks = [], errs = [], check = (n, ok, d) => { checks.push(ok); console.log((ok ? 'ok   ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };
  const open = async (who) => { const pg = await br.newPage({ viewport: { width: 1100, height: 700 } }); pg.on('pageerror', (e) => errs.push(who + ': ' + e)); await pg.addInitScript((n) => localStorage.setItem('bw-name', n), who); await pg.goto('http://127.0.0.1:' + srv.address().port + '/extras/get6.html?debug=1'); return pg; };
  try {
    const A = await open('سارة'), B = await open('مزون');
    await A.evaluate(() => { document.querySelector('[data-m="online"]').click(); document.getElementById('oh').click(); });
    const code = await A.waitForFunction(() => { const m = /(\d{4})/.exec(document.getElementById('net').innerText); return m && m[1]; }, null, { timeout: 20000 }).then((h) => h.jsonValue());
    check('كود الغرفة', /^\d{4}$/.test(code), code);
    await B.evaluate((c) => { document.querySelector('[data-m="online"]').click(); document.getElementById('oc2').value = c; document.getElementById('oj').click(); }, code);
    const started = await B.waitForFunction(() => window.__get6.G && window.__get6.net.role === 'guest', null, { timeout: 60000 }).then(() => true).catch(() => false);
    check('المباراة بدأت عند الاثنين', started);
    await A.evaluate(() => window.__get6.act('mv', 9, 9));
    const seen = await B.waitForFunction(() => window.__get6.G.b[9 * 19 + 9] === 1, null, { timeout: 10000 }).then(() => true).catch(() => false);
    check('حركة الأسود وصلت للأبيض', seen);
    await B.evaluate(() => { window.__get6.act('mv', 10, 10); window.__get6.act('mv', 11, 11); });
    const back = await A.waitForFunction(() => window.__get6.G.b[10 * 19 + 10] === 2 && window.__get6.G.b[11 * 19 + 11] === 2 && window.__get6.G.turn === 1, null, { timeout: 10000 }).then(() => true).catch(() => false);
    check('حركتا الأبيض وصلت والدور رجع للأسود', back);
    const refused = await B.evaluate(() => window.__get6.act('mv', 12, 12));
    check('الأبيض ما يقدر يلعب في دور الأسود', refused === false);
    await A.screenshot({ path: '/tmp/g6host.png' }); await B.screenshot({ path: '/tmp/g6guest.png' });
  } catch (e) { check('ما انكسر شي', false, String(e).slice(0, 300)); }
  check('بلا أخطاء', !errs.length, errs.join(' | '));
  await br.close(); srv.close(); process.exit(checks.every(Boolean) ? 0 : 1);
})();
