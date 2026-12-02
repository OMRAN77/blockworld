// «مدينتك الحقيقيّة»: الأرض المبنيّة من الصفر لمدن الخليج — بدل صور Google فوقها مبانٍ.
// Google عنده لمدن الخليج صورة جوّية مسطّحة بلا مباني (والصفحة تعلّق وهي تفحص صورته)، فالمدينة كلها تنبني من بيانات
// OpenStreetMap المحفوظة (extras/data/): أرض بألوان مساحاتها (حدائق، رمل، مواقف…)، بحر وقنوات بسطح لامع، شوارع بحاراتها
// وخطوطها وأرصفتها، نخل وأشجار على الأرصفة وفي الحدائق. المباني في real3d-build.js. (المالك ١-٢ ديسمبر: «ابنيها من الصفر
// … نفس جوجل ارث لكن بطريقة 3d، شبه حقيقي».)
//
//   const ground = initGround({ THREE, scene, toLocal });   ground.show(data, place);   ground.clear();
//   ground.group (الرسم)   ground.state (أرقام)   makeCollider(THREE) (الأرض اللي تقف عليها السيّارة)
//
// الإحداثيّات هنا إحداثيّات المشهد: x (غرب +)، z (شمال +)، والأرض عند y = 0.

export const CELL = 4, N = 1152, HALF = (CELL * N) / 2;          // مربّع ٤٬٦٠٨ م بدقّة ٤ م للبكسل

