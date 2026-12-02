// node tools/citytiles.cjs [city]  — يقسّم المدينة الكاملة (اللي جابها tools/cityfetch.cjs) مربّعات ٠٫٠١° (~١ كم) للعبة:
//   extras/data/city/<city>/index.json            حدودها والمربّعات الموجودة
//   extras/data/city/<city>/t_<i>_<j>.json       شوارع ومباني ومساحات وأشجار وبحر المربّع
//   extras/data/city/<city>/skyline.json         الأبراج (٤٠ م فوق) بشكل مبسّط: تنشاف من بعيد قبل ما توصل مربّعها
//   extras/data/city/cities.json                 كل المدن الكاملة وحدودها
// البحر يُحسب هني مرّة للمدينة كلها (خطّ الساحل بالتصويت، كل ٨ م) مع عمقه (ضحل قرب الشاطئ ← عميق)، فاللعبة ما تحسبه.
// (المالك ٢ ديسمبر: «الي اريده مدن كامله مش مكان واحد».) البيانات © مساهمو OpenStreetMap (ODbL).
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const { CITIES } = require('./cityfetch.cjs');
const P = require('./osmparse.cjs');
const ROOT = path.join(__dirname, '..'), RAW = process.env.OSMDATA || '/home/user/osmdata', OUT = path.join(ROOT, 'extras', 'data', 'city');
const TILE = 0.01, SEA_CELL = 8, MARGIN = 0.0003;
const r5 = P.r5;

/** قصّ حلقة (Sutherland–Hodgman) على مستطيل [s, w, n, e]. الحلقة [[lat, lon], …]. */
function clipRing(ring, s, w, n, e) {
  let out = ring;
  const edges = [[(p) => p[0] >= s, (a, b) => [s, a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0])]], [(p) => p[0] <= n, (a, b) => [n, a[1] + ((b[1] - a[1]) * (n - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= w, (a, b) => [a[0] + ((b[0] - a[0]) * (w - a[1])) / (b[1] - a[1]), w]], [(p) => p[1] <= e, (a, b) => [a[0] + ((b[0] - a[0]) * (e - a[1])) / (b[1] - a[1]), e]]];
  for (const [inside, cut] of edges) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[i], b = src[(i + 1) % src.length], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push(cut(a, b));
    }
    if (out.length < 3) return [];
  }
  return out;
}
/** أجزاء الخطّ اللي تمرّ على المستطيل (القطعة كاملة لو لمسته). */
function clipLine(pts, s, w, n, e) {
  const parts = []; let cur = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const hit = Math.max(a[0], b[0]) >= s && Math.min(a[0], b[0]) <= n && Math.max(a[1], b[1]) >= w && Math.min(a[1], b[1]) <= e;
    if (hit) { if (!cur) { cur = [a]; parts.push(cur); } cur.push(b); } else cur = null;
  }
  return parts;
}

