// The two pages brought over from تطبيق عمران (extras/real3d.html «مدينتك الحقيقيّة», extras/car-lab.html «مختبر السيّارات»)
// call /api/system as they do there. This answers only what they need to show, with the same keys and the same store
// (the game is deployed in the same Vercel project):
//   ?action=maps-key        the Google Map Tiles key (it reaches the browser by nature; Google limits it to the site)
//   ?action=osm&lat&lon&r   roads round a point from OpenStreetMap (Overpass mirrors), for the traffic and the walkers
//   ?action=car3d&list=1    the cars already made in تطبيق عمران (reading only)
// Making a new car, or a picture by AI, costs money and needs the owner's sign-in: that stays in تطبيق عمران (the owner's
// choice, 30 November). Secrets are read inside the handler, never when the file loads.

const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const TYPES = 'motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|living_street|pedestrian|footway|path|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link';
const query = (lat, lon, r) => '[out:json][timeout:25];way(around:' + r + ',' + lat + ',' + lon + ')[highway~"^(' + TYPES + ')$"];out geom;';

/** Overpass's answer, cut down: { ways: [{ t, o, n: [ids], p: [[lat, lon], ...] }] }, rounded to 6 places (about 11 cm). */
function compact(j) {
  const ways = [];
  for (const e of (j && j.elements) || []) {
    if (e.type !== 'way' || !Array.isArray(e.geometry) || e.geometry.length < 2) continue;
    ways.push({ t: String((e.tags && e.tags.highway) || ''), o: e.tags && e.tags.oneway === 'yes' ? 1 : 0, n: Array.isArray(e.nodes) ? e.nodes : [],
      p: e.geometry.map((g) => [Math.round(g.lat * 1e6) / 1e6, Math.round(g.lon * 1e6) / 1e6]) });
  }
  return { ways };
}

async function osm(req, res, f) {
  const q = req.query || {};
  const lat = Math.round(Number(q.lat) * 1000) / 1000, lon = Math.round(Number(q.lon) * 1000) / 1000;
  const r = Math.max(200, Math.min(900, Math.round(Number(q.r) || 600)));
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180 || (!lat && !lon)) { res.status(400).json({ error: 'bad lat/lon' }); return; }
  f = f || fetch;
  let last = '';
  for (const url of MIRRORS) {
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 28000);
      const rr = await f(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(query(lat, lon, r)), signal: ctl.signal });
      clearTimeout(tm);
      if (!rr.ok) { last = 'HTTP ' + rr.status; continue; }
      const j = await rr.json();
      if (!j || !Array.isArray(j.elements) || (j.remark && /error|timed out|out of memory|runtime/i.test(String(j.remark)))) { last = 'bad reply'; continue; }
      const out = compact(j);
      res.setHeader('Cache-Control', out.ways.length ? 'public, s-maxage=604800, stale-while-revalidate=86400' : 'public, s-maxage=300');      // kept by the CDN a week, not in the store
      res.status(200).json(out);
      return;
    } catch (e) { last = (e && e.message) || 'fetch'; /* the next mirror */ }
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(502).json({ error: 'overpass_unavailable', detail: String(last).slice(0, 120) });
}

async function cars(req, res, kv) {
  const q = req.query || {};
  if (req.method !== 'GET' || !q.list) { res.status(403).json({ error: 'owner_only', why: 'صنع سيارة جديدة من تطبيق عمران (مختبر السيّارات)، وتطلع هني بعدها.' }); return; }
  let list = [];
  try { const raw = await kv.kvGetRaw('car3d/list'); const v = raw ? JSON.parse(raw) : []; if (Array.isArray(v)) list = v; } catch (e) { list = []; /* no store, or not readable: no cars to show */ }
  const safe = list.filter((c) => c && typeof c.glb === 'string' && /^https:\/\//.test(c.glb)).slice(0, 200)
    .map((c) => ({ id: String(c.id || '').slice(0, 64), glb: c.glb, image: typeof c.image === 'string' && /^https:\/\//.test(c.image) ? c.image : '', desc: String(c.desc || '').slice(0, 300) }));
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ cars: safe });
}

module.exports = async (req, res, deps) => {
  const q = req.query || {}, action = String(q.action || '');
  if (action === 'maps-key') {
    res.setHeader('Cache-Control', 'no-store');
    const key = (process.env.GOOGLE_MAPS_KEY || '').trim();
    if (!key) { res.status(503).json({ error: 'no-key' }); return; }
    res.status(200).json({ key });
    return;
  }
  if (action === 'osm') return osm(req, res, deps && deps.fetch);
  if (action === 'car3d') return cars(req, res, (deps && deps.kv) || require('./_kv.js'));
  res.status(404).json({ error: 'unknown action' });
};
module.exports.compact = compact;
module.exports.query = query;
