// «مدينتك الحقيقيّة»: مباني مجسّمة للمدن اللي Google ما عنده مبانيها (مدن الخليج تجي صورة جوّية على أرض مسطّحة).
// كلّ مبنى من OpenStreetMap: قاعدته بشكلها ومكانها الحقيقيّين، وارتفاعه من الخريطة إن كان مسجّلًا (وإلّا تقدير من نوعه).
// اللي من عندنا شكل الجدران بس: شبابيك للعماير، وزجاج للأبراج — صور الواجهات الحقيقيّة ما تتوفّر. (المالك ٣٠ نوفمبر:
// «تقدر تبنيها 3d المدن كامله» … «نفس الخارطة» مو عشوائي.)
// تنبني شوي شوي، الأقرب أوّلًا، وكلّ مبنى يقعد على الأرض المصوّرة تحته (شعاع نازل). السيّارة تصدم فيها.
//
//   const build = initBuildings({ THREE, scene, groundAt, toLocal, say, T });
//   build.onPlace(place);   build.near(pos);   build.tick(dt, focus);   build.group   build.state

import { buildingsNear, prism, roofPeak, FLOOR_M } from './real3d-osm.js?v=4';

const BAY = 3.2;
// ألوان خليجيّة: عماير بيضاء ورمليّة، وأبراج زجاج أزرق ورماديّ وبرونزيّ
const WALLS = [0xf2ede2, 0xe8dcc6, 0xdccdb0, 0xf6f3ec, 0xd8c8ae, 0xe9e2d4, 0xcfc4b2];
const GLASS = [0x7fb2d6, 0x5f93bd, 0x8fc3cf, 0x9aa9b8, 0x6f8fa8, 0xb8a078, 0x88b8c8];
const ROOFS = [0xcfc9bd, 0xbdb6a8, 0xd8d2c6, 0xaaa59a];

