// تحليل XML من OpenStreetMap (api/0.6/map أو Overpass بصيغة xml) وما تحتاجه الأرض المبنيّة — مشترك بين citydata.cjs وcitytiles.cjs.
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
module.exports = { parse, AREA_RANK, areaKind, joinRings, simplify, r5 };
