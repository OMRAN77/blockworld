// «مدينتك الحقيقيّة»: الشوارع والمباني من OpenStreetMap، يجيبها المتصفّح نفسه.
// خادم اللعبة (Vercel) عنوانه مشترك مع آلاف المواقع، وخوادم Overpass ترفضه (HTTP 429) — انشاف يوم ٣٠ نوفمبر:
// «شوارع 0 · سيّارات 0 · مشاة 0». فالخادم يُجرَّب أوّلًا للشوارع (ردّه مخبّأ أسبوعًا)، وإن فشل يسأل المتصفّح الخوادم مباشرة
// (تسمح بذلك: CORS مفتوح)، والمباني من المتصفّح دائمًا. بلا مفاتيح وبلا كلفة. الملفّ بلا استيراد عشان ينفحص كما هو.

export const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
export const ROAD_TYPES = 'motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|living_street|pedestrian|footway|path|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link';
export const roadsQuery = (lat, lon, r) => '[out:json][timeout:25];way(around:' + r + ',' + lat + ',' + lon + ')[highway~"^(' + ROAD_TYPES + ')$"];out geom;';
export const buildingsQuery = (lat, lon, r) => '[out:json][timeout:25];(way(around:' + r + ',' + lat + ',' + lon + ')[building];relation(around:' + r + ',' + lat + ',' + lon + ')[building][type=multipolygon];);out geom tags;';

const r6 = (v) => Math.round(v * 1e6) / 1e6;
/** ردّ Overpass للشوارع، مختصرًا كما يختصره الخادم: { ways: [{ t, o, n, p: [[lat, lon], …] }] } */
export function compactRoads(j) {
  const ways = [];
  for (const e of (j && j.elements) || []) {
    if (e.type !== 'way' || !Array.isArray(e.geometry) || e.geometry.length < 2) continue;
    const tg = e.tags || {}, ln = parseInt(tg.lanes, 10), wd = parseFloat(String(tg.width || '').replace(',', '.'));
    const w = { t: String(tg.highway || ''), o: tg.oneway === 'yes' || tg.oneway === '1' || tg.junction === 'roundabout' ? 1 : 0, n: Array.isArray(e.nodes) ? e.nodes : [], p: e.geometry.map((g) => [r6(g.lat), r6(g.lon)]) };
    if (ln > 0 && ln < 12) w.ln = ln;                                                 // الحارّات والعرض والجسر والنفق: من الخارطة، والرسم يعتمد عليها (real3d-ground.js)
    if (wd > 0.5 && wd < 80) w.wd = wd;
    if (tg.bridge && tg.bridge !== 'no') w.br = 1;
    if (tg.tunnel && tg.tunnel !== 'no') w.tu = 1;
    ways.push(w);
  }
  return { ways };
}