export function initBuildings({ THREE, scene, groundAt, toLocal, say, T, fetchBuildings = buildingsNear }) {
  const group = new THREE.Group(); group.name = 'osm-buildings'; scene.add(group);
  const ground = new Map();          // الأرض كلّ ١٠٠ م (أرض الخليج مستوية تقريبًا): مبنى يجاور مبنى يأخذ نفس القياس بدل شعاع جديد
  const S = { place: null, queue: [], seen: new Set(), built: 0, total: 0, real: 0, status: '', centres: [], loading: 0, lastY: null };

  // —— خامتان للجدران (عمارة، برج زجاج) وواحدة للسطح. الخليّة الواحدة من الصورة = شبّاك واحد (عرض BAY × دور)
  function cell(draw) {
    const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  const aptTex = cell((g) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);                                     // الجدار: لونه من لون المبنى
    g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(0, 0, 128, 5);                               // خطّ الدور
    g.fillStyle = '#3d5568'; g.fillRect(30, 30, 68, 70);                                     // الشبّاك
    g.fillStyle = '#6f93ad'; g.fillRect(34, 34, 28, 62); g.fillStyle = '#587c98'; g.fillRect(66, 34, 28, 62);
    g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(26, 100, 76, 6);                        // العتبة
  });
  const glassTex = cell((g) => {
    g.fillStyle = '#e6eef4'; g.fillRect(0, 0, 128, 128);                                     // الزجاج: لونه من لون البرج
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(8, 10, 50, 108);                        // لمعة
    g.fillStyle = 'rgba(20,30,40,.55)'; g.fillRect(0, 0, 128, 7); g.fillRect(0, 0, 6, 128);   // الفواصل
    g.fillStyle = 'rgba(20,30,40,.25)'; g.fillRect(0, 60, 128, 3);
  });
  const mats = {
    apt: new THREE.MeshStandardMaterial({ map: aptTex, vertexColors: true, roughness: 0.85, metalness: 0 }),
    glass: new THREE.MeshStandardMaterial({ map: glassTex, vertexColors: true, roughness: 0.22, metalness: 0.65, envMapIntensity: 1.3 }),
    roof: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  };

  // —— الدفعة: مباني كثيرة في شبكة واحدة لكلّ خامة (رسم أسرع)
  const fresh = () => ({ apt: { pos: [], nor: [], uv: [], col: [], idx: [] }, glass: { pos: [], nor: [], uv: [], col: [], idx: [] }, roof: { pos: [], nor: [], col: [], idx: [] }, n: 0 });
  let batch = fresh(), idle = 0;
  function push(dst, src, hex, uv) {
    const base = dst.pos.length / 3, c = new THREE.Color(hex);
    for (const v of src.pos) dst.pos.push(v);
    for (const v of src.nor) dst.nor.push(v);
    if (uv) for (const v of src.uv) dst.uv.push(v);
    for (let i = 0; i < src.pos.length / 3; i++) dst.col.push(c.r, c.g, c.b);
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
      const m = new THREE.Mesh(g, mats[k]); m.userData.osm = true; group.add(m);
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
    push(tower ? batch.glass : batch.apt, g.wall, b.c || (tower ? GLASS : WALLS)[k % 7], true);          // لون الخارطة إن انكتب له لون
    push(batch.roof, g.roof, b.rc || (b.rs ? (b.c || ROOFS[(k >>> 3) % 4]) : ROOFS[(k >>> 3) % 4]), false);
    batch.n++; S.built++;
    if (b.real) S.real++;
  }

  function stat() {
    S.status = S.loading ? T('يجيب المباني…', 'Loading buildings…') : S.total ? T('مباني ', 'buildings ') + S.built + '/' + S.total : '';
  }
  async function load(lat, lon, r) {
    const place = S.place; S.loading++; stat();
    const res = await fetchBuildings(lat, lon, r).catch(() => null);
    S.loading--;
    if (S.place !== place) return;                                             // انتقل لمدينة ثانية والردّ في الطريق
    if (!res) { if (S.total) stat(); else S.status = T('تعذّر جلب المباني الحين — جرّب بعد شوي', 'Buildings unavailable — try again shortly'); return; }      // اللي انبنى يبقى ظاهر في السطر
    for (const b of res.b) {
      const key = b.id + ':' + b.p[0][0] + ':' + b.p[0][1]; if (S.seen.has(key)) continue; S.seen.add(key);
      const pts = b.p.map(([la, lo]) => { const v = toLocal(la, lo); return [v.x, v.z]; });
      let cx = 0, cz = 0; for (const q of pts) { cx += q[0]; cz += q[1]; } cx /= pts.length; cz /= pts.length;
      S.queue.push({ id: b.id, h: b.h, mh: b.mh || 0, real: b.real, t: b.t, c: b.c || '', rc: b.rc || '', rs: b.rs || '', pts, cx, cz, wait: 0 }); S.total++;
    }
    stat();
  }
  /** مدينة جديدة: تنمسح مباني القديمة؛ والمدن اللي Google ما يجسّمها (flat) تنبني مبانيها. */
  function onPlace(p) {
    S.place = p; S.queue = []; S.seen = new Set(); S.built = S.total = S.real = 0; S.centres = []; S.lastY = null; batch = fresh();
    ground.clear(); miss.clear();
    for (const m of [...group.children]) { group.remove(m); m.geometry.dispose(); }
    stat();
    if (!p || !p.flat) return;
    S.centres.push([0, 0]); load(p.lat, p.lon, 1400);
  }
  /** السيّارة أو الكاميرا ابتعدت عن آخر مكان انجابت مبانيه: نجيب حولها. */
  function near(pos) {
    const p = S.place; if (!p || !p.flat || S.loading) return;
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
    if ((sortT -= dt) <= 0) { sortT = 1.5; for (const q of S.queue) q.d = Math.hypot(q.cx - fx, q.cz - fz); S.queue.sort((a, b) => b.d - a.d); }      // الأقرب في آخر القائمة
    const t0 = performance.now(), budget = slow ? 2 : 6; let did = 0, looked = 0;
    for (let i = S.queue.length - 1; i >= 0 && looked < 200 && performance.now() - t0 < budget; i--, looked++) {
      const b = S.queue[i];
      let y = groundFor(b);
      if (y == null) {
        // الأرض المصوّرة ما نزلت هني بعد: ننتظرها ٦ ثواني، وبعدها ناخذ ارتفاع آخر أرض عرفناها (مدن الساحل مستوية)
        b.wait = (b.wait || 0) + dt;
        if (S.lastY == null || b.wait < 6) continue;
        y = S.lastY;
      } else S.lastY = y;
      S.queue.splice(i, 1); addOne(b, y); did++;
      if (batch.n >= 60) flush();
    }
    idle = did ? 0 : idle + dt;
    if (batch.n && (idle > 0.4 || !S.queue.length)) flush();
    stat();
  }
  return { onPlace, near, tick, group, state: S };
}
