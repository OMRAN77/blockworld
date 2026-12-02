// node tools/cityfetch.cjs [city]  — يجيب مدن الخليج كاملة من Overpass (مربّعات ٠٫٠٤°) ويخزّنها خامًا خارج المستودع
// (OSMDATA أو ‎/home/user/osmdata‎)، عشان tools/citytiles.cjs يقسّمها مربّعات كيلومتر للعبة. يتشغّل باليد مرّة لكلّ مدينة.
// (المالك ٢ ديسمبر: «الي اريده مدن كامله مش مكان واحد».) البيانات © مساهمو OpenStreetMap (ODbL).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const RAW = process.env.OSMDATA || '/home/user/osmdata';
const SERVER = process.env.OVERPASS || 'https://overpass.kumi.systems/api/interpreter';
// حدود كل مدينة (جنوب، غرب، شمال، شرق): القلب العمراني كامل
const CITIES = {
  dubai: [25.02, 55.08, 25.30, 55.42],
  abudhabi: [24.40, 54.30, 24.56, 54.66],
  riyadh: [24.60, 46.58, 24.84, 46.80],
  doha: [25.24, 51.44, 25.42, 51.62],
};
const STEP = 0.04;
const query = (s, w, n, e) => `[out:xml][timeout:900][maxsize:2000000000][bbox:${s},${w},${n},${e}];
(way[building];way["building:part"];relation[building][type=multipolygon];way[highway];way[landuse];way[leisure];way[natural~"^(water|wood|beach|sand|scrub|grassland|coastline|tree_row)$"];way[amenity=parking];way[waterway];
relation[type=multipolygon][natural~"^(water|wood|beach|sand|scrub|grassland)$"];relation[type=multipolygon][landuse];relation[type=multipolygon][leisure];node[natural=tree];);
(._;>;);out body qt;`;
module.exports = { CITIES, STEP };
if (require.main === module) {
  const only = process.argv[2];
  for (const [name, [S, W, N, E]] of Object.entries(CITIES)) {
    if (only && only !== name) continue;
    const dir = path.join(RAW, name); fs.mkdirSync(dir, { recursive: true });
    let done = 0, skip = 0, fail = 0;
    for (let s = S; s < N - 1e-9; s += STEP) for (let w = W; w < E - 1e-9; w += STEP) {
      const n = Math.min(N, s + STEP), e = Math.min(E, w + STEP), file = path.join(dir, s.toFixed(2) + '_' + w.toFixed(2) + '.osm');
      if (fs.existsSync(file) && fs.statSync(file).size > 200) { skip++; continue; }
      for (let tryN = 0; tryN < 3; tryN++) {
        try {
          const xml = execFileSync('curl', ['-s', '--fail', '--max-time', '1000', '-A', 'blockworld-game/1.0 (one-off city data)', '--data-urlencode', 'data=' + query(s.toFixed(4), w.toFixed(4), n.toFixed(4), e.toFixed(4)), SERVER], { maxBuffer: 2 ** 31 });
          if (!/<osm/.test(xml.slice(0, 400).toString())) throw new Error('not osm');
          fs.writeFileSync(file, xml); done++; break;
        } catch (err) { if (tryN === 2) { fail++; console.log(name, s.toFixed(2), w.toFixed(2), 'failed', String(err.message).slice(0, 80)); } }
      }
      console.log(name, s.toFixed(2), w.toFixed(2), 'ok', done, 'skip', skip, 'fail', fail);
    }
  }
}