// ------------------------------------------------------------------ دوالّ صرفة (بلا THREE) تنفحص كما هي
/** نقطة داخل حلقة؟ ring: [[x, z], ...] */
export function pointInRing(x, z, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
/**
 * أين البحر؟ coast: خطوط الساحل [[ [x, z], ... ], ...] بإحداثيّات المشهد. في OpenStreetMap البرّ على يسار اتّجاه الخطّ والماء على يمينه؛
 * وفي إحداثيّات المشهد (x غرب، z شمال) يمين الاتّجاه (dx, dz) هو (-dz, dx). نرسم الساحل حاجزًا على شبكة، ونملأ الماء من نقاط على
 * يمينه (ملء رباعي الاتّصال ما يعبر خطًّا مرسومًا بنقاط متجاورة قطريًّا). ترجع { sea: Uint8Array(n*n) (1 = بحر), pct }.
 * لو انفتح الملء على كل الخريطة (ساحل ناقص) نرجّع بلا بحر بدل خريطة كلّها ماء.
 */
export function seaMask(coast, n = N, cell = CELL) {
  const half = (n * cell) / 2, bar = new Uint8Array(n * n), sea = new Uint8Array(n * n);
  const ix = (x) => Math.floor((x + half) / cell), iz = (z) => Math.floor((z + half) / cell), inb = (a, b) => a >= 0 && b >= 0 && a < n && b < n;
  const seeds = [];
  for (const line of coast) {
    for (let i = 0; i + 1 < line.length; i++) {
      const [x0, z0] = line[i], [x1, z1] = line[i + 1], dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
      if (L < 1e-6) continue;
      let a = ix(x0), b = iz(z0);
      const a1 = ix(x1), b1 = iz(z1), adx = Math.abs(a1 - a), adz = Math.abs(b1 - b), sx = a < a1 ? 1 : -1, sz = b < b1 ? 1 : -1;
      let err = adx - adz;
      for (let guard = 0; guard < 30000; guard++) {
        if (inb(a, b)) bar[b * n + a] = 1;
        if (a === a1 && b === b1) break;
        const e2 = 2 * err;
        if (e2 > -adz) { err -= adz; a += sx; }
        if (e2 < adx) { err += adx; b += sz; }
      }
      const steps = Math.max(1, Math.round(L / 150));                    // نقطة بذرة كل ١٥٠ م على اليمين
      for (let s = 0; s < steps; s++) { const t = (s + 0.5) / steps; seeds.push([ix(x0 + dx * t + (-dz / L) * cell * 2.5), iz(z0 + dz * t + (dx / L) * cell * 2.5)]); }
    }
  }
  // نسمّي كل منطقة مملوءة برقم، وكل بذرة تصوّت لمنطقتها: بذرة وقعت بالغلط على البرّ (ساحل بتجريد أو اتّجاه معكوس) تفتح منطقة البرّ كلّها
  // لكن أصواتها قليلة؛ البحر الحقيقيّ تصوّت له مئات البذور. نقبل المناطق اللي أصواتها ≥ ربع أصوات أكبر منطقة تصويتًا.
  const label = new Uint16Array(n * n), stack = new Int32Array(n * n), cells = [0], votes = [0];
  for (const [sa, sb] of seeds) {
    if (!inb(sa, sb)) continue;
    const at = sb * n + sa;
    if (bar[at]) continue;
    if (!label[at]) {
      const id = cells.length; if (id > 60000) break;
      let top = 0, cnt = 1; stack[top++] = at; label[at] = id;
      while (top) {
        const c = stack[--top], a = c % n, b = (c - a) / n;
        if (a > 0 && !bar[c - 1] && !label[c - 1]) { label[c - 1] = id; stack[top++] = c - 1; cnt++; }
        if (a < n - 1 && !bar[c + 1] && !label[c + 1]) { label[c + 1] = id; stack[top++] = c + 1; cnt++; }
        if (b > 0 && !bar[c - n] && !label[c - n]) { label[c - n] = id; stack[top++] = c - n; cnt++; }
        if (b < n - 1 && !bar[c + n] && !label[c + n]) { label[c + n] = id; stack[top++] = c + n; cnt++; }
      }
      cells.push(cnt); votes.push(0);
    }
    votes[label[at]]++;
  }
  const best = Math.max(0, ...votes), ok = new Uint8Array(votes.length);
  let count = 0;
  for (let i = 1; i < votes.length; i++) if (votes[i] >= Math.max(2, best * 0.25)) { ok[i] = 1; count += cells[i]; }
  const pct = count / (n * n);
  if (!count || pct > 0.92) return { sea, pct: 0, leaked: pct > 0.92 };
  for (let i = 0; i < n * n; i++) if (label[i] && ok[label[i]]) sea[i] = 1;
  return { sea, pct, leaked: false };
}

const RANK = { footway: 0, path: 0, cycleway: 0, pedestrian: 0, steps: 0, track: 0, service: 1, living_street: 2, residential: 2, unclassified: 2, tertiary: 3, tertiary_link: 3, secondary: 4, secondary_link: 4, primary: 5, primary_link: 5, trunk: 6, trunk_link: 6, motorway: 7, motorway_link: 7 };
/** شكل الشارع من نوعه وحاراته (الخارطة): العرض، عدد الحارّات، الطبقة، وهل فيه خطوط. */
export function roadStyle(type, lanes, oneway, width) {
  const link = /_link$/.test(type), base = type.replace(/_link$/, ''), rank = RANK[type] != null ? RANK[type] : 2;
  if (rank === 0) return { rank, walk: true, width: width || (base === 'pedestrian' ? 5 : 2), lanes: 0, link, marked: false };
  const def = { motorway: 3, trunk: oneway ? 2 : 4, primary: oneway ? 2 : 4, secondary: 2, tertiary: 2, residential: 2, unclassified: 2, living_street: 2, service: 1 }[base] || 2;
  let n = lanes || def; if (link) n = Math.min(n, 2);
  const w = width || Math.max(n * 3.4, base === 'service' ? 4 : 5.5);
  return { rank, walk: false, width: w, lanes: n, link, marked: w >= 6.5 && base !== 'service' };
}
/**
 * شريط عرضه width على خطّ pts [[x, z], ...]: يرجع { pos, uv, idx } جاهزة للدمج. u من ٠ (يسار) إلى ١ (يمين)، وv = المسافة / vLen.
 * الاتّجاه الأمامي للمثلّث لفوق (+y) دائمًا.
 */
export function ribbon(pts, width, y, vLen = 12) {
  const pos = [], uv = [], idx = [], n = pts.length;
  if (n < 2) return { pos, uv, idx };
  let cum = 0;
  const seg = (i) => { const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dz) || 1e-9; return [dx / L, dz / L, L]; };
  for (let i = 0; i < n; i++) {
    const a = seg(Math.max(0, i - 1)), b = seg(Math.min(n - 2, i));
    let tx = a[0] + b[0], tz = a[1] + b[1], tl = Math.hypot(tx, tz);
    if (tl < 1e-6) { tx = b[0]; tz = b[1]; tl = 1; }
    tx /= tl; tz /= tl;
    const nx = -tz, nz = tx, cos = Math.max(0.55, nx * -b[1] + nz * b[0]), m = 1 / cos, hw = (width / 2) * Math.min(m, 1.8);
    if (i > 0) cum += seg(i - 1)[2];
    const px = pts[i][0], pz = pts[i][1];
    pos.push(px + nx * hw, y, pz + nz * hw, px - nx * hw, y, pz - nz * hw);
    uv.push(0, cum / vLen, 1, cum / vLen);
  }
  for (let i = 0; i + 1 < n; i++) { const l0 = i * 2, r0 = l0 + 1, l1 = l0 + 2, r1 = l0 + 3; idx.push(l0, r0, l1, r0, r1, l1); }
  // الوجه لفوق: لو أوّل مثلّث وجهه لتحت نقلب الترتيب
  const ax = pos[3] - pos[0], az = pos[5] - pos[2], bx = pos[6] - pos[0], bz = pos[8] - pos[2];
  if (az * bx - ax * bz < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  return { pos, uv, idx };
}
/** مواضع أشجار على جانبي شارع: كل gap متر، على بُعد offset من محوره، باحتمال prob. pts بالمشهد؛ rnd() دالّة عشوائيّة ثابتة. */
export function alongRoad(pts, offset, gap, prob, rnd) {
  const out = []; let carry = gap * rnd();
  for (let i = 0; i + 1 < pts.length; i++) {
    const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dz);
    if (L < 1e-6) continue;
    const nx = -dz / L, nz = dx / L;
    for (let d = carry; d < L; d += gap) {
      const x = pts[i][0] + (dx / L) * d, z = pts[i][1] + (dz / L) * d;
      for (const s of [-1, 1]) if (rnd() < prob) out.push([x + nx * offset * s, z + nz * offset * s]);
    }
    carry = ((carry - L) % gap + gap) % gap;
  }
  return out;
}
export const rngOf = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** لون كل نوع مساحة على الأرض. */
export const AREA_COLOURS = { urban: '#c2b79e', industrial: '#b9b2a3', parking: '#86868a', green: '#6f9548', forest: '#4b7a3a', golf: '#7cab52', pitch: '#729f52', sand: '#e6d6a8', water: '#3f8fb2' };
export const SAND = '#c8b389';