// ارتفاع الدور، وارتفاع المبنى إذا ما انكتب له ارتفاع ولا أدوار: حسب نوعه (والباقي يتنوّع بثبات من رقمه)
export const FLOOR_M = 3.3;
const BY_TYPE = { house: 7, detached: 7, villa: 8, residential: 14, apartments: 24, hotel: 40, office: 36, commercial: 12, retail: 7, industrial: 9, warehouse: 9, mosque: 14, school: 10, hospital: 20, garage: 3, garages: 3, shed: 3, roof: 4, kiosk: 3, hut: 3, construction: 18 };
/** ارتفاع مبنى بالأمتار من وسومه: height، وإلّا building:levels، وإلّا نوعه. real = من بيانات الخريطة لا تقدير. */
export function heightOf(tags, id = 0) {
  const t = tags || {};
  const h = parseFloat(String(t.height || t['building:height'] || '').replace(',', '.'));
  if (h > 1 && h < 1200) return { h, real: true };
  const lv = parseFloat(t['building:levels']);
  if (lv > 0 && lv < 250) return { h: Math.max(3, lv * FLOOR_M + 1), real: true };
  const base = BY_TYPE[t.building] || 11;
  return { h: Math.round(base * (0.8 + ((id * 2654435761 >>> 0) % 1000) / 1000 * 0.5)), real: false };
}
// ألوان المباني من الخارطة (building:colour وroof:colour): hex، أو اسم لون شائع
const NAMED = { white: '#f4f4f0', grey: '#9a9a9a', gray: '#9a9a9a', beige: '#e0d2b4', brown: '#8a6a4a', red: '#b8453a', blue: '#4f7fb8', black: '#2a2a2e', yellow: '#e8d070', green: '#5a8a5a', silver: '#c4c8cc', gold: '#d4af37', cream: '#efe6c8', tan: '#c8b08a', orange: '#d98a3a', lightgrey: '#c8c8c8', darkgrey: '#5a5a5e' };
export function colourOf(v) {
  const s = String(v || '').trim().toLowerCase().replace(/[\s_-]/g, '');
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return '#' + s.slice(1).split('').map((c) => c + c).join('');
  return NAMED[s] || '';
}
/** الارتفاع اللي يبدأ منه الجزء (min_height أو building:min_level): الجزء الأعلى من البرج ما يبدأ من الأرض. */
export function minHeightOf(tags) {
  const t = tags || {}, m = parseFloat(String(t.min_height || '').replace(',', '.'));
  if (m > 0 && m < 1200) return m;
  const lv = parseFloat(t['building:min_level']);
  return lv > 0 && lv < 250 ? lv * FLOOR_M : 0;
}
const ROOFS_PEAK = { pyramidal: 0.35, hipped: 0.3, dome: 0.5, cone: 0.6, onion: 0.6, round: 0.25 };
const inRing = (pt, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/**
 * ردّ Overpass (أو الخادم الرسمي) للمباني: { b: [{ id, h, mh, real, t, name, c, rc, rs, part, p: [[lat, lon], …] }] } — حلقة خارجيّة لكلّ مبنى،
 * مغلقة بلا تكرار آخر نقطة. الجزء (building:part) له ارتفاعه وبدايته ولونه وسقفه: برج خليفة مبنيّ في الخارطة درجات، فكلّ درجة جزء.
 * المبنى اللي له أجزاء داخله ينشال وتبقى أجزاؤه (هذا اتّفاق OpenStreetMap: الأجزاء تحلّ محلّ الحدود).
 */
export function compactBuildings(j) {
  const b = [], ring = (geo) => { const p = (geo || []).map((g) => [r6(g.lat), r6(g.lon)]); if (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); return p; };
  for (const e of (j && j.elements) || []) {
    const tags = e.tags || {}, part = !!tags['building:part'] && tags['building:part'] !== 'no';
    if ((!tags.building && !part) || tags.building === 'no' || tags.location === 'underground') continue;
    const rings = e.type === 'way' ? [ring(e.geometry)] : e.type === 'relation' ? (e.members || []).filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => ring(m.geometry)) : [];
    const hh = heightOf(tags, e.id), mh = minHeightOf(tags), shape = String(tags['roof:shape'] || '');
    for (const p of rings) if (p.length >= 3 && p.length <= 400) b.push({ id: e.id, h: hh.h, mh: mh < hh.h ? mh : 0, real: hh.real, t: String(tags.building || tags['building:part']), name: String(tags.name || tags['name:ar'] || ''), c: colourOf(tags['building:colour'] || tags['building:colour:wall'] || tags.colour), rc: colourOf(tags['roof:colour']), rs: ROOFS_PEAK[shape] ? shape : '', part, p });
  }
  const parts = b.filter((x) => x.part);
  if (!parts.length) return { b };
  const mid = (x) => x.p[0];
  return { b: b.filter((x) => x.part || !parts.some((q) => q.id !== x.id && inRing(mid(q), x.p))) };
}
export const roofPeak = (shape) => ROOFS_PEAK[shape] || 0;

