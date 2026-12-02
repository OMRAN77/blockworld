// «مدينتك الحقيقيّة»: مباني مجسّمة للمدن اللي Google ما عنده مبانيها (مدن الخليج تجي صورة جوّية على أرض مسطّحة).
// كلّ مبنى من OpenStreetMap: قاعدته بشكلها ومكانها الحقيقيّين، وارتفاعه من الخريطة إن كان مسجّلًا (وإلّا تقدير من نوعه).
// اللي من عندنا شكل الجدران بس: شبابيك للعماير، وزجاج للأبراج — صور الواجهات الحقيقيّة ما تتوفّر. (المالك ٣٠ نوفمبر:
// «تقدر تبنيها 3d المدن كامله» … «نفس الخارطة» مو عشوائي.)
// تنبني شوي شوي، الأقرب أوّلًا، وكلّ مبنى يقعد على الأرض المصوّرة تحته (شعاع نازل). السيّارة تصدم فيها.
//
//   const build = initBuildings({ THREE, scene, groundAt, toLocal, say, T });
//   build.onPlace(place);   build.near(pos);   build.tick(dt, focus);   build.group   build.state

import { buildingsNear, prism, roofPeak, FLOOR_M } from './real3d-osm.js?v=5';

const BAY = 3.2;
// ألوان خليجيّة: عماير بيضاء ورمليّة، وأبراج زجاج أزرق ورماديّ وبرونزيّ
const WALLS = [0xf2ede2, 0xe8dcc6, 0xdccdb0, 0xf6f3ec, 0xd8c8ae, 0xe9e2d4, 0xcfc4b2];
// زجاج بألوان الأبراج الحقيقيّة: رماديّ مزرقّ وفضّي وبرونزيّ وأخضر باهت (الأزرق الصارخ كان يخلّيها لعبة — المالك ٢ ديسمبر: «شبه حقيقي»)
const GLASS = [0x9fb2c0, 0x8798a6, 0xb4bfc6, 0x7d8f9c, 0xa69a86, 0x93a8a8, 0xc2c8cb];
const ROOFS = [0xb5afa3, 0xa59f93, 0xbdb7ab, 0x99938a];