(async () => {
  const O = await import(pathToFileURL(path.join(ROOT, 'extras', 'real3d-osm.js')).href);
  const only = process.argv[2];
  for (const [name, [S, W, N, E]] of Object.entries(CITIES)) {
    if (only && only !== name) continue;
    const dir = path.join(RAW, name), fromKept = process.argv.includes('--kept');
    if (!fromKept && !fs.existsSync(dir)) { console.log(name, 'no raw data'); continue; }
    const lat0 = (S + N) / 2, k = Math.cos((lat0 * Math.PI) / 180), NI = Math.round((N - S) / TILE), NJ = Math.round((E - W) / TILE);
    const tiles = new Map(), tile = (i, j) => { const key = i + '_' + j; let t = tiles.get(key); if (!t) { t = { ways: [], b: [], areas: [], trees: [], wid: new Set(), bid: new Set(), tid: new Set() }; tiles.set(key, t); } return t; };
    const ti = (lat) => Math.floor((lat - S) / TILE), tj = (lon) => Math.floor((lon - W) / TILE), inBox = (i, j) => i >= 0 && j >= 0 && i < NI && j < NJ;
    const rect = (i, j) => [S + i * TILE - MARGIN, W + j * TILE - MARGIN, S + (i + 1) * TILE + MARGIN, W + (j + 1) * TILE + MARGIN];
    const coast = new Map(), sky = new Map(); let nb = 0, nr = 0, na = 0;
    const putRoad = (w, id) => {
      let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9; for (const [la, lo] of w.p) { i0 = Math.min(i0, ti(la)); i1 = Math.max(i1, ti(la)); j0 = Math.min(j0, tj(lo)); j1 = Math.max(j1, tj(lo)); }
      for (let i = Math.max(0, i0); i <= Math.min(NI - 1, i1); i++) for (let j = Math.max(0, j0); j <= Math.min(NJ - 1, j1); j++) {
        const [s, ww, n, e] = rect(i, j), parts = clipLine(w.p, s, ww, n, e); if (!parts.length) continue;
        const t = tile(i, j); if (t.wid.has(id)) continue; t.wid.add(id);
        for (const p of parts) { const q = { t: w.t, o: w.o, p: p.map(([a, b]) => [r5(a), r5(b)]) }; if (w.ln) q.ln = w.ln; if (w.wd) q.wd = w.wd; if (w.br) q.br = 1; if (w.tu) q.tu = 1; t.ways.push(q); nr++; }
      }
    };
    const putBuilding = (b) => {
      const i = ti(b.p[0][0]), j = tj(b.p[0][1]); if (!inBox(i, j)) return;
      const key = b.id + ':' + b.p[0][0] + ':' + b.p[0][1], t = tile(i, j); if (t.bid.has(key)) return; t.bid.add(key);
      const q = { id: b.id, h: Math.round(b.h * 10) / 10, p: b.p }; if (b.mh) q.mh = b.mh; if (b.real) q.real = 1; if (b.t && b.t !== 'yes') q.t = b.t; if (b.c) q.c = b.c; if (b.rc) q.rc = b.rc; if (b.rs) q.rs = b.rs;
      t.b.push(q); nb++;
      if (b.h >= 40 && !sky.has(key)) { const step = Math.max(1, Math.ceil(b.p.length / 12)); sky.set(key, { k: i + '_' + j, h: q.h, mh: q.mh || 0, c: q.c || '', p: b.p.filter((_, x) => x % step === 0).map(([a, c]) => [r5(a), r5(c)]) }); }
    };
    const putArea = (kind, rs, id) => {          // rs: حلقات [[lat, lon], …] (آخر نقطة = أوّل نقطة)
      let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9; for (const r of rs) for (const [la, lo] of r) { i0 = Math.min(i0, ti(la)); i1 = Math.max(i1, ti(la)); j0 = Math.min(j0, tj(lo)); j1 = Math.max(j1, tj(lo)); }
      for (let i = Math.max(0, i0); i <= Math.min(NI - 1, i1); i++) for (let j = Math.max(0, j0); j <= Math.min(NJ - 1, j1); j++) {
        const t = tile(i, j), key = kind + id; if (t.tid.has(key)) continue;
        const [s, ww, n, e] = rect(i, j), cut = rs.map((r) => clipRing(r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r, s, ww, n, e)).filter((r) => r.length >= 3);
        if (!cut.length) continue; t.tid.add(key);
        t.areas.push({ k: kind, r: cut.map((r) => r.map(([a, b]) => [r5(a), r5(b)])) }); na++;
      }
    };
    const putTree = (id, la, lo) => { const i = ti(la), j = tj(lo); if (!inBox(i, j)) return; const t = tile(i, j); if (t.tid.has('n' + id)) return; t.tid.add('n' + id); t.trees.push([r5(la), r5(lo)]); };
    const keptBoxes = [];
    if (fromKept) {          // تجربة المسار كلّه بالبيانات المحفوظة (المربّع حول وسط كل مدينة) لين تنجاب المدينة كاملة
      for (const f of fs.readdirSync(path.join(ROOT, 'extras', 'data')).filter((x) => /^osm-.*\.json$/.test(x))) {
        const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'extras', 'data', f), 'utf8'));
        if (!(d.lat >= S && d.lat <= N && d.lon >= W && d.lon <= E)) continue;
        keptBoxes.push([d.lat - 0.021, d.lon - 0.023, d.lat + 0.021, d.lon + 0.023]);
        (d.ways || []).forEach((w, x) => putRoad(w, f + 'w' + x));
        (d.b || []).forEach(putBuilding);
        (d.areas || []).forEach((a, x) => putArea(a.k, a.r, f + 'a' + x));
        (d.coast || []).forEach((l, x) => coast.set(f + 'c' + x, l));
        (d.trees || []).forEach(([la, lo], x) => putTree(f + x, la, lo));
        process.stdout.write('k');
      }
    }
    for (const f of fromKept ? [] : fs.readdirSync(dir).filter((x) => x.endsWith('.osm')).sort()) {
      const xml = fs.readFileSync(path.join(dir, f), 'utf8'), nodes = new Map(), ways = new Map(), rels = new Map(), trees = new Map();
      P.parse(xml, nodes, ways, rels, trees);
      const ll = (ids) => ids.map((id) => nodes.get(id)).filter(Boolean), geo = (w) => ll(w.nd).map(([lat, lon]) => ({ lat, lon }));
      // الشوارع
      const roadEls = []; for (const w of ways.values()) if (w.tags.highway && new RegExp('^(' + O.ROAD_TYPES + ')$').test(w.tags.highway)) { const g = geo(w); if (g.length > 1) roadEls.push({ type: 'way', id: w.id, tags: w.tags, nodes: [], geometry: g }); }
      for (const w of O.compactRoads({ elements: roadEls }).ways) putRoad(w, 'w' + w.id + ':' + w.p[0][0]);
      // المباني (والأجزاء)، في مربّع أوّل نقطة
      const bEls = [];
      for (const w of ways.values()) if ((w.tags.building || w.tags['building:part']) && !w.tags.highway) { const g = geo(w); if (g.length > 2) bEls.push({ type: 'way', id: w.id, tags: w.tags, geometry: g }); }
      for (const r of rels.values()) if (r.tags.building && r.tags.type === 'multipolygon') { const members = r.members.map((m) => ({ type: 'way', role: m.role, geometry: ways.has(m.ref) ? geo(ways.get(m.ref)) : [] })).filter((m) => m.geometry.length > 2); if (members.length) bEls.push({ type: 'relation', id: r.id, tags: r.tags, members }); }
      for (const b of O.compactBuildings({ elements: bEls }).b) putBuilding(b);
      // المساحات (مقصوصة على كل مربّع) والساحل
      const area = (kind, rings, id) => { const rs = rings.map((r) => P.simplify(ll(r), 2, lat0, (W + E) / 2, k)).filter((r) => r.length >= 4); if (rs.length) putArea(kind, rs, id); };
      for (const w of ways.values()) {
        if (w.tags.natural === 'coastline') { if (!coast.has(w.id)) coast.set(w.id, ll(w.nd)); continue; }
        const kind = P.areaKind(w.tags); if (kind && w.nd.length > 3 && w.nd[0] === w.nd[w.nd.length - 1] && !w.tags.building) area(kind, [w.nd], 'w' + w.id);
      }
      for (const r of rels.values()) { if (r.tags.type !== 'multipolygon' || r.tags.building) continue; const kind = P.areaKind(r.tags); if (kind) area(kind, P.joinRings(r.members.filter((m) => ways.has(m.ref)).map((m) => ways.get(m.ref).nd)), 'r' + r.id); }
      for (const [id, [la, lo]] of trees) putTree(id, la, lo);
      process.stdout.write('.');
    }
    console.log('');
    // —— البحر للمدينة كلها: الساحل حاجز، بذور على يمينه (البرّ يساره)، المناطق تصوّت، ثمّ العمق من أقرب برّ
    const MX = k * 111320, MY = 110574;
    // البحر على شبكة ٨ م داخل box: [s, w, n, e]. يرجع { depth, at(lat, lon) → ٠..٤, pct }.
    const seaRaster = ([rS, rW, rN, rE]) => {
    const GW = Math.ceil(((rE - rW) * MX) / SEA_CELL), GH = Math.ceil(((rN - rS) * MY) / SEA_CELL);
    const gx = (lon) => ((lon - rW) * MX) / SEA_CELL, gy = (lat) => ((lat - rS) * MY) / SEA_CELL, inb = (a, b) => a >= 0 && b >= 0 && a < GW && b < GH;
    const bar = new Uint8Array(GW * GH), seeds = [];
    for (const line of coast.values()) for (let q = 0; q + 1 < line.length; q++) {
      const x0 = gx(line[q][1]), y0 = gy(line[q][0]), x1 = gx(line[q + 1][1]), y1 = gy(line[q + 1][0]), dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
      if (L < 1e-6) continue;
      const steps = Math.ceil(L * 2) + 1; for (let s = 0; s <= steps; s++) { const a = Math.floor(x0 + (dx * s) / steps), b = Math.floor(y0 + (dy * s) / steps); if (inb(a, b)) { bar[b * GW + a] = 1; if (inb(a + 1, b)) bar[b * GW + a + 1] = 1; } }
      const n = Math.max(1, Math.round((L * SEA_CELL) / 150)); for (let s = 0; s < n; s++) { const t = (s + 0.5) / n; seeds.push([Math.floor(x0 + dx * t + (dy / L) * 2.5), Math.floor(y0 + dy * t - (dx / L) * 2.5)]); }
    }
    const label = new Int32Array(GW * GH), stack = new Int32Array(GW * GH), cells = [0], votes = [0];
    for (const [a, b] of seeds) {
      if (!inb(a, b)) continue; const at = b * GW + a; if (bar[at]) continue;
      if (!label[at]) {
        const id = cells.length; let top = 0, cnt = 1; stack[top++] = at; label[at] = id;
        while (top) { const c = stack[--top], x = c % GW, y = (c - x) / GW;
          if (x > 0 && !bar[c - 1] && !label[c - 1]) { label[c - 1] = id; stack[top++] = c - 1; cnt++; }
          if (x < GW - 1 && !bar[c + 1] && !label[c + 1]) { label[c + 1] = id; stack[top++] = c + 1; cnt++; }
          if (y > 0 && !bar[c - GW] && !label[c - GW]) { label[c - GW] = id; stack[top++] = c - GW; cnt++; }
          if (y < GH - 1 && !bar[c + GW] && !label[c + GW]) { label[c + GW] = id; stack[top++] = c + GW; cnt++; } }
        cells.push(cnt); votes.push(0);
      }
      votes[label[at]]++;
    }
    const best = Math.max(0, ...votes), ok = votes.map((v) => v >= Math.max(2, best * 0.25));
    let seaN = 0; const depth = new Uint8Array(GW * GH);          // ٠ برّ، ١ ضحل … ٤ عميق
    const dist = new Uint16Array(GW * GH).fill(65535); let qh = 0, qt = 0;
    for (let c = 0; c < GW * GH; c++) { const sea = label[c] && ok[label[c]]; if (sea) seaN++; else { dist[c] = 0; stack[qt++] = c; } }
    if (seaN / (GW * GH) > 0.95) { seaN = 0; }
    if (seaN) while (qh < qt) { const c = stack[qh++], d = dist[c] + 1; if (d > 40) continue; const x = c % GW;
      for (const nb2 of [x > 0 ? c - 1 : -1, x < GW - 1 ? c + 1 : -1, c - GW, c + GW]) if (nb2 >= 0 && nb2 < GW * GH && dist[nb2] > d) { dist[nb2] = d; stack[qt++] = nb2; } }
    for (let c = 0; c < GW * GH; c++) if (seaN && dist[c] > 0) { const d = dist[c]; depth[c] = d <= 3 ? 1 : d <= 10 ? 2 : d <= 25 ? 3 : 4; }
    return { pct: seaN / (GW * GH), at: (lat, lon) => { const a = Math.floor(gx(lon)), b = Math.floor(gy(lat)); return inb(a, b) ? depth[b * GW + a] : 0; } };
    };
    const rasters = fromKept ? keptBoxes.map(seaRaster) : [seaRaster([S, W, N, E])];
    const seaPct = rasters.reduce((a, r) => a + r.pct, 0) / rasters.length;
    const TW = Math.ceil((TILE * MX) / SEA_CELL), TH = Math.ceil((TILE * MY) / SEA_CELL);
    // —— الكتابة
    const cdir = path.join(OUT, name); fs.rmSync(cdir, { recursive: true, force: true }); fs.mkdirSync(cdir, { recursive: true });
    let bytes = 0, seaTiles = 0; const keys = [];
    for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) {
      // البحر بالمربّع: صفوف من الجنوب للشمال، كل خليّة رقم العمق، مضغوط (حرف + عدد)
      let rle = '', last = -1, run = 0, any = false;
      for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
        const lon = W + j * TILE + ((x + 0.5) / TW) * TILE, lat = S + i * TILE + ((y + 0.5) / TH) * TILE;
        let v = 0; for (const r of rasters) v = Math.max(v, r.at(lat, lon)); if (v) any = true;
        if (v === last) run++; else { if (run) rle += last + (run > 1 ? String(run) : '') + ','; last = v; run = 1; }
      }
      rle += last + (run > 1 ? String(run) : '');
      const t = tiles.get(i + '_' + j);
      if (!t && !any) continue;
      const out = { ways: t ? t.ways : [], b: t ? t.b : [], areas: t ? t.areas.sort((a, b) => P.AREA_RANK[a.k] - P.AREA_RANK[b.k]) : [], trees: t ? t.trees : [] };
      if (any) { out.sea = { w: TW, h: TH, r: rle }; seaTiles++; }
      const txt = JSON.stringify(out); fs.writeFileSync(path.join(cdir, 't_' + i + '_' + j + '.json'), txt); bytes += txt.length; keys.push(i + '_' + j);
    }
    const skyTxt = JSON.stringify([...sky.values()]); fs.writeFileSync(path.join(cdir, 'skyline.json'), skyTxt);
    fs.writeFileSync(path.join(cdir, 'index.json'), JSON.stringify({ name, box: [S, W, N, E], tile: TILE, ni: NI, nj: NJ, tiles: keys, made: new Date().toISOString().slice(0, 10), source: '© OpenStreetMap contributors (ODbL)' }));
    const all = fs.readdirSync(OUT).filter((d) => fs.existsSync(path.join(OUT, d, 'index.json'))).map((d) => { const x = JSON.parse(fs.readFileSync(path.join(OUT, d, 'index.json'), 'utf8')); return { name: x.name, box: x.box }; });
    fs.writeFileSync(path.join(OUT, 'cities.json'), JSON.stringify(all));
    console.log(`${name}: tiles ${keys.length} (sea ${seaTiles}) · roads ${nr} · buildings ${nb} · areas ${na} · towers ${sky.size} · coast ${coast.size} · sea ${(100 * seaPct).toFixed(1)}% · ${(bytes / 1e6).toFixed(1)} MB + skyline ${(skyTxt.length / 1e6).toFixed(2)} MB`);
  }
})();
