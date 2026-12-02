// node tools/citydata.cjs [only-key]
// يجيب مباني وشوارع مدن «مدينتك الحقيقيّة» من خادم OpenStreetMap الرسمي (api.openstreetmap.org/api/0.6/map، بالمربّعات)
// ويحفظها جاهزة في extras/data/osm-<lat>-<lon>.json، عشان تطلع فورًا بدون أيّ خادم وقت اللعب: خوادم Overpass ترفض
// خادم Vercel (429) وما ردّت على متصفّح المالك («يجلب الشوارع… · يجيب المباني…»، ١ ديسمبر). يتشغّل باليد لمّا تنضاف مدينة.
// البيانات © مساهمو OpenStreetMap (ODbL)، والنسبة مكتوبة في الصفحة.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'extras', 'data');
const html = fs.readFileSync(path.join(ROOT, 'extras', 'real3d.html'), 'utf8');
const PLACES = [...html.matchAll(/\{ ar: '([^']+)', en: '([^']+)',( flat: true,)? lat: (-?[\d.]+), lon: (-?[\d.]+)/g)].map((m) => ({ ar: m[1], en: m[2], flat: !!m[3], lat: +m[4], lon: +m[5] }));
const R_BUILD = 2200, R_ROAD = 700, STEP = 0.004;          // الخليج (flat): ٢٫٢ كم حول الوسط للمباني والشوارع (السيّارة تمشي شوارعها)؛ اللي Google يجسّمها شوارعها ٧٠٠ م
const get = (url) => execFileSync('curl', ['-s', '--fail', '--max-time', '120', '-A', 'blockworld-game/1.0 (one-off city data)', url], { maxBuffer: 1 << 30 }).toString('utf8');
const attr = (s, k) => { const m = new RegExp('\\b' + k + '="([^"]*)"').exec(s); return m ? m[1] : ''; };
const unx = (s) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
function parse(xml, nodes, ways, rels, trees) {
  for (const m of xml.matchAll(/<node ([^>]*?)(?:\/>|>([\s\S]*?)<\/node>)/g)) {
    const id = attr(m[1], 'id'); if (!id) continue;
    if (!nodes.has(id)) nodes.set(id, [+attr(m[1], 'lat'), +attr(m[1], 'lon')]);
    if (m[2] && /k="natural" v="tree"/.test(m[2]) && !trees.has(id)) trees.set(id, nodes.get(id));          // شجرة منقوطة في الخارطة
  }
  for (const m of xml.matchAll(/<way ([^>]*)>([\s\S]*?)<\/way>/g)) { const id = attr(m[1], 'id'); if (ways.has(id)) continue; const tags = {}; for (const t of m[2].matchAll(/<tag k="([^"]*)" v="([^"]*)"\/>/g)) tags[unx(t[1])] = unx(t[2]); ways.set(id, { id: +id, nd: [...m[2].matchAll(/<nd ref="(\d+)"\/>/g)].map((n) => n[1]), tags }); }
  for (const m of xml.matchAll(/<relation ([^>]*)>([\s\S]*?)<\/relation>/g)) { const id = attr(m[1], 'id'); if (rels.has(id)) continue; const tags = {}; for (const t of m[2].matchAll(/<tag k="([^"]*)" v="([^"]*)"\/>/g)) tags[unx(t[1])] = unx(t[2]); rels.set(id, { id: +id, tags, members: [...m[2].matchAll(/<member type="way" ref="(\d+)" role="([^"]*)"\/>/g)].map((n) => ({ ref: n[1], role: n[2] })) }); }
}
// —— ما تحتاجه الأرض المبنيّة (مدن الخليج، real3d-ground.js): مياه، حدائق، رمل، ساحل، أشجار
const AREA_RANK = { urban: 0, industrial: 0, parking: 1, green: 2, forest: 2, golf: 2, pitch: 3, sand: 4, water: 5 };
function areaKind(t) {
  if (t.natural === 'water' || t.waterway === 'riverbank' || t.waterway === 'dock' || t.landuse === 'basin' || t.landuse === 'reservoir') return 'water';
  if (t.natural === 'beach' || t.natural === 'sand') return 'sand';
  if (t.leisure === 'golf_course') return 'golf';
  if (t.leisure === 'pitch') return 'pitch';
  if (['park', 'garden', 'playground', 'recreation_ground', 'common', 'dog_park', 'nature_reserve'].includes(t.leisure) || ['grass', 'meadow', 'village_green', 'recreation_ground', 'flowerbed', 'orchard', 'vineyard', 'farmland'].includes(t.landuse) || ['grassland', 'scrub', 'heath'].includes(t.natural)) return 'green';
  if (t.landuse === 'forest' || t.natural === 'wood') return 'forest';
  if (t.amenity === 'parking' || t.landuse === 'garages') return 'parking';
  if (['residential', 'commercial', 'retail', 'institutional', 'education', 'religious'].includes(t.landuse)) return 'urban';
  if (['industrial', 'construction', 'brownfield', 'quarry', 'military'].includes(t.landuse)) return 'industrial';
  return '';
}
/** ربط أجزاء حدّ المضلّع (قوائم عقد) في حلقات مغلقة. */
function joinRings(segs) {
  const out = [], left = segs.map((s) => s.slice()).filter((s) => s.length > 1);
  while (left.length) {
    let cur = left.pop();
    for (let guard = 0; guard < 8000 && cur[0] !== cur[cur.length - 1]; guard++) {
      const end = cur[cur.length - 1], i = left.findIndex((s) => s[0] === end || s[s.length - 1] === end);
      if (i < 0) break;
      let s = left.splice(i, 1)[0]; if (s[0] !== end) s = s.slice().reverse(); cur = cur.concat(s.slice(1));
    }
    if (cur.length > 3 && cur[0] === cur[cur.length - 1]) out.push(cur);
  }
  return out;
}
/** تبسيط خطّ (Douglas-Peucker) بالأمتار: pts [[lat, lon], ...]، tol بالمتر. */
function simplify(pts, tol, lat0, lon0, k) {
  // حلقة مغلقة (أول نقطة = آخر نقطة): الخطّ المستقيم بين أول وآخر نقطة طوله صفر فيبتلع كل شي. نقسمها نصين عند أبعد نقطة.
  if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
    let m = 1, bd = -1; for (let i = 1; i < pts.length - 1; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > bd) { bd = d; m = i; } }
    return simplify(pts.slice(0, m + 1), tol, lat0, lon0, k).concat(simplify(pts.slice(m), tol, lat0, lon0, k).slice(1));
  }
  const xy = pts.map(([la, lo]) => [(lo - lon0) * k * 111320, (la - lat0) * 110574]);
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let best = -1, bd = tol;
    const [ax, ay] = xy[a], [bx, by] = xy[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((xy[i][0] - ax) * dy - (xy[i][1] - ay) * dx) / L; if (d > bd) { bd = d; best = i; } }
    if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const r5 = (v) => Math.round(v * 1e5) / 1e5;

(async () => {
  const O = await import(pathToFileURL(path.join(ROOT, 'extras', 'real3d-osm.js')).href);
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv[2] || '';
  for (const p of PLACES) {
    const key = p.lat.toFixed(3) + '-' + p.lon.toFixed(3), file = path.join(OUT, 'osm-' + key + '.json');
    if (only && !p.en.toLowerCase().includes(only.toLowerCase())) continue;
    const k = Math.cos(p.lat * Math.PI / 180), R = p.flat ? R_BUILD : R_ROAD, RR = R, dLat = R / 110574, dLon = R / (k * 111320);
    const nodes = new Map(), ways = new Map(), rels = new Map(), trees = new Map(); let tiles = 0, failed = 0;
    const grab = (l, b, r, t, depth = 0) => {
      try { parse(get(`https://api.openstreetmap.org/api/0.6/map?bbox=${l.toFixed(6)},${b.toFixed(6)},${r.toFixed(6)},${t.toFixed(6)}`), nodes, ways, rels, trees); tiles++; }
      catch (e) { if (depth < 2) { const mx = (l + r) / 2, my = (b + t) / 2; for (const [a, c, d, f] of [[l, b, mx, my], [mx, b, r, my], [l, my, mx, t], [mx, my, r, t]]) grab(a, c, d, f, depth + 1); } else failed++; }      // too many nodes in one square: four smaller ones
    };
    for (let la = p.lat - dLat; la < p.lat + dLat; la += STEP) for (let lo = p.lon - dLon; lo < p.lon + dLon; lo += STEP) grab(lo, la, Math.min(lo + STEP, p.lon + dLon), Math.min(la + STEP, p.lat + dLat));
    const geo = (w) => w.nd.map((n) => nodes.get(n)).filter(Boolean).map(([lat, lon]) => ({ lat, lon }));
    const near = (pts, r) => pts.some((q) => Math.hypot((q.lat - p.lat) * 110574, (q.lon - p.lon) * k * 111320) < r);
    const els = [];
    for (const w of ways.values()) { const g = geo(w); if (g.length < 2) continue; if (w.tags.highway && near(g, RR)) els.push({ type: 'way', id: w.id, tags: w.tags, nodes: w.nd.map(Number), geometry: g }); else if (p.flat && (w.tags.building || w.tags['building:part']) && near(g.slice(0, 1), R_BUILD)) els.push({ type: 'way', id: w.id, tags: w.tags, geometry: g }); }
    if (p.flat) for (const r of rels.values()) { if (!r.tags.building || r.tags.type !== 'multipolygon') continue; const members = r.members.map((m) => ({ type: 'way', role: m.role, geometry: ways.has(m.ref) ? geo(ways.get(m.ref)) : [] })).filter((m) => m.geometry.length >= 3); if (members.length && near(members[0].geometry.slice(0, 1), R_BUILD)) els.push({ type: 'relation', id: r.id, tags: r.tags, members }); }
    const roads = O.compactRoads({ elements: els.filter((e) => e.tags.highway && new RegExp('^(' + O.ROAD_TYPES + ')$').test(e.tags.highway)) });
    const ground = { areas: [], coast: [], trees: [] };
    if (p.flat) {
      const sq = R + 400, over = (g) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [la, lo] of g) { const x = (lo - p.lon) * k * 111320, z = (la - p.lat) * 110574; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return x1 >= -sq && x0 <= sq && z1 >= -sq && z0 <= sq; };
      const ll = (ids) => ids.map((n) => nodes.get(n)).filter(Boolean);
      const put = (kind, rings) => { const rs = rings.map((r) => simplify(ll(r), 2, p.lat, p.lon, k)).filter((r) => r.length >= 4 && over(r)).map((r) => r.map(([la, lo]) => [r5(la), r5(lo)])); if (rs.length) ground.areas.push({ k: kind, r: rs }); };
      for (const w of ways.values()) {
        if (w.tags.natural === 'coastline') { const g = simplify(ll(w.nd), 3, p.lat, p.lon, k); if (g.length >= 2 && over(g)) ground.coast.push(g.map(([la, lo]) => [r5(la), r5(lo)])); continue; }
        const kind = areaKind(w.tags); if (kind && w.nd.length > 3 && w.nd[0] === w.nd[w.nd.length - 1] && !w.tags.building) put(kind, [w.nd]);
      }
      for (const r of rels.values()) {
        if (r.tags.type !== 'multipolygon' || r.tags.building) continue;
        const kind = areaKind(r.tags); if (!kind) continue;
        put(kind, joinRings(r.members.filter((m) => ways.has(m.ref)).map((m) => ways.get(m.ref).nd)));
      }
      ground.areas.sort((a, b) => AREA_RANK[a.k] - AREA_RANK[b.k]);
      for (const [la, lo] of trees.values()) if (Math.hypot((la - p.lat) * 110574, (lo - p.lon) * k * 111320) < R_BUILD) ground.trees.push([r5(la), r5(lo)]);
    }
    const b = p.flat ? O.compactBuildings({ elements: els.filter((e) => !e.tags.highway) }).b : [];
    const out = { place: p.en, lat: p.lat, lon: p.lon, made: new Date().toISOString().slice(0, 10), source: '© OpenStreetMap contributors (ODbL)', ways: roads.ways.map((w) => { const q = { t: w.t, o: w.o, n: [], p: w.p }; if (w.ln) q.ln = w.ln; if (w.wd) q.wd = w.wd; if (w.br) q.br = 1; if (w.tu) q.tu = 1; return q; }), b, ...(p.flat ? ground : {}) };
    fs.writeFileSync(file, JSON.stringify(out));
    fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(fs.readdirSync(OUT).filter((f) => /^osm-.*\.json$/.test(f)).map((f) => f.slice(4, -5)).sort()));
    console.log(`${p.en}: squares ${tiles}${failed ? ' (failed ' + failed + ')' : ''} · roads ${out.ways.length} · buildings ${b.length} (with a real height ${b.filter((x) => x.real).length}) · areas ${(out.areas || []).length} · coast ${(out.coast || []).length} · trees ${(out.trees || []).length} · ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
  }
})();