export function initBuildings({ THREE, scene, groundAt, toLocal, say, T, fetchBuildings = buildingsNear }) {
  const group = new THREE.Group(); group.name = 'osm-buildings'; scene.add(group);
  const ground = new Map();          // الأرض كلّ ١٠٠ م (أرض الخليج مستوية تقريبًا): مبنى يجاور مبنى يأخذ نفس القياس بدل شعاع جديد
  const S = { place: null, queue: [], seen: new Set(), byTile: new Map(), stream: false, built: 0, total: 0, real: 0, status: '', centres: [], loading: 0, lastY: null };

  // —— خامتان للجدران (عمارة، برج زجاج) وواحدة للسطح. الخليّة الواحدة من الصورة = شبّاك واحد (عرض BAY × دور)
  function cell(draw) {
    const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  // الخامة الواحدة ٤×٤ شبابيك بتنويع (ستارة، شبّاك مظلم، انعكاس سماء): صورة ١٢٨ تتكرّر كانت تبان مطبوعة.
  // في الخامة: الخليّة = شبّاك (عرض BAY × دور)، وrepeat = ¼ فتبقى الإحداثيّات بالشبابيك.
  function facade(draw) {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    let seed = 99; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { g.save(); g.translate(i * 128, j * 128); draw(g, rnd, i, j); g.restore(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(0.25, 0.25);
    return t;
  }
  const aptTex = facade((g, rnd) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);                                   // الجدار: لونه من لون المبنى
    for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(0,0,0,' + (0.02 + rnd() * 0.03) + ')'; g.fillRect(rnd() * 128, rnd() * 128, 6 + rnd() * 20, 3 + rnd() * 10); }      // اتّساخ خفيف
    g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, 0, 128, 4);                             // حدّ الدور
    g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(0, 104, 128, 6);                           // ظلّ البلكونة
    const dark = rnd() < 0.25, curtain = rnd() < 0.35;
    const glass = g.createLinearGradient(0, 28, 0, 100);
    glass.addColorStop(0, dark ? '#2b3640' : '#7f97a8'); glass.addColorStop(1, dark ? '#1b232b' : '#3e5262');
    g.fillStyle = 'rgba(60,60,60,.85)'; g.fillRect(26, 24, 76, 80);                        // الإطار
    g.fillStyle = glass; g.fillRect(30, 28, 68, 72);
    if (curtain) { g.fillStyle = rnd() < 0.5 ? 'rgba(236,226,206,.85)' : 'rgba(210,196,170,.8)'; g.fillRect(30, 28, 22 + rnd() * 30, 72); }
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(30, 28); g.lineTo(62, 28); g.lineTo(30, 70); g.fill();          // انعكاس
    g.fillStyle = 'rgba(40,40,40,.7)'; g.fillRect(63, 28, 2, 72);                          // القاطع
    g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(20, 104, 88, 4);                      // العتبة
    if (rnd() < 0.18) { g.fillStyle = '#d9d9d6'; g.fillRect(84, 78, 18, 14); g.fillStyle = '#9a9a98'; for (let k = 0; k < 4; k++) g.fillRect(86, 80 + k * 3, 14, 1); }      // مكيّف
  });
  const glassTex = facade((g, rnd, i, j) => {
    const sky = g.createLinearGradient(0, 0, 128, 128), b = 0.93 + rnd() * 0.1;          // تنويع خفيف: من بعيد يبان زجاج ناعم مو فسيفساء
    sky.addColorStop(0, `rgb(${232 * b | 0},${238 * b | 0},${242 * b | 0})`); sky.addColorStop(0.55, `rgb(${196 * b | 0},${206 * b | 0},${214 * b | 0})`); sky.addColorStop(1, `rgb(${150 * b | 0},${162 * b | 0},${172 * b | 0})`);
    g.fillStyle = sky; g.fillRect(0, 0, 128, 128);                                          // الزجاج: لونه من لون البرج، والانعكاس يختلف من لوح للوح
    if (rnd() < 0.15) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 0, 128, 128); }
    g.fillStyle = 'rgba(40,48,56,.28)'; g.fillRect(0, 0, 128, 9);                           // شريط الدور (البلاطة)
    g.fillStyle = 'rgba(40,48,56,.22)'; g.fillRect(0, 0, 2, 128); g.fillRect(64, 9, 1, 119);          // الأعمدة الرفيعة
  });
  const mats = {
    apt: new THREE.MeshStandardMaterial({ map: aptTex, vertexColors: true, roughness: 0.85, metalness: 0 }),
    glass: new THREE.MeshStandardMaterial({ map: glassTex, vertexColors: true, roughness: 0.18, metalness: 0.55, envMapIntensity: 1.6 }),
    roof: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  };

  // —— الدفعة: مباني كثيرة في شبكة واحدة لكلّ خامة (رسم أسرع)
  const fresh = (tile = '') => ({ tile, apt: { pos: [], nor: [], uv: [], col: [], idx: [] }, glass: { pos: [], nor: [], uv: [], col: [], idx: [] }, roof: { pos: [], nor: [], col: [], idx: [] }, n: 0 });
  let batch = fresh(), idle = 0;
  // ظلّ عند الأرض (إطباق محيط): أسفل الجدار أغمق ويفتح لين ١٨ م — المباني تقعد على الأرض بدل ما تطفو
  function push(dst, src, hex, uv, y0) {
    const base = dst.pos.length / 3, c = new THREE.Color(hex);
    for (const v of src.pos) dst.pos.push(v);
    for (const v of src.nor) dst.nor.push(v);
    if (uv) for (const v of src.uv) dst.uv.push(v);
    for (let i = 0; i < src.pos.length / 3; i++) { const f = y0 == null ? 1 : 0.6 + 0.4 * Math.min(1, Math.max(0, (src.pos[i * 3 + 1] - y0) / 18)); dst.col.push(c.r * f, c.g * f, c.b * f); }
    for (const i of src.idx) dst.idx.push(base + i);
  }
  function flush() {
    if (!batch.n) return;
    for (const k of ['apt', 'glass', 'roof']) {
      const d = batch[k]; if (!d.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(d.nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(d.col, 3));
      if (d.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
      g.setIndex(d.idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mats[k]); m.userData.osm = true; m.userData.tile = batch.tile; if (k === 'roof') m.userData.n = batch.n; m.castShadow = m.receiveShadow = true; group.add(m);
    }
    batch = fresh(); idle = 0;
  }
  const hash = (id) => (id * 2654435761 >>> 0);
  function addOne(b, y) {
    const tower = b.h >= 45 || /office|hotel|commercial/.test(b.t) && b.h >= 24;
    const mh = b.mh || 0, sink = mh ? 0 : 0.6;                                          // القاعدة غاطسة شوي عشان ما يبان فراغ تحتها (الجزء العالي ما يغطس)
    let peak = 0;
    if (b.rs) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of b.pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); } peak = Math.min(30, Math.max(1.5, Math.min(x1 - x0, z1 - z0) * roofPeak(b.rs))); }
    const g = prism(b.pts, y + mh - sink, b.h - mh + sink, tower ? BAY * 0.6 : BAY, FLOOR_M, peak);
    const k = hash(b.id);
    push(tower ? batch.glass : batch.apt, g.wall, b.c || (tower ? GLASS : WALLS)[k % 7], true, y);          // لون الخارطة إن انكتب له لون
    const roofCol = b.rc || (b.rs ? (b.c || ROOFS[(k >>> 3) % 4]) : ROOFS[(k >>> 3) % 4]);
    push(batch.roof, g.roof, roofCol, false);
    // فوق السطح المسطّح: غرفة درج ومكيّفات (اللي يشوفه اللي فوق المدينة في الصور الحقيقيّة)
    if (!peak && b.h >= 9 && b.h < 250) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of b.pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
      const w = x1 - x0, d = z1 - z0, top = y + b.h;
      if (w > 10 && d > 10) {
        const inside = (x, z) => { let c = false; const r = b.pts; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; } return c; };
        const box = (cx, cz, sx, sz, hh, col) => { if (!inside(cx, cz) || !inside(cx - sx, cz - sz) || !inside(cx + sx, cz + sz) || !inside(cx - sx, cz + sz) || !inside(cx + sx, cz - sz)) return; const q = prism([[cx - sx, cz - sz], [cx + sx, cz - sz], [cx + sx, cz + sz], [cx - sx, cz + sz]], top, hh, 99, 99); push(batch.roof, q.wall, col, false, top - 6); push(batch.roof, q.roof, col, false); };
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        box(cx + ((k & 7) - 3.5) * w * 0.04, cz + (((k >>> 3) & 7) - 3.5) * d * 0.04, Math.min(5, w * 0.12), Math.min(4, d * 0.12), 3.2, 0xd8d4cc);
        for (let n = 0; n < 3; n++) { const r1 = ((k >>> (6 + n * 4)) & 15) / 15, r2 = ((k >>> (8 + n * 4)) & 15) / 15; box(x0 + w * (0.2 + 0.6 * r1), z0 + d * (0.2 + 0.6 * r2), 1.1, 0.8, 1.3, 0xbfbfbb); }
      }
    }
    batch.n++; S.built++;
    if (b.real) S.real++;
  }

  function stat() {
    const wait = S.queue.filter((q) => !q.skip).length;
    S.status = S.loading ? T('يجيب المباني…', 'Loading buildings…') : wait ? T('مباني ', 'buildings ') + S.built + ' (+' + wait + ')' : '';
  }
  async function load(lat, lon, r) {
    const place = S.place, gen = S.gen; S.loading++; stat();
    const res = await fetchBuildings(lat, lon, r).catch(() => null);
    S.loading--;
    if (S.place !== place || S.gen !== gen) return;                                             // انتقل لمدينة ثانية والردّ في الطريق
    if (!res) { if (S.total) stat(); else S.status = T('تعذّر جلب المباني الحين — جرّب بعد شوي', 'Buildings unavailable — try again shortly'); return; }      // اللي انبنى يبقى ظاهر في السطر
    enqueue(res.b, '');
    stat();
  }
  function enqueue(list, tile) {
    const keys = tile ? (S.byTile.get(tile) || []) : null;
    for (const b of list) {
      const key = b.id + ':' + b.p[0][0] + ':' + b.p[0][1]; if (S.seen.has(key)) continue; S.seen.add(key); if (keys) keys.push(key);
      const pts = b.p.map(([la, lo]) => { const v = toLocal(la, lo); return [v.x, v.z]; });
      let cx = 0, cz = 0; for (const q of pts) { cx += q[0]; cz += q[1]; } cx /= pts.length; cz /= pts.length;
      S.queue.push({ id: b.id, h: b.h, mh: b.mh || 0, real: b.real, t: b.t || 'yes', c: b.c || '', rc: b.rc || '', rs: b.rs || '', pts, cx, cz, wait: 0, tile }); S.total++;
    }
    if (keys) S.byTile.set(tile, keys);
  }
  /** المدينة الكاملة (real3d-stream.js): مباني مربّع انبنت أرضه، ومربّع انشال (بعيد) تنشال مبانيه. */
  function addTile(tile, list) { enqueue(list, tile); stat(); }
  function dropTile(tile) {
    S.queue = S.queue.filter((q) => q.tile !== tile);
    for (const k of S.byTile.get(tile) || []) S.seen.delete(k);
    S.byTile.delete(tile);
    for (const m of [...group.children]) if (m.userData.tile === tile) { group.remove(m); m.geometry.dispose(); S.built = Math.max(0, S.built - (m.userData.n || 0)); }
    if (batch.tile === tile) batch = fresh();
    S.total = S.built + S.queue.length; stat();
  }
  /** مدينة جديدة: تنمسح مباني القديمة؛ والمدن اللي Google ما يجسّمها (flat) تنبني مبانيها. */
  function onPlace(p, opt = {}) {
    S.gen = (S.gen || 0) + 1; S.place = p; S.queue = []; S.seen = new Set(); S.byTile = new Map(); S.built = S.total = S.real = 0; S.centres = []; S.lastY = null; S.stream = !!opt.stream; batch = fresh();
    ground.clear(); miss.clear();
    for (const m of [...group.children]) { group.remove(m); m.geometry.dispose(); }
    stat();
    if (!p || !p.flat || S.stream) return;          // المدينة الكاملة: المباني تجي مع مربّعاتها (addTile)
    S.centres.push([0, 0]); load(p.lat, p.lon, 1400);
  }
  /** السيّارة أو الكاميرا ابتعدت عن آخر مكان انجابت مبانيه: نجيب حولها. */
  function near(pos) {
    const p = S.place; if (!p || !p.flat || S.loading || S.stream) return;
    if (S.centres.some(([x, z]) => Math.hypot(pos.x - x, pos.z - z) < 550)) return;
    S.centres.push([pos.x, pos.z]);
    const k = Math.cos(p.lat * Math.PI / 180);
    load(p.lat + pos.z / 110574, p.lon - pos.x / (k * 111320), 800);
  }
  /** كلّ إطار: يبني كم مبنى (الأقرب لـfocus أوّلًا) في حدود ٦ مللي ثانية. */
  let sortT = 0;
  // الأرض تحت مبنى: من الكاش (كل ١٠٠ م)، وإلّا من جاره (أرض الخليج مستوية تقريبًا)، وإلّا بشعاع — شعاع واحد في الإطار على الأكثر،
  // ومكان الشعاع فيه ما نزلت أرضه ما نعيده إلّا بعد ثانية ونصّ. (المالك ١ ديسمبر: «اللعبة تعلق وايد»: كل مبنى ينتظر أرضه كان يعيد
  // شعاع ثقيل على صور Google كلّ إطار.)
  const NEAR = 1100, TALL = 30;
  const CELL = 100, RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
  const miss = new Map();
  let rayLeft = 1, clock = 0, lastTick = 0;
  function groundFor(b) {
    const cx = Math.round(b.cx / CELL), cz = Math.round(b.cz / CELL), key = cx + ',' + cz;
    let y = ground.get(key); if (y !== undefined) return y;
    for (const [dx, dz] of RING) { y = ground.get((cx + dx) + ',' + (cz + dz)); if (y !== undefined) return y; }
    if (rayLeft <= 0 || (miss.get(key) || 0) > clock) return null;
    rayLeft--; y = groundAt(b.cx, b.cz, 1500);
    if (y == null) { miss.set(key, clock + 1.5); return null; }
    ground.set(key, y); return y;
  }
  function tick(dt, focus) {
    if (!S.queue.length) { if (batch.n) flush(); return; }
    clock += dt;
    // إطار بطيء (أكثر من ٤٥ م.ث): ما نزيد عليه شعاع ولا بناء ثقيل — نخلّيه يرجع سريع. (dt في الصفحة محدود بـ٥٠ م.ث، فنقيس بالساعة)
    const nowT = performance.now(), slow = lastTick && nowT - lastTick > 45; lastTick = nowT;
    rayLeft = slow ? 0 : 1;
    const fx = focus ? focus.x : 0, fz = focus ? focus.z : 0;
    // مستوى التفاصيل: كل المباني لين NEAR م، وأبعد منها العالية بس (طوكيو ١٢٦ ألف مبنى حول شينجوكو). اللي ما ينبني يبقى بأوّل القائمة لين تقرّب
    if ((sortT -= dt) <= 0) { sortT = 1.5; for (const q of S.queue) { q.d = Math.hypot(q.cx - fx, q.cz - fz); q.skip = q.d > NEAR && q.h < TALL; q.k = q.skip ? 1e9 + q.d : q.d; } S.queue.sort((a, b) => b.k - a.k); }      // الأقرب في آخر القائمة
    const t0 = performance.now(), budget = slow ? 2 : 6; let did = 0, looked = 0;
    for (let i = S.queue.length - 1; i >= 0 && looked < 200 && performance.now() - t0 < budget; i--, looked++) {
      const b = S.queue[i];
      if (b.skip) break;          // الباقي بعيد وواطي
      let y = groundFor(b);
      if (y == null) {
        // الأرض المصوّرة ما نزلت هني بعد: ننتظرها ٦ ثواني، وبعدها ناخذ ارتفاع آخر أرض عرفناها (مدن الساحل مستوية)
        b.wait = (b.wait || 0) + dt;
        if (S.lastY == null || b.wait < 6) continue;
        y = S.lastY;
      } else S.lastY = y;
      if (batch.n && batch.tile !== b.tile) flush();
      if (!batch.n) batch.tile = b.tile;
      S.queue.splice(i, 1); addOne(b, y); did++;
      if (batch.n >= 60) flush();
    }
    idle = did ? 0 : idle + dt;
    if (batch.n && (idle > 0.4 || !S.queue.length)) flush();
    stat();
  }
  return { onPlace, near, tick, addTile, dropTile, group, state: S };
}
