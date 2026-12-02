// «مدينتك الحقيقيّة»: المدينة الكاملة — مربّعات ~١ كم (tools/citytiles.cjs) تنبني حولك وأنت تسوق أو تطير، وتنشال اللي وراك.
// كل مربّع: أرضه (ألوان المساحات، ساحات وظلال حول المباني، حبيبات)، بحره بعمقه (فيروزيّ ضحل ← أزرق عميق)، شوارعه بحاراتها
// وأرصفتها، نخله وأشجاره، ومبانيه (real3d-build.js). وأبراج المدينة كلها (٤٠ م فوق) مبسّطة من البداية: برج خليفة ينشاف من المارينا.
// (المالك ٢ ديسمبر: «الي اريده مدن كامله مش مكان واحد».)
//
//   const st = initStream({ THREE, scene, toLocal, build, hi });   await st.start(place) → true لو للمدينة بيانات كاملة
//   st.update(focus)  (كل إطار: { x, z } بالمشهد)   st.clear()   st.state   st.group

import { fullCityAt, cityTile, tilesNear, dropTile, prism } from './real3d-osm.js?v=5';
import { worldSource } from './real3d-world.js?v=1';
import { roadStyle, ribbon, alongRoad, rngOf, pointInRing, AREA_COLOURS, SAND } from './real3d-ground.js?v=2';

const ROAD_COL = { 0: '#c4bfb3', 1: '#5a5957', 2: '#535250', 3: '#4e4d4b', 4: '#4a4947', 5: '#474644', 6: '#434240', 7: '#403f3d' };
const DEEP = [[0, 0, 0], [92, 186, 190], [40, 140, 172], [28, 108, 152], [20, 84, 130]];          // ٠ برّ، ١ ضحل … ٤ عميق
/** يفكّ بحر المربّع: «قيمة+عدد» مفصولة بفواصل، الصفوف من الجنوب للشمال والخلايا من الغرب للشرق. */
export function unRle(sea) {
  const out = new Uint8Array(sea.w * sea.h); let o = 0;
  for (const part of sea.r.split(',')) { const v = +part[0], n = part.length > 1 ? +part.slice(1) : 1; out.fill(v, o, o + n); o += n; }
  return out;
}