// —— المحفوظ في اللعبة: tools/citydata.cjs يجيب شوارع ومباني كلّ مدينة في القائمة مرّة (٢٫٢ كم حول وسطها) ويحفظها في extras/data/.
// وقت اللعب ما نحتاج أيّ خادم لها: Overpass ما ردّ على متصفّح المالك يوم ١ ديسمبر («يجلب الشوارع… · يجيب المباني…» وبقى كذا)،
// ولمّا سوّق السيّارة على شارع الشيخ زايد (بعيد عن وسط المارينا) ما كان حولها مبنى. فأيّ نقطة داخل مدينة محفوظة تنقرأ من ملفّها.
const kept = new Map();          // 'lat-lon' -> Promise<{ ways, b } | null>
let index = null;                // Promise<[{ key, lat, lon }]>
export const COVER_M = 2600;     // أبعد مسافة من وسط المدينة ننتظر منها بيانات محفوظة
export const keptKey = (lat, lon) => (+lat).toFixed(3) + '-' + (+lon).toFixed(3);
const distM = (lat1, lon1, lat2, lon2) => Math.hypot((lat1 - lat2) * 110574, (lon1 - lon2) * Math.cos(lat1 * Math.PI / 180) * 111320);
const loadIndex = (f) => (index || (index = f('./data/index.json').then((r) => (r.ok ? r.json() : [])).then((a) => (Array.isArray(a) ? a : []).map((key) => { const m = /^(-?\d+\.\d+)-(-?\d+\.\d+)$/.exec(key); return m ? { key, lat: +m[1], lon: +m[2] } : null; }).filter(Boolean)).catch(() => [])));
/** بيانات المدن المحفوظة اللي (lat, lon) داخل تغطيتها: [{ ways, b }] (فاضية إن كانت النقطة برّا كلّ مدينة). */
export async function keptAround(lat, lon, f = (typeof fetch === 'function' ? fetch : null)) {
  const idx = await loadIndex(f), out = [];
  for (const c of idx) {
    if (distM(lat, lon, c.lat, c.lon) > COVER_M) continue;
    if (!kept.has(c.key)) kept.set(c.key, f('./data/osm-' + c.key + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null));
    const d = await kept.get(c.key); if (d) out.push(d);
  }
  return out;
}
// —— المدن الكاملة (tools/citytiles.cjs): كل مدينة مربّعات ٠٫٠١° (~١ كم) في extras/data/city/<name>/، تنقرأ اللي حولك بس وأنت تمشي.
// (المالك ٢ ديسمبر: «الي اريده مدن كامله مش مكان واحد».)
let cityList = null; const cityIdx = new Map(), cityTiles = new Map();
const loadCities = (f) => (cityList || (cityList = f('./data/city/cities.json').then((r) => (r.ok ? r.json() : [])).then((a) => (Array.isArray(a) ? a : [])).catch(() => [])));
/** المدينة الكاملة اللي فيها (lat, lon): { name, box, tile, ni, nj, tiles:Set } أو null. */
export async function fullCityAt(lat, lon, f = (typeof fetch === 'function' ? fetch : null)) {
  const list = await loadCities(f), c = list.find((x) => lat >= x.box[0] && lat <= x.box[2] && lon >= x.box[1] && lon <= x.box[3]);
  if (!c) return null;
  if (!cityIdx.has(c.name)) cityIdx.set(c.name, f('./data/city/' + c.name + '/index.json').then((r) => (r.ok ? r.json() : null)).then((j) => (j ? { ...j, tiles: new Set(j.tiles) } : null)).catch(() => null));
  return cityIdx.get(c.name);
}
/** مربّع واحد من مدينة كاملة (ينحفظ بعد أوّل مرّة). */
export function cityTile(city, key, f = (typeof fetch === 'function' ? fetch : null)) {
  const id = city.name + '/' + key;
  if (!cityTiles.has(id)) cityTiles.set(id, f('./data/city/' + id.replace('/', '/t_') + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return cityTiles.get(id);
}
export const dropTile = (city, key) => cityTiles.delete(city.name + '/' + key);
/** مفاتيح المربّعات (i_j) اللي تلمس دائرة (lat, lon, r) — الأقرب أوّلًا. */
export function tilesNear(city, lat, lon, r) {
  const [S, W] = city.box, T = city.tile, k = Math.cos(lat * Math.PI / 180), dLat = r / 110574, dLon = r / (k * 111320), out = [];
  for (let i = Math.floor((lat - dLat - S) / T); i <= Math.floor((lat + dLat - S) / T); i++) for (let j = Math.floor((lon - dLon - W) / T); j <= Math.floor((lon + dLon - W) / T); j++) {
    const key = i + '_' + j; if (!city.tiles.has(key)) continue;
    const cl = Math.min(Math.max(lat, S + i * T), S + (i + 1) * T), co = Math.min(Math.max(lon, W + j * T), W + (j + 1) * T), d = distM(lat, lon, cl, co);
    if (d <= r) out.push({ key, i, j, d });
  }
  return out.sort((a, b) => a.d - b.d);
}
/** بيانات المربّعات حول نقطة داخل مدينة كاملة: [{ ways, b, … }] أو null إن كانت برّا كل مدينة كاملة. */
export async function tilesAround(lat, lon, r, f = (typeof fetch === 'function' ? fetch : null)) {
  const city = await fullCityAt(lat, lon, f); if (!city) return null;
  return (await Promise.all(tilesNear(city, lat, lon, r).map((t) => cityTile(city, t.key, f)))).filter(Boolean);
}
export const forgetKept = () => { kept.clear(); index = null; cityList = null; cityIdx.clear(); cityTiles.clear(); };          // للاختبارات
const near = (pts, lat, lon, r) => pts.some((q) => distM(lat, lon, q[0], q[1]) <= r);

/** استعلام واحد من المتصفّح: الخوادم بالترتيب، أوّل ردّ سليم. يرجع JSON أو null. */
export async function overpass(query, f = (typeof fetch === 'function' ? fetch : null)) {
  for (const url of MIRRORS) {
    try {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 12000);          // ما نعلّق الصفحة على خادم ما يردّ
      const r = await f(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(query), signal: ctl.signal });
      clearTimeout(tm);
      if (!r.ok) continue;
      const j = await r.json();
      if (!j || !Array.isArray(j.elements) || (j.remark && /error|timed out|out of memory|runtime/i.test(String(j.remark)))) continue;
      return j;
    } catch (e) { /* الخادم التالي */ }
  }
  return null;
}
/** الشوارع حول نقطة: المحفوظ في اللعبة إن كانت وسط مدينة من القائمة، ثمّ خادم اللعبة، ثمّ المتصفّح نفسه. { ways } أو null. */
export async function roadsNear(lat, lon, r, f = (typeof fetch === 'function' ? fetch : null)) {
  const full = await tilesAround(lat, lon, r, f);
  if (full) return { ways: full.flatMap((c) => (c.ways || []).filter((w) => near(w.p, lat, lon, r))) };          // المدينة الكاملة
  const cities = await keptAround(lat, lon, f);
  if (cities.length) return { ways: cities.flatMap((c) => (c.ways || []).filter((w) => near(w.p, lat, lon, r))) };          // المحفوظ: الشوارع اللي في دائرة (lat, lon, r)
  try {
    const x = await f('../api/system?action=osm&lat=' + lat.toFixed(5) + '&lon=' + lon.toFixed(5) + '&r=' + r);
    if (x.ok) { const j = await x.json(); if (j && Array.isArray(j.ways)) return j; }
  } catch (e) { /* المتصفّح يجرّب بنفسه */ }
  const j = await overpass(roadsQuery(lat.toFixed(5), lon.toFixed(5), r), f);
  return j ? compactRoads(j) : null;
}
/** المباني حول نقطة: المحفوظ في اللعبة، وإلّا من المتصفّح. { b } أو null. */
export async function buildingsNear(lat, lon, r, f = (typeof fetch === 'function' ? fetch : null)) {
  const full = await tilesAround(lat, lon, r, f);
  if (full) return { b: full.flatMap((c) => (c.b || []).filter((x) => near([x.p[0]], lat, lon, r))) };          // المدينة الكاملة
  const cities = await keptAround(lat, lon, f);
  if (cities.some((c) => Array.isArray(c.b) && c.b.length)) return { b: cities.flatMap((c) => (c.b || []).filter((x) => near([x.p[0]], lat, lon, r))) };      // المحفوظ: المباني اللي في دائرة (lat, lon, r)
  const j = await overpass(buildingsQuery(lat.toFixed(5), lon.toFixed(5), r), f);
  return j ? compactBuildings(j) : null;
}

