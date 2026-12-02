// «مدينتك الحقيقيّة»: العالم كلّه — أيّ مدينة كاملة من خارطة العالم المجانيّة (OpenFreeMap: مربّعات متّجهة من OpenStreetMap،
// بلا مفتاح ولا حدّ ولا كلفة). المربّع z14 (~٢ كم) يتحوّل لنفس شكل مربّعات اللعبة { ways, b, areas, trees, water } فيرسمه
// real3d-stream.js كما هو، والمباني تنبني بـreal3d-build.js. (المالك ٢ ديسمبر: «اريد اللعبه عالميه… على الاقل 30 مدينه… كامله».)
//
//   const src = worldSource();   src.near(lat, lon, r) → [{ key, d }]   src.get(key) → Promise<data>   src.rect(key) → { s, w, n, e }

import { decodeMvt, tileToLatLon } from './mvt.js?v=1';

export const Z = 14;
const TILEJSON = 'https://tiles.openfreemap.org/planet';
// أنواع الشوارع في الخارطة ← أنواعنا (roadStyle في real3d-ground.js)
const ROAD = { motorway: 'motorway', trunk: 'trunk', primary: 'primary', secondary: 'secondary', tertiary: 'tertiary', minor: 'residential', service: 'service', track: 'track', path: 'footway', pier: 'footway', raceway: 'service', busway: 'service' };
// الغطاء والاستعمال ← ألوان أرضنا (AREA_COLOURS)
export function areaOf(layer, p) {
  const c = p.class, s = p.subclass;
  if (layer === 'park') return 'green';
  if (layer === 'landcover') return c === 'wood' ? 'forest' : c === 'grass' ? (s === 'golf_course' ? 'golf' : 'green') : c === 'sand' ? 'sand' : c === 'farmland' ? 'green' : c === 'wetland' ? 'green' : '';
  if (layer === 'landuse') return ['residential', 'commercial', 'retail', 'neighbourhood', 'school', 'university', 'college', 'hospital', 'religion', 'kindergarten'].includes(c) ? 'urban' : ['industrial', 'railway', 'garages', 'quarry', 'military'].includes(c) ? 'industrial' : c === 'stadium' || c === 'pitch' ? 'pitch' : c === 'cemetery' ? 'green' : '';
  return '';
}
const ringArea = (r) => { let a = 0; for (let i = 0; i + 1 < r.length; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return a / 2; };
/** قصّ حلقة على مربّع 0..E (الخارطة تعطي حواف زايدة فالمبنى على الحدّ يطلع مرّتين). */
export function clipToTile(ring, E) {
  let out = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring.slice();
  for (const [axis, lim, keepLess] of [[0, 0, false], [0, E, true], [1, 0, false], [1, E, true]]) {
    const src = out; out = [];
    const ins = (p) => (keepLess ? p[axis] <= lim : p[axis] >= lim);
    for (let i = 0; i < src.length; i++) {
      const a = src[i], b = src[(i + 1) % src.length], ia = ins(a), ib = ins(b);
      if (ia) out.push(a);
      if (ia !== ib) { const t = (lim - a[axis]) / (b[axis] - a[axis]); out.push(axis === 0 ? [lim, a[1] + (b[1] - a[1]) * t] : [a[0] + (b[0] - a[0]) * t, lim]); }
    }
    if (out.length < 3) return [];
  }
  return out;
}
/** خطّ مقصوص على المربّع (القطع اللي داخله بس). */
export function clipLineToTile(pts, E) {
  const parts = []; let cur = null;
  const inside = (p) => p[0] >= 0 && p[0] <= E && p[1] >= 0 && p[1] <= E;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    if (inside(a) || inside(b)) { if (!cur) { cur = [a]; parts.push(cur); } cur.push(b); } else cur = null;
  }
  return parts;
}
let hashN = 0;
/** مربّع الخارطة ← بيانات مربّع اللعبة. */
export function convert(layers, z, tx, ty) {
  const out = { ways: [], b: [], areas: [], trees: [], water: [], pois: [] };
  const ll = (E) => (q) => { const [la, lo] = tileToLatLon(z, tx, ty, q[0], q[1], E); return [Math.round(la * 1e6) / 1e6, Math.round(lo * 1e6) / 1e6]; };
  const b = layers.building;
  if (b) { const f = ll(b.extent); for (const ft of b.features) { if (ft.type !== 3 || ft.props.hide_3d) continue;
    for (const ring of ft.geom) { if (ring.length < 4 || ringArea(ring) <= 0) continue;          // الحلقة الخارجيّة بس (الفتحات تنتهمل)
      const c = clipToTile(ring, b.extent); if (c.length < 3) continue;
      const h = +ft.props.render_height || 6, mh = +ft.props.render_min_height || 0;
      const q = { id: tx * 1e7 + ty * 1e3 + (hashN = (hashN + 1) % 1e6) + ring.length / 1e3, h: Math.max(3, h), p: c.map(f), real: ft.props.render_height ? 1 : 0 }; if (mh > 0 && mh < h) q.mh = mh; if (ft.props.colour) q.c = ft.props.colour;
      out.b.push(q); } } }
  const t = layers.transportation;
  if (t) { const f = ll(t.extent); for (const ft of t.features) { if (ft.type !== 2) continue; const cls = String(ft.props.class || ''); let ty2 = ROAD[cls]; if (!ty2) continue;
    if (ft.props.ramp && /^(motorway|trunk|primary|secondary|tertiary)$/.test(ty2)) ty2 += '_link';
    for (const line of ft.geom) for (const part of clipLineToTile(line, t.extent)) { if (part.length < 2) continue;
      const w = { t: ty2, o: ft.props.oneway ? 1 : 0, p: part.map(f) }; if (ft.props.brunnel === 'bridge') w.br = 1; if (ft.props.brunnel === 'tunnel') w.tu = 1; out.ways.push(w); } } }
  for (const name of ['landuse', 'landcover', 'park']) { const L = layers[name]; if (!L) continue; const f = ll(L.extent);
    for (const ft of L.features) { if (ft.type !== 3) continue; const k = areaOf(name, ft.props); if (!k) continue; const r = ft.geom.map((g) => clipToTile(g, L.extent)).filter((g) => g.length >= 3); if (r.length) out.areas.push({ k, r: r.map((g) => g.map(f)) }); } }
  const wl = layers.water;
  if (wl) { const f = ll(wl.extent); for (const ft of wl.features) { if (ft.type !== 3) continue; const r = ft.geom.map((g) => clipToTile(g, wl.extent)).filter((g) => g.length >= 3); if (r.length) out.water.push(r.map((g) => g.map(f))); } }
  // معالم بأسمائها (للمهمّة «معالم المدينة»): المتاحف والآثار والحدائق الكبيرة والجوامع والأسواق… بالاسم العربي إن وجد
  const pl = layers.poi;
  if (pl) { const f = ll(pl.extent); const want = /^(attraction|museum|monument|castle|park|zoo|stadium|place_of_worship|marketplace|shopping|art_gallery|theatre|viewpoint|aquarium|theme_park|library|university|town_hall)$/;
    const list = []; for (const ft of pl.features) { const pr = ft.props; if (ft.type !== 1 || !(want.test(pr.class) || want.test(pr.subclass))) continue; const n = pr['name:ar'] || pr.name_int || pr.name; if (!n) continue; const q = ft.geom[0] && ft.geom[0][0]; if (!q || q[0] < 0 || q[1] < 0 || q[0] > pl.extent || q[1] > pl.extent) continue;
      list.push({ n: String(n).slice(0, 40), en: String(pr['name:en'] || pr.name_int || n).slice(0, 40), c: String(pr.subclass || pr.class), r: +pr.rank || 99, p: f(q) }); }
    list.sort((a, c) => a.r - c.r); out.pois = list.slice(0, 30); }
  const RANK = { urban: 0, industrial: 0, parking: 1, green: 2, forest: 2, golf: 2, pitch: 3, sand: 4 };
  out.areas.sort((a, c) => RANK[a.k] - RANK[c.k]);
  return out;
}

