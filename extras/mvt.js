// قارئ مربّعات الخرائط المتّجهة (Mapbox Vector Tile، protobuf) بلا مكتبات — لخارطة العالم المجانيّة (OpenFreeMap، بيانات OpenStreetMap).
//   const layers = decodeMvt(arrayBuffer)  →  { building: { extent, features: [{ type, props, geom }] }, … }
//   type: 1 نقطة، 2 خطّ، 3 مضلّع. geom: [[[x, y], …], …] بإحداثيّات المربّع (0..extent، y لتحت).

function reader(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let pos = 0;
  const varint = () => { let r = 0, s = 0, c; do { c = b[pos++]; if (s < 28) r |= (c & 0x7f) << s; else r += (c & 0x7f) * Math.pow(2, s); s += 7; } while (c & 0x80); return r >>> 0 === r ? r : r; };
  return {
    get pos() { return pos; }, set pos(v) { pos = v; }, len: b.length, b,
    varint,
    svarint() { const v = varint(); return v % 2 === 1 ? (v + 1) / -2 : v / 2; },
    bytes() { const n = varint(), s = pos; pos += n; return b.subarray(s, s + n); },
    string() { const u = this.bytes(); return new TextDecoder().decode(u); },
    double() { const v = new DataView(b.buffer, b.byteOffset + pos, 8).getFloat64(0, true); pos += 8; return v; },
    float() { const v = new DataView(b.buffer, b.byteOffset + pos, 4).getFloat32(0, true); pos += 4; return v; },
    skip(wire) { if (wire === 0) varint(); else if (wire === 1) pos += 8; else if (wire === 2) pos += varint(); else if (wire === 5) pos += 4; else throw new Error('wire ' + wire); },
  };
}
function value(r, end) {
  let v = null;
  while (r.pos < end) {
    const tag = r.varint(), f = tag >> 3, w = tag & 7;
    if (f === 1) v = r.string(); else if (f === 2) v = r.float(); else if (f === 3) v = r.double();
    else if (f === 4 || f === 5) v = r.varint(); else if (f === 6) v = r.svarint(); else if (f === 7) v = !!r.varint(); else r.skip(w);
  }
  return v;
}
function packed(r) { const end = r.varint() + r.pos, out = []; while (r.pos < end) out.push(r.varint()); return out; }
/** أوامر الرسم ← حلقات/خطوط. */
export function geometry(cmds) {
  const rings = []; let x = 0, y = 0, cur = null;
  for (let i = 0; i < cmds.length;) {
    const c = cmds[i++], id = c & 7, n = c >> 3;
    if (id === 1 || id === 2) for (let k = 0; k < n; k++) {
      const dx = cmds[i++], dy = cmds[i++]; x += (dx >> 1) ^ -(dx & 1); y += (dy >> 1) ^ -(dy & 1);
      if (id === 1) { cur = [[x, y]]; rings.push(cur); } else cur.push([x, y]);
    } else if (id === 7 && cur) cur.push([cur[0][0], cur[0][1]]);
  }
  return rings;
}
export function decodeMvt(buf) {
  const r = reader(buf), layers = {};
  while (r.pos < r.len) {
    const tag = r.varint();
    if (tag >> 3 !== 3) { r.skip(tag & 7); continue; }
    const end = r.varint() + r.pos, keys = [], vals = [], feats = []; let name = '', extent = 4096;
    while (r.pos < end) {
      const t = r.varint(), f = t >> 3;
      if (f === 1) name = r.string();
      else if (f === 2) { const fe = r.varint() + r.pos, ft = { type: 0, tags: [], cmds: [] }; while (r.pos < fe) { const t2 = r.varint(), f2 = t2 >> 3; if (f2 === 2) ft.tags = packed(r); else if (f2 === 3) ft.type = r.varint(); else if (f2 === 4) ft.cmds = packed(r); else r.skip(t2 & 7); } feats.push(ft); }
      else if (f === 3) keys.push(r.string());
      else if (f === 4) { const ve = r.varint() + r.pos; vals.push(value(r, ve)); }
      else if (f === 5) extent = r.varint();
      else r.skip(t & 7);
    }
    layers[name] = { extent, features: feats.map((ft) => { const props = {}; for (let i = 0; i + 1 < ft.tags.length; i += 2) props[keys[ft.tags[i]]] = vals[ft.tags[i + 1]]; return { type: ft.type, props, geom: geometry(ft.cmds) }; }) };
  }
  return layers;
}
/** رقم المربّع لإحداثيّ (ويب مركاتور). */
export const tileXY = (lat, lon, z) => { const n = 2 ** z, la = (lat * Math.PI) / 180; return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n)]; };
/** نقطة داخل المربّع (x, y من 0 لـextent) ← خطّ العرض والطول. */
export function tileToLatLon(z, tx, ty, x, y, extent) {
  const n = 2 ** z, lon = ((tx + x / extent) / n) * 360 - 180, m = Math.PI * (1 - (2 * (ty + y / extent)) / n);
  return [(Math.atan(Math.sinh(m)) * 180) / Math.PI, lon];
}