export function initStream({ THREE, scene, toLocal, build, hi = true }) {
  const group = new THREE.Group(); group.name = 'city-stream'; scene.add(group);
  // أرض رمليّة بعيدة تحت المربّعات لين الأفق
  const far = new THREE.Mesh(new THREE.PlaneGeometry(90000, 90000), new THREE.MeshLambertMaterial({ color: SAND })); far.rotation.x = -Math.PI / 2; far.position.y = -0.25; far.visible = false; far.receiveShadow = true; group.add(far);
  const R_LOAD = hi ? 2300 : 1500, R_DROP = R_LOAD + 900;
  const S = { city: null, place: null, tiles: new Map(), pending: new Set(), status: '', loaded: 0, towers: 0 };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const tex = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

  // —— مشترك بين المربّعات (ما ينمسح مع المربّع)
  const roadTex = new Map(), mats = new Map();
  function roadTexture(lanes, oneway, marked, rank) {
    const key = lanes + (oneway ? 'o' : 't') + (marked ? 'm' : 'u') + rank;
    if (roadTex.has(key)) return roadTex.get(key);
    const c = canvas(128, 128), g = c.getContext('2d'), rnd = rngOf(rank * 97 + lanes);
    g.fillStyle = ROAD_COL[rank] || '#4a4947'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 420; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; g.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 3, 1 + rnd() * 3); }
    g.fillStyle = 'rgba(0,0,0,.10)'; for (let k = 0; k < lanes; k++) { const x = ((k + 0.5) / Math.max(1, lanes)) * 128; g.fillRect(x - 14, 0, 6, 128); g.fillRect(x + 8, 0, 6, 128); }          // آثار العجلات
    if (marked) {
      g.fillStyle = 'rgba(245,245,240,.92)'; g.fillRect(4, 0, 3, 128); g.fillRect(121, 0, 3, 128);
      for (let k = 1; k < lanes; k++) {
        const x = (k / lanes) * 128;
        if (!oneway && lanes % 2 === 0 && k === lanes / 2) { g.fillStyle = 'rgba(240,200,60,.95)'; g.fillRect(x - 3.5, 0, 2.2, 128); g.fillRect(x + 1.3, 0, 2.2, 128); }
        else { g.fillStyle = 'rgba(245,245,240,.9)'; g.fillRect(x - 1.5, 6, 3, 38); }
      }
    }
    const t = tex(c, true); roadTex.set(key, t); return t;
  }
  const mat = (key, mk) => { let m = mats.get(key); if (!m) { m = mk(); mats.set(key, m); } return m; };
  const off = (n) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n });
  // نخلة وشجرة
  const frondTex = (() => { const c = canvas(256, 64), g = c.getContext('2d'); g.strokeStyle = '#c8d8a0'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 32); g.quadraticCurveTo(128, 28, 256, 34); g.stroke();
    for (let x = 6; x < 250; x += 7) { const L = 30 * Math.sin(Math.PI * (x / 256) * 0.9 + 0.15); g.strokeStyle = x % 14 ? '#ffffff' : '#e6eedd'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 31); g.lineTo(x + 10, 31 - L); g.moveTo(x, 33); g.lineTo(x + 10, 33 + L); g.stroke(); }
    return tex(c, false); })();
  const crownGeo = (() => { const pos = [], nor = [], uv = [], idx = [];
    for (let i = 0; i < 9; i++) { const g = new THREE.PlaneGeometry(4.2, 1.3); g.rotateX(-Math.PI / 2); g.translate(2.1, 0, 0); g.rotateZ(-0.45 + (i % 2) * 0.2); g.rotateY((i / 9) * Math.PI * 2 + (i % 3) * 0.2);
      const b = pos.length / 3, p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv; for (let k = 0; k < p.count; k++) { pos.push(p.getX(k), p.getY(k), p.getZ(k)); nor.push(n.getX(k), n.getY(k), n.getZ(k)); uv.push(t.getX(k), t.getY(k)); } for (let k = 0; k < g.index.count; k++) idx.push(b + g.index.getX(k)); g.dispose(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); return geo; })();
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 1, 5).translate(0, 0.5, 0), treeTrunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 1, 5).translate(0, 0.5, 0), treeGeo = new THREE.IcosahedronGeometry(1.9, 1);
  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: '#9a7a52', roughness: 1 }), palmMat = new THREE.MeshStandardMaterial({ color: '#5f9a48', map: frondTex, alphaTest: 0.4, roughness: 0.85, side: THREE.DoubleSide });
  const treeTrunkMat = new THREE.MeshStandardMaterial({ color: '#7a5a38', roughness: 1 }), treeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });

  // —— مربّع واحد
  // المصدر: مدينة محفوظة بمربّعاتها (extras/data/city) أو خارطة العالم (real3d-world.js) — نفس الواجهة
  function citySource(city) {
    return { name: city.name, near: (lat, lon, r) => tilesNear(city, lat, lon, r), get: (key) => cityTile(city, key), drop: (key) => dropTile(city, key), skyline: true,
      rect: (key) => { const [i, j] = key.split('_').map(Number), [S0, W0] = city.box, T = city.tile; return { s: S0 + i * T, w: W0 + j * T, n: S0 + (i + 1) * T, e: W0 + (j + 1) * T }; } };
  }
  let world = null;
  function tileRect(key) {
    const { s, w, n, e } = S.city.rect(key);
    const a = toLocal(s, w), b = toLocal(n, e);          // a: الجنوب الغربي (x أكبر لأنّ الغرب +x)، b: الشمال الشرقي
    return { s, w, n, e, x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) };
  }
  function buildTile(t, rc) {
    const TS = (S.city && S.city.name === 'world' ? 1024 : 512) / (hi ? 1 : 2);          // مربّع العالم ~٢ كم ومربّع المدينة المحفوظة ~١ كم: نفس الدقّة تقريبًا (٢ م للبكسل)
    const g = new THREE.Group(), own = [], keep = (o) => { own.push(o); return o; };
    const W = rc.x1 - rc.x0, H = rc.z1 - rc.z0, cx = (rc.x0 + rc.x1) / 2, cz = (rc.z0 + rc.z1) / 2;
    const px = (x) => ((x - rc.x0) / W) * TS, pz = (z) => ((z - rc.z0) / H) * TS;
    const path = (cx2, rings) => { cx2.beginPath(); for (const ring of rings) { ring.forEach(([la, lo], k) => { const v = toLocal(la, lo); if (k) cx2.lineTo(px(v.x), pz(v.z)); else cx2.moveTo(px(v.x), pz(v.z)); }); cx2.closePath(); } };
    // الأرض
    const c = canvas(TS, TS), cg = c.getContext('2d');
    cg.fillStyle = SAND; cg.fillRect(0, 0, TS, TS);
    for (const a of t.areas || []) if (a.k !== 'water') { cg.fillStyle = AREA_COLOURS[a.k] || SAND; path(cg, a.r); cg.fill('evenodd'); }
    const bp = (b) => path(cg, [b.p]);
    cg.save(); cg.strokeStyle = cg.fillStyle = '#bdb6a8'; cg.lineJoin = 'round'; cg.lineWidth = (20 / W) * TS; for (const b of t.b || []) { bp(b); cg.stroke(); cg.fill(); } cg.restore();
    cg.save(); cg.shadowColor = 'rgba(40,30,20,.45)'; cg.shadowBlur = (8 / W) * TS; cg.fillStyle = '#b3ac9e'; for (const b of t.b || []) { bp(b); cg.fill(); } cg.restore();
    // الماء: البحر من المربّع (عمقه محسوب) والمياه الداخليّة من مساحاتها
    let water = null;
    const hasLake = (t.areas || []).some((a) => a.k === 'water');
    if (t.sea || hasLake || (t.water && t.water.length)) {
      const wc = canvas(TS, TS), wg = wc.getContext('2d'), mc = canvas(TS, TS), mg = mc.getContext('2d');
      wg.fillStyle = 'rgb(28,108,152)'; wg.fillRect(0, 0, TS, TS); mg.fillStyle = '#000'; mg.fillRect(0, 0, TS, TS);
      if (t.sea) {
        const d = unRle(t.sea), sw = t.sea.w, sh = t.sea.h, sc = canvas(sw, sh), sm = canvas(sw, sh), sg = sc.getContext('2d'), smg = sm.getContext('2d'), im = sg.createImageData(sw, sh), mm = smg.createImageData(sw, sh);
        // البرّ شفّاف في طبقة البحر (كان يطلع أسود فوق الأرض)
        // خليّة x (من الغرب) ← عمود sw-1-x (الغرب +x في المشهد)؛ صفّ y (من الجنوب) ← صفّ y (الجنوب أوّل صفّ في الخامة)
        for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const v = d[y * sw + x], o = (y * sw + (sw - 1 - x)) * 4, col = DEEP[v]; im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2]; im.data[o + 3] = v ? 255 : 0; mm.data[o] = mm.data[o + 1] = mm.data[o + 2] = v ? 255 : 0; mm.data[o + 3] = 255; }
        sg.putImageData(im, 0, 0); smg.putImageData(mm, 0, 0);
        wg.imageSmoothingEnabled = mg.imageSmoothingEnabled = true; wg.drawImage(sc, 0, 0, TS, TS); mg.drawImage(sm, 0, 0, TS, TS);
        cg.drawImage(sc, 0, 0, TS, TS);
      }
      // مياه خارطة العالم (بحر وبحيرات وأنهار): الشاطئ فيروزيّ ضحل يغمق للداخل (من القناع نفسه مموّه)
      if (t.water && t.water.length) {
        mg.fillStyle = '#fff'; for (const r of t.water) { path(mg, r); mg.fill('evenodd'); }
        const land = canvas(TS, TS), lg = land.getContext('2d'); lg.fillStyle = 'rgb(92,186,190)'; lg.fillRect(0, 0, TS, TS); lg.globalCompositeOperation = 'destination-out'; lg.drawImage(mc, 0, 0); lg.globalCompositeOperation = 'source-over';
        wg.fillStyle = 'rgb(24,92,140)'; wg.fillRect(0, 0, TS, TS);
        wg.filter = 'blur(' + Math.round(TS / 40) + 'px)'; wg.drawImage(land, 0, 0); wg.drawImage(land, 0, 0); wg.filter = 'none';
        cg.fillStyle = '#3f8fb2'; for (const r of t.water) { path(cg, r); cg.fill('evenodd'); }
      }
      for (const a of t.areas || []) if (a.k === 'water') { wg.fillStyle = 'rgb(40,128,160)'; path(wg, a.r); wg.fill('evenodd'); mg.fillStyle = '#fff'; path(mg, a.r); mg.fill('evenodd'); cg.fillStyle = '#3f8fb2'; path(cg, a.r); cg.fill('evenodd'); }
      const wm = keep(new THREE.MeshStandardMaterial({ map: keep(tex(wc)), alphaMap: keep(new THREE.CanvasTexture(mc)), transparent: true, roughness: 0.08, metalness: 0.35, depthWrite: false, ...off(1) }));
      water = new THREE.Mesh(keep(new THREE.PlaneGeometry(W, H)), wm); water.rotation.x = -Math.PI / 2; water.position.set(cx, 0.03, cz); water.renderOrder = 1; water.receiveShadow = true; g.add(water);
    }
    // حبيبات
    const im = cg.getImageData(0, 0, TS, TS), d = im.data, rnd = rngOf((rc.s * 1e4) ^ (rc.w * 1e3)); let lo = 0;
    for (let k = 0; k < TS * TS; k++) { if ((k & 63) === 0) lo = (rnd() - 0.5) * 0.06; const f = 1 + lo + (rnd() - 0.5) * 0.08, o = k * 4; d[o] *= f; d[o + 1] *= f; d[o + 2] *= f; }
    cg.putImageData(im, 0, 0);
    const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(W, H)), keep(new THREE.MeshLambertMaterial({ map: keep(tex(c)) })));
    ground.rotation.x = -Math.PI / 2; ground.position.set(cx, 0, cz); ground.receiveShadow = true; g.add(ground);
    // الشوارع والأرصفة
    const acc = new Map(), bucket = (key, m) => { let a = acc.get(key); if (!a) { a = { m, pos: [], uv: [], idx: [] }; acc.set(key, a); } return a; };
    const add = (a, r) => { const base = a.pos.length / 3; for (const v of r.pos) a.pos.push(v); for (const v of r.uv) a.uv.push(v); for (const q of r.idx) a.idx.push(base + q); };
    const spots = [], R = rngOf(((rc.s * 7919) | 0) ^ ((rc.w * 104729) | 0)), PALM = Math.abs(rc.s) < 32 ? 0.78 : Math.abs(rc.s) < 40 ? 0.15 : 0;          // نخل في الحارّة، أشجار في الباردة
    for (const w of t.ways || []) {
      if (w.tu || !w.p || w.p.length < 2) continue;
      const st = roadStyle(w.t, w.ln, !!w.o, w.wd), pts = w.p.map(([la, lo2]) => { const v = toLocal(la, lo2); return [v.x, v.z]; });
      if (st.walk) { add(bucket('walk', mat('walk', () => new THREE.MeshLambertMaterial({ color: ROAD_COL[0], ...off(2) }))), ribbon(pts, st.width, 0.03)); continue; }
      if (st.rank >= 2 && st.width < 40) add(bucket('side', mat('side', () => new THREE.MeshLambertMaterial({ color: '#b4b0a6', ...off(1) }))), ribbon(pts, st.width + 4.2, 0.015));
      const key = 'r' + st.rank + '-' + st.lanes + (w.o ? 'o' : 't') + (st.marked ? 'm' : 'u');
      add(bucket(key, mat(key, () => new THREE.MeshLambertMaterial({ map: roadTexture(st.lanes, !!w.o, st.marked, st.rank), ...off(3 + st.rank) }))), ribbon(pts, st.width, 0.04 + st.rank * 0.01));
      if (!w.br && st.rank >= 2 && st.rank <= 5 && !st.link) for (const [x, z] of alongRoad(pts, st.width / 2 + 3.3, 24, st.rank >= 4 ? 0.6 : 0.4, R)) if (x >= rc.x0 && x <= rc.x1 && z >= rc.z0 && z <= rc.z1) spots.push([x, z, R() < PALM]);
    }
    for (const a of acc.values()) {
      const geo = keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2));
      const nor = new Float32Array(a.pos.length); for (let k = 1; k < nor.length; k += 3) nor[k] = 1; geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(a.idx); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, a.m); m.receiveShadow = true; g.add(m);
    }
    // أشجار الحدائق والمنقوطة
    for (const a of t.areas || []) {
      if (a.k !== 'green' && a.k !== 'forest' && a.k !== 'golf') continue;
      const ring = a.r[0].map(([la, lo2]) => { const v = toLocal(la, lo2); return [v.x, v.z]; }); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const want = Math.min(a.k === 'golf' ? 60 : 160, Math.floor(((x1 - x0) * (z1 - z0) * 0.6) / (a.k === 'forest' ? 90 : 260)));
      for (let n = 0, got = 0; got < want && n < want * 6; n++) { const x = x0 + (x1 - x0) * R(), z = z0 + (z1 - z0) * R(); if (pointInRing(x, z, ring)) { spots.push([x, z, R() < PALM * 0.6]); got++; } }
    }
    for (const [la, lo2] of t.trees || []) { const v = toLocal(la, lo2); spots.push([v.x, v.z, R() < PALM * 0.65]); }
    if (spots.length > 900) spots.length = 900;
    const inst = (geo, m, list, fn) => { if (!list.length) return; const im2 = keep(new THREE.InstancedMesh(geo, m, list.length)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
      list.forEach((sp, k) => { fn(sp, p, q, s, col); M.compose(p, q, s); im2.setMatrixAt(k, M); im2.setColorAt(k, col); }); im2.instanceMatrix.needsUpdate = true; if (im2.instanceColor) im2.instanceColor.needsUpdate = true; im2.computeBoundingSphere(); im2.castShadow = true; g.add(im2); };
    const palms = spots.filter((x) => x[2]).map((x) => [x[0], x[1], 6 + R() * 6, R() * 6.28, 0.85 + R() * 0.45]), trees = spots.filter((x) => !x[2]).map((x) => [x[0], x[1], 2.2 + R() * 2, R() * 6.28, 0.7 + R() * 0.7]);
    const Y = new THREE.Vector3(0, 1, 0);
    inst(trunkGeo, palmTrunkMat, palms, (sp, p, q, s, col) => { p.set(sp[0], 0, sp[1]); q.identity(); s.set(1, sp[2], 1); col.set('#ffffff'); });
    inst(crownGeo, palmMat, palms, (sp, p, q, s, col) => { p.set(sp[0], sp[2], sp[1]); q.setFromAxisAngle(Y, sp[3]); s.setScalar(sp[4]); col.setHSL(0.26 + (sp[3] % 1) * 0.04, 0.4, 0.22 + (sp[4] % 0.1)); });
    inst(treeTrunkGeo, treeTrunkMat, trees, (sp, p, q, s, col) => { p.set(sp[0], 0, sp[1]); q.identity(); s.set(1, sp[2], 1); col.set('#ffffff'); });
    inst(treeGeo, treeMat, trees, (sp, p, q, s, col) => { p.set(sp[0], sp[2] + 1.1, sp[1]); q.setFromAxisAngle(Y, sp[3]); s.set(sp[4], sp[4] * 0.9, sp[4]); col.setHSL(0.24 + (sp[3] % 1) * 0.07, 0.42, 0.16 + (sp[4] % 0.09)); });
    group.add(g);
    return { g, pois: t.pois || [], dispose() { group.remove(g); for (const o of own) o.dispose && o.dispose(); } };
  }

  // —— الأبراج من بعيد: مجسّم مبسّط لكل مربّع، يختفي لمّا ينبني المربّع بالتفصيل
  const skyGroup = new THREE.Group(); group.add(skyGroup);
  const skyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5, envMapIntensity: 1.4 });
  const skyByTile = new Map();
  async function loadSkyline(city) {
    if (!city.skyline) return;
    const list = await fetch('./data/city/' + city.name + '/skyline.json').then((r) => (r.ok ? r.json() : [])).catch(() => []);
    if (S.city !== city) return;
    const per = new Map();
    for (const tw of list) { let a = per.get(tw.k); if (!a) { a = { pos: [], nor: [], col: [], idx: [] }; per.set(tw.k, a); }
      const pts = tw.p.map(([la, lo]) => { const v = toLocal(la, lo); return [v.x, v.z]; }), q = prism(pts, tw.mh || 0, tw.h - (tw.mh || 0), 99, 99), col = new THREE.Color(tw.c || [0x9fb2c0, 0x8798a6, 0xb4bfc6, 0x7d8f9c, 0xa69a86][Math.abs(Math.round(tw.h)) % 5]);
      for (const part of [q.wall, q.roof]) { const b = a.pos.length / 3; for (const v of part.pos) a.pos.push(v); for (const v of part.nor) a.nor.push(v); for (let k = 0; k < part.pos.length / 3; k++) a.col.push(col.r, col.g, col.b); for (const x of part.idx) a.idx.push(b + x); }
      S.towers++;
    }
    for (const [k, a] of per) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(a.nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(a.col, 3)); geo.setIndex(a.idx); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, skyMat); m.castShadow = true; m.visible = !S.tiles.has(k); skyGroup.add(m); skyByTile.set(k, m); }
  }

  function clear() {
    for (const [k, t] of S.tiles) { t.dispose(); if (build && build.dropTile) build.dropTile(k); if (S.city) S.city.drop(k); }
    S.tiles.clear(); S.pending.clear(); S.loaded = 0; S.towers = 0; S.city = null; S.status = ''; far.visible = false;
    for (const m of [...skyGroup.children]) { skyGroup.remove(m); m.geometry.dispose(); }
    skyByTile.clear();
  }
  async function start(place) {
    clear(); S.place = place;
    // مدينة محفوظة بمربّعاتها إن وجدت، وإلّا خارطة العالم (كل مدن العالم كاملة)
    const full = await fullCityAt(place.lat, place.lon);
    if (S.place !== place) return false;
    const city = full ? citySource(full) : (world || (world = worldSource()));
    S.city = city; far.visible = true; loadSkyline(city);
    return true;
  }
  let busy = false;
  /** كل إطار: المربّعات حول focus. ينبني مربّع واحد في الإطار على الأكثر (الأقرب أوّلًا). */
  function update(focus) {
    const city = S.city; if (!city || !S.place) return;
    const k = Math.cos(S.place.lat * Math.PI / 180), lat = S.place.lat + focus.z / 110574, lon = S.place.lon - focus.x / (k * 111320);
    const want = city.near(lat, lon, R_LOAD), keepSet = new Set(city.near(lat, lon, R_DROP).map((t) => t.key));
    for (const [key, t] of S.tiles) if (!keepSet.has(key)) { t.dispose(); S.tiles.delete(key); city.drop(key); if (build && build.dropTile) build.dropTile(key); const sm = skyByTile.get(key); if (sm) sm.visible = true; }
    S.loaded = S.tiles.size; S.status = want.some((t) => !S.tiles.has(t.key)) ? 'مربّعات ' + S.tiles.size + '/' + want.length : '';
    if (busy) return;
    const next = want.find((t) => !S.tiles.has(t.key) && !S.pending.has(t.key)); if (!next) return;
    busy = true; S.pending.add(next.key);
    city.get(next.key).then((data) => {
      S.pending.delete(next.key); busy = false;
      if (S.city !== city || !data || S.tiles.has(next.key)) return;
      S.tiles.set(next.key, buildTile(data, tileRect(next.key)));
      if (build && build.addTile) build.addTile(next.key, data.b || []);
      const sm = skyByTile.get(next.key); if (sm) sm.visible = false;
    }, () => { S.pending.delete(next.key); busy = false; });
  }
  /** شوارع حول نقطة من مربّعات المصدر الحالي (للزحمة والمشاة): { ways } أو null لو ما في مصدر. */
  async function roadsAround(lat, lon, r) {
    const city = S.city; if (!city) return null;
    const datas = (await Promise.all(city.near(lat, lon, r).map((t) => city.get(t.key)))).filter(Boolean), k = Math.cos(lat * Math.PI / 180);
    const near = (p) => p.some((q) => Math.hypot((q[0] - lat) * 110574, (q[1] - lon) * k * 111320) <= r);
    return { ways: datas.flatMap((d) => (d.ways || []).filter((w) => near(w.p))) };
  }
  /** معالم المربّعات المبنيّة الحين: [{ n, en, c, x, z }] بإحداثيّات المشهد. */
  function landmarks() {
    const out = []; for (const [, t] of S.tiles) for (const q of t.pois || []) { const v = toLocal(q.p[0], q.p[1]); out.push({ n: q.n, en: q.en, c: q.c, x: v.x, z: v.z }); }
    return out;
  }
  return { start, update, clear, roadsAround, landmarks, group, state: S };
}