// ------------------------------------------------------------------ هندسة المبنى (بلا three: مصفوفات جاهزة)
const area2 = (p) => { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const q = p[(i + 1) % n]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a; };
/** تثليث مضلّع بسيط (قصّ الآذان). p: [[x, z], …] عكس عقارب الساعة. يرجع فهارس مثلّثات. */
export function triangulate(p) {
  const n = p.length, out = [], idx = [];
  for (let i = 0; i < n; i++) idx.push(i);
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inside = (a, b, c, q) => cross(a, b, q) >= 0 && cross(b, c, q) >= 0 && cross(c, a, q) >= 0;
  let guard = n * n + 10;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], a = p[ia], b = p[ib], c = p[ic];
      if (cross(a, b, c) <= 1e-9) continue;                                   // زاوية داخلة أو مستقيمة
      let ear = true;
      for (const k of idx) if (k !== ia && k !== ib && k !== ic && inside(a, b, c, p[k])) { ear = false; break; }
      if (!ear) continue;
      out.push(ia, ib, ic); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) idx.splice(0, 1);                                               // مضلّع معطوب (يقطع نفسه): نكمل بما بقي
  }
  if (idx.length === 3) out.push(idx[0], idx[1], idx[2]);
  return out;
}
/**
 * مبنى واحد: منشور فوق قاعدته. pts: [[x, z], …] بالأمتار. y0: الأرض، h: الارتفاع. bay: عرض الشبّاك بالأمتار.
 * الأبراج فوق ٢٥٠ م تضيق لفوق على أربع درجات (ما تطلع عمود سميك).
 * يرجع { wall: { pos, nor, uv, idx }, roof: { pos, nor, idx } } — مصفوفات أرقام عاديّة.
 */