export function worldSource(fetchFn = (typeof fetch === 'function' ? fetch.bind(globalThis) : null)) {
  let url = null; const cache = new Map();
  const base = () => url || (url = fetchFn(TILEJSON).then((r) => r.json()).then((j) => j.tiles[0]).catch(() => { url = null; return null; }));
  const n = 2 ** Z;
  const rect = (key) => { const [x, y] = key.split('_').map(Number), nw = tileToLatLon(Z, x, y, 0, 0, 1), se = tileToLatLon(Z, x, y, 1, 1, 1); return { s: se[0], w: nw[1], n: nw[0], e: se[1] }; };
  return {
    name: 'world', rect,
    near(lat, lon, r) {
      const k = Math.cos((lat * Math.PI) / 180), dLat = r / 110574, dLon = r / (k * 111320), out = [];
      const tx = (lo) => Math.floor(((lo + 180) / 360) * n), ty = (la) => { const a = (la * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(a) + 1 / Math.cos(a)) / Math.PI) / 2) * n); };
      for (let x = tx(lon - dLon); x <= tx(lon + dLon); x++) for (let y = ty(lat + dLat); y <= ty(lat - dLat); y++) {
        const key = x + '_' + y, q = rect(key), cl = Math.min(Math.max(lat, q.s), q.n), co = Math.min(Math.max(lon, q.w), q.e), d = Math.hypot((lat - cl) * 110574, (lon - co) * k * 111320);
        if (d <= r) out.push({ key, d });
      }
      return out.sort((a, c) => a.d - c.d);
    },
    get(key) {
      if (!cache.has(key)) cache.set(key, base().then((u) => { if (!u) return null; const [x, y] = key.split('_').map(Number); return fetchFn(u.replace('{z}', Z).replace('{x}', x).replace('{y}', y)).then((r) => (r.ok ? r.arrayBuffer() : null)).then((buf) => (buf ? convert(decodeMvt(buf), Z, x, y) : { ways: [], b: [], areas: [], trees: [], water: [], pois: [] })); }).catch(() => { cache.delete(key); return null; }));
      return cache.get(key);
    },
    drop(key) { cache.delete(key); },
  };
}
