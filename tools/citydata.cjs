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
function parse(xml, nodes, ways, rels) {
  for (const m of xml.matchAll(/<node ([^>]*?)\/?>/g)) { const id = attr(m[1], 'id'); if (id && !nodes.has(id)) nodes.set(id, [+attr(m[1], 'lat'), +attr(m[1], 'lon')]); }
  for (const m of xml.matchAll(/<way ([^>]*)>([\s\S]*?)<\/way>/g)) { const id = attr(m[1], 'id'); if (ways.has(id)) continue; const tags = {}; for (const t of m[2].matchAll(/<tag k="([^"]*)" v="([^"]*)"\/>/g)) tags[unx(t[1])] = unx(t[2]); ways.set(id, { id: +id, nd: [...m[2].matchAll(/<nd ref="(\d+)"\/>/g)].map((n) => n[1]), tags }); }
  for (const m of xml.matchAll(/<relation ([^>]*)>([\s\S]*?)<\/relation>/g)) { const id = attr(m[1], 'id'); if (rels.has(id)) continue; const tags = {}; for (const t of m[2].matchAll(/<tag k="([^"]*)" v="([^"]*)"\/>/g)) tags[unx(t[1])] = unx(t[2]); rels.set(id, { id: +id, tags, members: [...m[2].matchAll(/<member type="way" ref="(\d+)" role="([^"]*)"\/>/g)].map((n) => ({ ref: n[1], role: n[2] })) }); }
}
(async () => {
  const O = await import(pathToFileURL(path.join(ROOT, 'extras', 'real3d-osm.js')).href);
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv[2] || '';
  for (const p of PLACES) {
    const key = p.lat.toFixed(3) + '-' + p.lon.toFixed(3), file = path.join(OUT, 'osm-' + key + '.json');
    if (only && !p.en.toLowerCase().includes(only.toLowerCase())) continue;
    const k = Math.cos(p.lat * Math.PI / 180), R = p.flat ? R_BUILD : R_ROAD, RR = R, dLat = R / 110574, dLon = R / (k * 111320);
    const nodes = new Map(), ways = new Map(), rels = new Map(); let tiles = 0, failed = 0;
    const grab = (l, b, r, t, depth = 0) => {
      try { parse(get(`https://api.openstreetmap.org/api/0.6/map?bbox=${l.toFixed(6)},${b.toFixed(6)},${r.toFixed(6)},${t.toFixed(6)}`), nodes, ways, rels); tiles++; }
      catch (e) { if (depth < 2) { const mx = (l + r) / 2, my = (b + t) / 2; for (const [a, c, d, f] of [[l, b, mx, my], [mx, b, r, my], [l, my, mx, t], [mx, my, r, t]]) grab(a, c, d, f, depth + 1); } else failed++; }      // too many nodes in one square: four smaller ones
    };
    for (let la = p.lat - dLat; la < p.lat + dLat; la += STEP) for (let lo = p.lon - dLon; lo < p.lon + dLon; lo += STEP) grab(lo, la, Math.min(lo + STEP, p.lon + dLon), Math.min(la + STEP, p.lat + dLat));
    const geo = (w) => w.nd.map((n) => nodes.get(n)).filter(Boolean).map(([lat, lon]) => ({ lat, lon }));
    const near = (pts, r) => pts.some((q) => Math.hypot((q.lat - p.lat) * 110574, (q.lon - p.lon) * k * 111320) < r);
    const els = [];
    for (const w of ways.values()) { const g = geo(w); if (g.length < 2) continue; if (w.tags.highway && near(g, RR)) els.push({ type: 'way', id: w.id, tags: w.tags, nodes: w.nd.map(Number), geometry: g }); else if (p.flat && (w.tags.building || w.tags['building:part']) && near(g.slice(0, 1), R_BUILD)) els.push({ type: 'way', id: w.id, tags: w.tags, geometry: g }); }
    if (p.flat) for (const r of rels.values()) { if (!r.tags.building || r.tags.type !== 'multipolygon') continue; const members = r.members.map((m) => ({ type: 'way', role: m.role, geometry: ways.has(m.ref) ? geo(ways.get(m.ref)) : [] })).filter((m) => m.geometry.length >= 3); if (members.length && near(members[0].geometry.slice(0, 1), R_BUILD)) els.push({ type: 'relation', id: r.id, tags: r.tags, members }); }
    const roads = O.compactRoads({ elements: els.filter((e) => e.tags.highway && new RegExp('^(' + O.ROAD_TYPES + ')$').test(e.tags.highway)) });
    const b = p.flat ? O.compactBuildings({ elements: els.filter((e) => !e.tags.highway) }).b : [];
    const out = { place: p.en, lat: p.lat, lon: p.lon, made: new Date().toISOString().slice(0, 10), source: '© OpenStreetMap contributors (ODbL)', ways: roads.ways.map((w) => ({ t: w.t, o: w.o, n: [], p: w.p })), b };
    fs.writeFileSync(file, JSON.stringify(out));
    fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(fs.readdirSync(OUT).filter((f) => /^osm-.*\.json$/.test(f)).map((f) => f.slice(4, -5)).sort()));
    console.log(`${p.en}: squares ${tiles}${failed ? ' (failed ' + failed + ')' : ''} · roads ${out.ways.length} · buildings ${b.length} (with a real height ${b.filter((x) => x.real).length}) · ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
  }
})();