export function prism(pts, y0, h, bay = 3.2, floor = FLOOR_M, peak = 0) {
  let p = pts.map((q) => [q[0], q[1]]);
  if (area2(p) < 0) p.reverse();
  const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cz = p.reduce((a, q) => a + q[1], 0) / p.length;
  const tiers = h > 250 ? [[0, 0.3, 1], [0.3, 0.55, 0.8], [0.55, 0.78, 0.58], [0.78, 1, 0.34]] : [[0, 1, 1]];
  const wall = { pos: [], nor: [], uv: [], idx: [] }, roof = { pos: [], nor: [], idx: [] };
  for (const [f0, f1, k] of tiers) {
    const q = p.map((v) => [cx + (v[0] - cx) * k, cz + (v[1] - cz) * k]), ya = y0 + h * f0, yb = y0 + h * f1;
    let run = 0;
    for (let i = 0, n = q.length; i < n; i++) {
      const a = q[i], b = q[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const nx = dz / len, nz = -dx / len, base = wall.pos.length / 3;       // لبرّا (الحلقة عكس عقارب الساعة في x‑z)
      wall.pos.push(a[0], ya, a[1], b[0], ya, b[1], b[0], yb, b[1], a[0], yb, a[1]);
      for (let c = 0; c < 4; c++) wall.nor.push(nx, 0, nz);
      const u0 = run / bay, u1 = (run + len) / bay, v0 = (ya - y0) / floor, v1 = (yb - y0) / floor;
      wall.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      wall.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
      run += len;
    }
    const base = roof.pos.length / 3;
    for (const v of q) { roof.pos.push(v[0], yb, v[1]); roof.nor.push(0, 1, 0); }
    const tri = triangulate(q);
    for (let i = 0; i < tri.length; i += 3) roof.idx.push(base + tri[i], base + tri[i + 2], base + tri[i + 1]);      // وجهه لفوق
  }
  if (peak > 0 && tiers.length === 1) {              // a roof that rises to a point: a dome, a cone, a pyramid (a fan to the middle)
    roof.pos = []; roof.nor = []; roof.idx = [];
    const yb = y0 + h, top = [cx, yb + peak, cz];
    for (let i = 0, n = p.length; i < n; i++) {
      const a = p[i], c = p[(i + 1) % n], base = roof.pos.length / 3;
      const v1 = [top[0] - a[0], top[1] - yb, top[2] - a[1]], v2 = [c[0] - a[0], 0, c[1] - a[1]];
      let nx = v1[1] * v2[2] - v1[2] * v2[1], ny = v1[2] * v2[0] - v1[0] * v2[2], nz = v1[0] * v2[1] - v1[1] * v2[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      roof.pos.push(a[0], yb, a[1], top[0], top[1], top[2], c[0], yb, c[1]);
      for (let k = 0; k < 3; k++) roof.nor.push(nx, ny, nz);
      roof.idx.push(base, base + 1, base + 2);
    }
  }
  return { wall, roof };
}
