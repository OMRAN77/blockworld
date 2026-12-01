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
    ways.push({ t: String((e.tags && e.tags.highway) || ''), o: e.tags && e.tags.oneway === 'yes' ? 1 : 0, n: Array.isArray(e.nodes) ? e.nodes : [], p: e.geometry.map((g) => [r6(g.lat), r6(g.lon)]) });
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
/** ردّ Overpass للمباني: { b: [{ id, h, real, t, name, p: [[lat, lon], …] }] } — حلقة خارجيّة واحدة لكلّ مبنى، مغلقة بلا تكرار آخر نقطة. */
export function compactBuildings(j) {
  const b = [], ring = (geo) => { const p = (geo || []).map((g) => [r6(g.lat), r6(g.lon)]); if (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); return p; };
  for (const e of (j && j.elements) || []) {
    const tags = e.tags || {};
    if (!tags.building || tags.building === 'no' || tags.location === 'underground') continue;
    const rings = e.type === 'way' ? [ring(e.geometry)] : e.type === 'relation' ? (e.members || []).filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => ring(m.geometry)) : [];
    const hh = heightOf(tags, e.id);
    for (const p of rings) if (p.length >= 3 && p.length <= 400) b.push({ id: e.id, h: hh.h, real: hh.real, t: String(tags.building), name: String(tags.name || tags['name:ar'] || ''), p });
  }
  return { b };
}

// —— المحفوظ في اللعبة: tools/citydata.cjs يجيب شوارع ومباني كلّ مدينة في القائمة مرّة ويحفظها في extras/data/. وقت اللعب ما
// نحتاج أيّ خادم لها (Overpass ما ردّ على متصفّح المالك يوم ١ ديسمبر: «يجلب الشوارع… · يجيب المباني…» وبقى كذا).
const kept = new Map();          // 'lat-lon' -> Promise<{ ways, b } | null>
let index = null;                // Promise<Set<'lat-lon'>>
export const keptKey = (lat, lon) => (+lat).toFixed(3) + '-' + (+lon).toFixed(3);
/** بيانات المدينة المحفوظة إن كان (lat, lon) وسط مدينة من القائمة، وإلّا null. */
export function keptCity(lat, lon, f = (typeof fetch === 'function' ? fetch : null)) {
  const key = keptKey(lat, lon);
  if (!index) index = f('./data/index.json').then((r) => (r.ok ? r.json() : [])).then((a) => new Set(Array.isArray(a) ? a : [])).catch(() => new Set());
  if (!kept.has(key)) kept.set(key, index.then((set) => (set.has(key) ? f('./data/osm-' + key + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null) : null)));
  return kept.get(key);
}
export const forgetKept = () => { kept.clear(); index = null; };          // للاختبارات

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
  const city = await keptCity(lat, lon, f);
  if (city && Array.isArray(city.ways)) return { ways: city.ways };
  try {
    const x = await f('../api/system?action=osm&lat=' + lat.toFixed(5) + '&lon=' + lon.toFixed(5) + '&r=' + r);
    if (x.ok) { const j = await x.json(); if (j && Array.isArray(j.ways)) return j; }
  } catch (e) { /* المتصفّح يجرّب بنفسه */ }
  const j = await overpass(roadsQuery(lat.toFixed(5), lon.toFixed(5), r), f);
  return j ? compactRoads(j) : null;
}
/** المباني حول نقطة: المحفوظ في اللعبة، وإلّا من المتصفّح. { b } أو null. */
export async function buildingsNear(lat, lon, r, f = (typeof fetch === 'function' ? fetch : null)) {
  const city = await keptCity(lat, lon, f);
  if (city && Array.isArray(city.b) && city.b.length) return { b: city.b };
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
export function prism(pts, y0, h, bay = 3.2, floor = FLOOR_M) {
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
  return { wall, roof };
}