// ------------------------------------------------------------------ الرسم (THREE)
const ROAD_COL = { 0: '#c4bfb3', 1: '#5a5957', 2: '#535250', 3: '#4e4d4b', 4: '#4a4947', 5: '#474644', 6: '#434240', 7: '#403f3d' };          // أسفلت محايد (الأزرقيّ كان يبان بلاستيك)
export function initGround({ THREE, scene, toLocal, hi = true }) {
  const SC = hi ? 2 : 1;          // الحاسوب: الأرض ٢ م للبكسل (٢٣٠٤²)، والجوّال ٤ م
  const group = new THREE.Group(); group.name = 'osm-ground'; scene.add(group);
  const state = { roads: 0, trees: 0, areas: 0, seaPct: 0, leaked: false };
  const owned = [];                       // اللي نتخلّص منه (خامات، هندسة، خامات الصور)
  const own = (o) => { owned.push(o); return o; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const texture = (c, repeat) => { const t = own(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

  function clear() {
    for (const m of [...group.children]) group.remove(m);
    for (const o of owned.splice(0)) o.dispose && o.dispose();
    state.roads = state.trees = state.areas = 0;
  }

  // —— خامة الشارع: مقطع عرضي (حدود وحارّات وخطّ وسط) يتكرّر كل ١٢ م على الطول
  const roadTex = new Map();
  function roadTexture(lanes, oneway, marked, rank) {
    const key = lanes + (oneway ? 'o' : 't') + (marked ? 'm' : 'u') + rank;
    if (roadTex.has(key)) return roadTex.get(key);
    const c = canvas(128, 128), g = c.getContext('2d'), rnd = rngOf(rank * 97 + lanes);
    g.fillStyle = ROAD_COL[rank] || '#4a4a4f'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 380; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'; g.fillRect(rnd() * 128, rnd() * 128, 2 + rnd() * 3, 2 + rnd() * 3); }
    if (marked) {
      g.fillStyle = 'rgba(245,245,240,.92)'; g.fillRect(4, 0, 3, 128); g.fillRect(121, 0, 3, 128);                                   // حدّا الطريق
      for (let k = 1; k < lanes; k++) {
        const x = (k / lanes) * 128;
        if (!oneway && lanes % 2 === 0 && k === lanes / 2) { g.fillStyle = 'rgba(245,245,240,.95)'; g.fillRect(x - 3.5, 0, 2.2, 128); g.fillRect(x + 1.3, 0, 2.2, 128); }       // خطّ الوسط المزدوج
        else { g.fillStyle = 'rgba(245,245,240,.9)'; g.fillRect(x - 1.5, 6, 3, 38); }                                                       // حارّات متقطّعة
      }
    }
    const t = texture(c, true); roadTex.set(key, t); return t;
  }

  // —— الأرض (ألوان المساحات) والماء (سطح لامع بقناع)
  // صورة الأرض مثل الصور الجوّيّة: ألوان المساحات، تحت كل مبنى بلاط وظلّ ناعم حوله، وحبيبات وتموّج لوني (الأرض الحقيقيّة ما هي لون واحد)
  function maskCanvas(sea, r, gr, b) {
    const m = canvas(N, N), g = m.getContext('2d'), im = g.createImageData(N, N), d = im.data;
    for (let i = 0; i < N * N; i++) if (sea[i]) { const o = i * 4; d[o] = r; d[o + 1] = gr; d[o + 2] = b; d[o + 3] = 255; }
    g.putImageData(im, 0, 0); return m;
  }
  const ringPath = (g, rings, px, pz) => { g.beginPath(); for (const ring of rings) { ring.forEach(([la, lo], i) => { const v = toLocal(la, lo); if (i) g.lineTo(px(v.x), pz(v.z)); else g.moveTo(px(v.x), pz(v.z)); }); g.closePath(); } };
  function paintGround(data, sea) {
    const M = N * SC, c = canvas(M, M), g = c.getContext('2d');
    g.fillStyle = SAND; g.fillRect(0, 0, M, M);
    const px = (x) => ((x + HALF) / CELL) * SC, pz = (z) => ((z + HALF) / CELL) * SC;
    for (const a of data.areas || []) { g.fillStyle = AREA_COLOURS[a.k] || SAND; ringPath(g, a.r, px, pz); g.fill('evenodd'); state.areas++; }
    if (sea) { g.imageSmoothingEnabled = true; g.drawImage(maskCanvas(sea, 0x3f, 0x8f, 0xb2), 0, 0, M, M); }
    // المباني: ظلّ ناعم حول القاعدة ثمّ بلاط فاتح تحتها (يبان من فوق وعند الشارع: المبنى قاعد على الأرض)
    // ساحات مبلّطة حول المباني (١٠ م): المدن ما هي رمل بين العماير
    g.save(); g.strokeStyle = '#bdb6a8'; g.lineJoin = 'round'; g.lineWidth = (20 / CELL) * SC; g.fillStyle = '#bdb6a8';
    for (const b of data.b || []) { if (!b.p || b.p.length < 3) continue; g.beginPath(); b.p.forEach(([la, lo], i) => { const v = toLocal(la, lo); if (i) g.lineTo(px(v.x), pz(v.z)); else g.moveTo(px(v.x), pz(v.z)); }); g.closePath(); g.stroke(); g.fill(); }
    g.restore();
    g.save(); g.shadowColor = 'rgba(40,30,20,.45)'; g.shadowBlur = 5 * SC; g.fillStyle = '#b3ac9e';
    for (const b of data.b || []) { if (!b.p || b.p.length < 3) continue; g.beginPath(); b.p.forEach(([la, lo], i) => { const v = toLocal(la, lo); if (i) g.lineTo(px(v.x), pz(v.z)); else g.moveTo(px(v.x), pz(v.z)); }); g.closePath(); g.fill(); }
    g.restore();
    // حبيبات وتموّج: شبكة خشنة (١٢٨ م) بتداخل خطّي + حبّة لكل بكسل
    const im = g.getImageData(0, 0, M, M), d = im.data, rnd = rngOf(4242), G = 37, coarse = new Float32Array((G + 1) * (G + 1));
    for (let i = 0; i < coarse.length; i++) coarse[i] = rnd() * 2 - 1;
    const fine = new Float32Array((G * 4 + 1) * (G * 4 + 1)); for (let i = 0; i < fine.length; i++) fine[i] = rnd() * 2 - 1;
    const lerp = (arr, n, u, v) => { const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y, i = y * (n + 1) + x; return (arr[i] * (1 - fx) + arr[i + 1] * fx) * (1 - fy) + (arr[i + n + 1] * (1 - fx) + arr[i + n + 2] * fx) * fy; };
    for (let y = 0; y < M; y++) {
      const v = (y / M) * G, v2 = (y / M) * G * 4;
      for (let x = 0; x < M; x++) {
        const o = (y * M + x) * 4, k = 1 + lerp(coarse, G, (x / M) * G, v) * 0.07 + lerp(fine, G * 4, (x / M) * G * 4, v2) * 0.04 + (rnd() - 0.5) * 0.07;
        d[o] = Math.min(255, d[o] * k); d[o + 1] = Math.min(255, d[o + 1] * k); d[o + 2] = Math.min(255, d[o + 2] * k);
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  // لون الماء: فيروزيّ ضحل عند الشاطئ يغمق للأزرق في العمق، وخطّ زبد فاتح على الساحل (مثل الصور الجوّيّة للخليج)
  function paintWaterColour(alpha) {
    const c = canvas(N, N), g = c.getContext('2d');
    const land = canvas(N, N), lg = land.getContext('2d');
    lg.fillStyle = '#fff'; lg.fillRect(0, 0, N, N); lg.globalCompositeOperation = 'destination-out'; lg.drawImage(alpha, 0, 0); lg.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
    g.filter = 'blur(14px)'; g.drawImage(land, 0, 0); g.filter = 'none';          // قرب الشاطئ (المتصفّح اللي ما يدعم filter يعطي لونًا واحدًا)
    const near = g.getImageData(0, 0, N, N), out = g.createImageData(N, N), a = near.data, o = out.data;
    const deep = [22, 92, 140], mid = [36, 130, 168], shallow = [92, 186, 190];
    for (let i = 0; i < N * N; i++) {
      const f = Math.min(1, a[i * 4] / 200), j = i * 4;
      const t = f < 0.5 ? f * 2 : 1, u = f < 0.5 ? 0 : (f - 0.5) * 2;
      for (let k = 0; k < 3; k++) o[j + k] = (deep[k] * (1 - t) + mid[k] * t) * (1 - u) + shallow[k] * u + (f > 0.93 ? 40 : 0);
      o[j + 3] = 255;
    }
    g.putImageData(out, 0, 0); return c;
  }
  function paintWater(data, sea) {
    const c = canvas(N, N), g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
    const px = (x) => (x + HALF) / CELL, pz = (z) => (z + HALF) / CELL;
    g.fillStyle = '#fff';
    for (const a of data.areas || []) if (a.k === 'water') { g.beginPath(); for (const ring of a.r) { ring.forEach(([la, lo], i) => { const v = toLocal(la, lo); if (i) g.lineTo(px(v.x), pz(v.z)); else g.moveTo(px(v.x), pz(v.z)); }); g.closePath(); } g.fill('evenodd'); }
    if (sea) { const im = g.getImageData(0, 0, N, N), d = im.data; for (let i = 0; i < N * N; i++) if (sea[i]) { const o = i * 4; d[o] = d[o + 1] = d[o + 2] = 255; } g.putImageData(im, 0, 0); }
    return c;
  }

  // —— الشوارع والأرصفة
  function buildRoads(data) {
    const acc = new Map();            // مفتاح الخامة -> { mat, pos, uv, idx }
    const bucket = (key, mk) => { let a = acc.get(key); if (!a) { a = { mat: mk(), pos: [], uv: [], idx: [] }; acc.set(key, a); } return a; };
    const add = (a, r) => { const base = a.pos.length / 3; for (const v of r.pos) a.pos.push(v); for (const v of r.uv) a.uv.push(v); for (const i of r.idx) a.idx.push(base + i); };
    const walkMat = (rank) => () => own(new THREE.MeshLambertMaterial({ color: ROAD_COL[0], polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    for (const w of data.ways || []) {
      if (w.tu || !w.p || w.p.length < 2) continue;
      const st = roadStyle(w.t, w.ln, !!w.o, w.wd);
      const pts = w.p.map(([la, lo]) => { const v = toLocal(la, lo); return [v.x, v.z]; });
      state.roads++;
      if (st.walk) { add(bucket('walk', walkMat(0)), ribbon(pts, st.width, 0.03)); continue; }
      if (st.rank >= 2 && st.width < 40) add(bucket('side', () => own(new THREE.MeshLambertMaterial({ color: '#b4b0a6', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))), ribbon(pts, st.width + 4.2, 0.015));      // رصيف على الجانبين
      const key = 'r' + st.rank + '-' + st.lanes + (w.o ? 'o' : 't') + (st.marked ? 'm' : 'u');
      const a = bucket(key, () => own(new THREE.MeshLambertMaterial({ map: roadTexture(st.lanes, !!w.o, st.marked, st.rank), polygonOffset: true, polygonOffsetFactor: -(3 + st.rank), polygonOffsetUnits: -(3 + st.rank) })));
      add(a, ribbon(pts, st.width, 0.04 + st.rank * 0.01, st.width < 6 ? 12 : 12));
    }
    for (const a of acc.values()) {
      const geo = own(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2));
      const nor = new Float32Array(a.pos.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setIndex(a.idx); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, a.mat); m.frustumCulled = false; m.receiveShadow = true; group.add(m);
    }
  }

  // —— نخل وأشجار (نسخ على مجسّم واحد لكل جزء)
  function merged(parts) {
    const pos = [], nor = [], idx = [], uv = [];
    for (const g of parts) { const base = pos.length / 3; const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); } if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) idx.push(base + i); }
    const geo = own(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); return geo;
  }
  function buildTrees(data) {
    const rnd = rngOf(7919), spots = [];          // [x, z, palm?]
    const local = (la, lo) => { const v = toLocal(la, lo); return [v.x, v.z]; };
    for (const w of data.ways || []) {
      if (w.tu || !w.p || w.p.length < 2 || w.br) continue;
      const st = roadStyle(w.t, w.ln, !!w.o, w.wd);
      if (st.walk || st.rank < 2 || st.rank > 5 || st.link) continue;
      const pts = w.p.map(([la, lo]) => local(la, lo));
      for (const [x, z] of alongRoad(pts, st.width / 2 + 3.3, 24, st.rank >= 4 ? 0.6 : 0.4, rnd)) if (Math.abs(x) < HALF && Math.abs(z) < HALF) spots.push([x, z, rnd() < 0.78]);
    }
    for (const a of data.areas || []) {
      if (a.k !== 'green' && a.k !== 'forest' && a.k !== 'golf') continue;
      const ring = a.r[0].map(([la, lo]) => local(la, lo)); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const area = (x1 - x0) * (z1 - z0) * 0.6, want = Math.min(a.k === 'golf' ? 120 : 220, Math.floor(area / (a.k === 'forest' ? 90 : 260)));
      for (let t = 0, got = 0; got < want && t < want * 6; t++) { const x = x0 + (x1 - x0) * rnd(), z = z0 + (z1 - z0) * rnd(); if (pointInRing(x, z, ring)) { spots.push([x, z, rnd() < 0.45]); got++; } }
    }
    for (const [la, lo] of data.trees || []) { const [x, z] = local(la, lo); spots.push([x, z, rnd() < 0.5]); }
    const cap = 6000; if (spots.length > cap) spots.length = cap;
    const palms = spots.filter((s) => s[2]), trees = spots.filter((s) => !s[2]);
    // نخلة: جذع مخروطي، وسعف: ثمان ورقات مائلة
    const fr = []; for (let i = 0; i < 9; i++) { const g = new THREE.PlaneGeometry(4.2, 1.3, 1, 1); g.rotateX(-Math.PI / 2); g.translate(2.1, 0, 0); g.rotateZ(-0.45 + (i % 2) * 0.2); g.rotateY((i / 9) * Math.PI * 2 + (i % 3) * 0.2); fr.push(g); }          // سعفة = مستطيل واحد (٢ مثلّث): عشرات الآلاف نخلة بلا ثقل
    const set = (mesh, list, fn) => { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color(); list.forEach((sp, i) => { fn(sp, p, q, s, c, i); m.compose(p, q, s); mesh.setMatrixAt(i, m); mesh.setColorAt(i, c); }); mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.computeBoundingSphere(); mesh.castShadow = true; group.add(mesh); };
    const R = rngOf(31337), yaw = () => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28);
    if (palms.length) {
      const H = palms.map(() => 6 + R() * 6);
      const trunk = new THREE.Mesh(own(new THREE.CylinderGeometry(0.16, 0.34, 1, 5).translate(0, 0.5, 0)), own(new THREE.MeshStandardMaterial({ color: '#9a7a52', roughness: 1 })));
      // السعفة: عرق في الوسط ووريقات على الجانبين (صورة بشفافيّة)، مو مستطيل أخضر
      const fc = canvas(256, 64), fg = fc.getContext('2d');
      fg.strokeStyle = '#c8d8a0'; fg.lineWidth = 3; fg.beginPath(); fg.moveTo(0, 32); fg.quadraticCurveTo(128, 28, 256, 34); fg.stroke();
      for (let x = 6; x < 250; x += 7) { const L = 30 * Math.sin(Math.PI * (x / 256) * 0.9 + 0.15); fg.strokeStyle = x % 14 ? '#ffffff' : '#e6eedd'; fg.lineWidth = 3; fg.beginPath(); fg.moveTo(x, 31); fg.lineTo(x + 10, 31 - L); fg.moveTo(x, 33); fg.lineTo(x + 10, 33 + L); fg.stroke(); }
      const ft = texture(fc, false);
      const crown = new THREE.Mesh(merged(fr), own(new THREE.MeshStandardMaterial({ color: '#5f9a48', map: ft, alphaTest: 0.4, roughness: 0.85, side: THREE.DoubleSide })));
      const tm = new THREE.InstancedMesh(trunk.geometry, trunk.material, palms.length), cm = new THREE.InstancedMesh(crown.geometry, crown.material, palms.length);
      set(tm, palms, (sp, p, q, s, c, i) => { p.set(sp[0], 0, sp[1]); q.identity(); s.set(1, H[i], 1); c.set('#ffffff'); });
      set(cm, palms, (sp, p, q, s, c, i) => { p.set(sp[0], H[i], sp[1]); q.copy(yaw()); const k = 0.85 + R() * 0.45; s.set(k, k, k); c.setHSL(0.26 + R() * 0.04, 0.4, 0.22 + R() * 0.08); });
    }
    if (trees.length) {
      const H = trees.map(() => 2.2 + R() * 2);
      const tm = new THREE.InstancedMesh(own(new THREE.CylinderGeometry(0.14, 0.24, 1, 5).translate(0, 0.5, 0)), own(new THREE.MeshStandardMaterial({ color: '#7a5a38', roughness: 1 })), trees.length);
      const cm = new THREE.InstancedMesh(own(new THREE.IcosahedronGeometry(1.9, 1)), own(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true })), trees.length);
      set(tm, trees, (sp, p, q, s, c, i) => { p.set(sp[0], 0, sp[1]); q.identity(); s.set(1, H[i], 1); c.set('#ffffff'); });
      set(cm, trees, (sp, p, q, s, c, i) => { p.set(sp[0], H[i] + 1.1, sp[1]); q.copy(yaw()); const k = 0.7 + R() * 0.7; s.set(k, k * (0.8 + R() * 0.3), k); c.setHSL(0.24 + R() * 0.07, 0.42, 0.16 + R() * 0.09); });
    }
    state.trees = palms.length + trees.length;
  }

  function show(data) {
    clear();
    const flat = (data.coast || []).map((line) => line.map(([la, lo]) => { const v = toLocal(la, lo); return [v.x, v.z]; }));
    const sm = flat.length ? seaMask(flat) : null;
    state.seaPct = sm ? sm.pct : 0; state.leaked = !!(sm && sm.leaked);
    const sea = sm && !sm.leaked ? sm.sea : null;
    // أرض بعيدة بلون الرمل تمتدّ لآخر الأفق، تحتها
    const far = new THREE.Mesh(own(new THREE.PlaneGeometry(80000, 80000)), own(new THREE.MeshLambertMaterial({ color: SAND })));
    far.rotation.x = -Math.PI / 2; far.position.y = -0.2; group.add(far);
    const gt = texture(paintGround(data, sea), false);
    const plane = new THREE.Mesh(own(new THREE.PlaneGeometry(CELL * N, CELL * N)), own(new THREE.MeshLambertMaterial({ map: gt })));
    plane.rotation.x = -Math.PI / 2; plane.position.y = 0; plane.receiveShadow = true; group.add(plane);
    // الماء فوقها بسطح لامع: القناع يقصّه (حدوده ناعمة بالترشيح الخطّي)
    const wc = paintWater(data, sea), wt = own(new THREE.CanvasTexture(wc)); wt.anisotropy = 4;
    const wcol = texture(paintWaterColour(wc), false);
    const water = new THREE.Mesh(own(new THREE.PlaneGeometry(CELL * N, CELL * N)), own(new THREE.MeshStandardMaterial({ map: wcol, roughness: 0.08, metalness: 0.35, transparent: true, alphaMap: wt, envMapIntensity: 1.2, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, depthWrite: false })));
    water.rotation.x = -Math.PI / 2; water.position.y = 0.02; water.renderOrder = 1; water.receiveShadow = true; group.add(water);
    buildRoads(data);
    buildTrees(data);
    return state;
  }
  return { show, clear, group, state };
}

/** الأرض اللي تقف عليها السيّارة وتنفحصها الأشعّة: سطح مستوٍ عند y = 0 ما يُرسم. (الخليج مستوٍ؛ وبلا صور Google ما في شي ثقيل نفحصه.) */
export function makeCollider(THREE) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(80000, 80000), new THREE.MeshBasicMaterial({ visible: false }));
  m.rotation.x = -Math.PI / 2; m.updateMatrixWorld(true);
  return m;
}
