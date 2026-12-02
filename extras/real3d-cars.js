// سيّارات اللعبة المبنيّة بالكود: جسم ناعم منحني (مقاطع عرضيّة مدوّرة على طول السيّارة، تضيق لفوق مثل السيّارات الحقيقيّة)، وخامة
// مرسومة عليه: زجاج لامع بأعمدة، أضواء أماميّة تنوّر وخلفيّة حمراء، شبك، أقواس عجلات، خطوط أبواب؛ ومرايا، وعجلات بجنوط. طلاء بورنيش.
// للاعب (الكراج) وللزحمة. أشكال عامّة أصليّة — ما هي نسخة من ماركة. (المالك ٢ ديسمبر: «السيارات مش صناديق… سيارات حقيقية».)
//
//   makeCar(THREE, kind, colour) → Group (المقدّمة على +Z، العجلات على y = 0)      CARS: قائمة الكراج

export const CARS = [
  { id: 'sedan', ar: 'سيدان', en: 'Sedan', col: 0xf4f4f2 },
  { id: 'sports', ar: 'رياضيّة', en: 'Sports', col: 0xd7262e },
  { id: 'suv', ar: 'دفع رباعي', en: 'SUV', col: 0x1f2a36 },
  { id: 'taxi', ar: 'تاكسي', en: 'Taxi', col: 0xf2c230 },
  { id: 'pickup', ar: 'وانيت', en: 'Pickup', col: 0x8a9399 },
  { id: 'van', ar: 'باص صغير', en: 'Minibus', col: 0xffffff },
  { id: 'super', ar: 'سوبر', en: 'Supercar', col: 0x2a6df4 },
];
// كل شكل: الطول L والعرض W، ونقاط [u, قيمة] على الطول (u: ٠ المقدّمة … ١ المؤخّرة): top ارتفاع السقف/الغطاء، bot أسفل الجسم،
// wid نصّ العرض نسبة، belt خطّ الشبابيك، glass [من، إلى] منطقة الكابينة، roof [من، إلى] السقف، pillars أعمدة جانبيّة، wheels مواضع ونصف قطر
const SHAPES = {
  sedan: { L: 4.7, W: 1.84, top: [[0, 0.62], [0.06, 0.8], [0.28, 0.93], [0.42, 1.4], [0.5, 1.45], [0.66, 1.44], [0.83, 1.05], [0.94, 1.0], [1, 0.9]], bot: 0.3, wid: [[0, 0.7], [0.05, 0.9], [0.15, 0.97], [0.85, 0.97], [0.96, 0.9], [1, 0.75]], belt: 0.99, glass: [0.3, 0.84], roof: [0.45, 0.68], pillars: [0.555], wheels: [0.2, 0.8], r: 0.34 },
  sports: { L: 4.45, W: 1.94, top: [[0, 0.5], [0.06, 0.66], [0.33, 0.82], [0.5, 1.2], [0.6, 1.24], [0.7, 1.2], [0.88, 0.88], [1, 0.82]], bot: 0.24, wid: [[0, 0.72], [0.06, 0.92], [0.2, 0.98], [0.8, 1], [0.95, 0.94], [1, 0.8]], belt: 0.86, glass: [0.36, 0.86], roof: [0.55, 0.7], pillars: [], wheels: [0.2, 0.8], r: 0.36 },
  super: { L: 4.55, W: 2.02, top: [[0, 0.42], [0.08, 0.6], [0.36, 0.8], [0.52, 1.1], [0.6, 1.12], [0.72, 1.06], [0.9, 0.86], [1, 0.84]], bot: 0.2, wid: [[0, 0.75], [0.08, 0.95], [0.25, 0.98], [0.75, 1], [0.94, 0.97], [1, 0.85]], belt: 0.84, glass: [0.38, 0.8], roof: [0.56, 0.68], pillars: [], wheels: [0.21, 0.8], r: 0.37 },
  suv: { L: 4.85, W: 1.98, top: [[0, 0.82], [0.05, 1.05], [0.24, 1.18], [0.36, 1.78], [0.44, 1.83], [0.93, 1.82], [0.98, 1.72], [1, 1.2]], bot: 0.42, wid: [[0, 0.8], [0.05, 0.94], [0.12, 0.98], [0.9, 0.98], [0.98, 0.94], [1, 0.88]], belt: 1.24, glass: [0.26, 0.985], roof: [0.4, 0.95], pillars: [0.52, 0.76], wheels: [0.2, 0.8], r: 0.42 },
  pickup: { L: 5.3, W: 1.96, top: [[0, 0.85], [0.05, 1.06], [0.22, 1.18], [0.33, 1.8], [0.4, 1.84], [0.55, 1.83], [0.57, 1.22], [1, 1.2]], bot: 0.46, wid: [[0, 0.8], [0.05, 0.94], [0.12, 0.98], [0.95, 0.98], [1, 0.95]], belt: 1.24, glass: [0.24, 0.565], roof: [0.37, 0.55], pillars: [0.47], wheels: [0.18, 0.8], r: 0.42 },
  van: { L: 5.6, W: 2.0, top: [[0, 0.95], [0.04, 1.2], [0.12, 1.4], [0.24, 2.22], [0.3, 2.28], [0.97, 2.28], [1, 2.15]], bot: 0.4, wid: [[0, 0.82], [0.04, 0.95], [0.1, 0.98], [0.95, 0.98], [1, 0.95]], belt: 1.45, glass: [0.14, 0.99], roof: [0.27, 0.98], pillars: [0.32, 0.5, 0.68, 0.86], wheels: [0.17, 0.82], r: 0.38 },
};
SHAPES.taxi = SHAPES.sedan;

/** قيمة منحنى ناعم من نقاط [u, v] (تداخل جيبيّ بين كل نقطتين). */
export function curve(pts, u) {
  if (u <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i], t = (u - a) / (b - a), s = (1 - Math.cos(t * Math.PI)) / 2; return va + (vb - va) * s; }
  return pts[pts.length - 1][1];
}
const sgnPow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
/** نقطة على الجسم: u على الطول، a زاوية حول المقطع (٠ يمين، π/2 فوق). يرجع [x, y, z] والطول على -z (المقدّمة z = -L/2). */
export function bodyPoint(s, u, a) {
  const top = curve(s.top, u), bot = s.bot + (u < 0.04 ? (0.04 - u) * 3 : u > 0.96 ? (u - 0.96) * 3 : 0), mid = (top + bot) / 2, hh = (top - bot) / 2;
  const y = mid + hh * sgnPow(Math.sin(a), 0.45);
  const tumble = 1 - 0.2 * Math.max(0, Math.min(1, (y - s.belt) / Math.max(0.2, top - s.belt)));          // الكابينة أضيق من الجسم
  const x = (s.W / 2) * curve(s.wid, u) * tumble * sgnPow(Math.cos(a), 0.35);
  return [x, y, -s.L / 2 + u * s.L];
}

const cache = new Map();
function build(THREE, kind) {
  if (cache.has(kind)) return cache.get(kind);
  const s = SHAPES[kind] || SHAPES.sedan, NU = 72, NV = 48;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const u = i / NU, a = -Math.PI / 2 + (j / NV) * Math.PI * 2; pos.push(...bodyPoint(s, u, a)); uv.push(u, j / NV); }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  // غطاءان للمقدّمة والمؤخّرة
  for (const [i, flip] of [[0, true], [NU, false]]) { const c = pos.length / 3, [, y] = bodyPoint(s, i / NU, 0); let my = 0; for (let j = 0; j <= NV; j++) my += pos[(i * (NV + 1) + j) * 3 + 1]; pos.push(0, my / (NV + 1), -s.L / 2 + (i / NU) * s.L); uv.push(i / NU, 0.25); void y;
    for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j; if (flip) idx.push(c, a, a + 1); else idx.push(c, a + 1, a); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  // الخامة: لكل نقطة (u, a) هل هي زجاج، ضوء، شبك، قوس عجلة… نرسمها مرّة لكل شكل (اللون من المادّة)
  const TW = 512, TH = 256, cv = document.createElement('canvas'); cv.width = TW; cv.height = TH;
  const em = document.createElement('canvas'); em.width = TW; em.height = TH; const rg = document.createElement('canvas'); rg.width = TW; rg.height = TH;
  const g = cv.getContext('2d'), ge = em.getContext('2d'), gr = rg.getContext('2d');
  const im = g.createImageData(TW, TH), ie = ge.createImageData(TW, TH), ir = gr.createImageData(TW, TH);
  for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
    const u = (tx + 0.5) / TW, a = -Math.PI / 2 + ((ty + 0.5) / TH) * Math.PI * 2, [x, y, z] = bodyPoint(s, u, a), side = Math.abs(Math.cos(a)), up = Math.sin(a), zf = z + s.L / 2;
    const top = curve(s.top, u), w = (s.W / 2) * curve(s.wid, u);
    let c = [255, 255, 255], e = [0, 0, 0], rough = 70, metal = 140;          // الطلاء: لونه من المادّة
    const glass = y > s.belt + 0.03 && u > s.glass[0] && u < s.glass[1] && !(up > 0.55 && u > s.roof[0] && u < s.roof[1]) && !s.pillars.some((p) => Math.abs(u - p) < 0.012 && side > 0.35) && y < top - 0.03;
    if (glass) { const k = 0.35 + 0.25 * Math.max(0, up); c = [24 + 40 * k, 32 + 46 * k, 42 + 52 * k]; rough = 10; metal = 230; }
    if (!glass && y > s.belt - 0.015 && y < s.belt + 0.03 && u > s.glass[0] && u < s.glass[1] && side > 0.3) { c = [30, 30, 32]; rough = 60; }          // إطار الشبابيك
    for (const wu of s.wheels) { const dz = zf - wu * s.L, dy = y - s.r; if (side > 0.25 && dz * dz + dy * dy < (s.r + 0.1) * (s.r + 0.1) && y < s.r + 0.5) { c = [18, 18, 20]; rough = 200; metal = 0; } }
    if (u < 0.035 && y > s.bot + 0.06 && y < curve(s.top, 0.02) - 0.04) {          // المقدّمة
      if (Math.abs(x) < w * 0.5 && y < s.bot + 0.3) { c = [22, 22, 24]; rough = 120; metal = 60; }                                 // الشبك
      if (Math.abs(x) > w * 0.42 && Math.abs(x) < w * 0.92 && y > s.bot + 0.24) { c = [240, 244, 248]; e = [255, 250, 230]; rough = 20; }          // الأضواء
    }
    if (u > 0.975 && Math.abs(x) > w * 0.45 && y > curve(s.top, 0.99) - 0.24 && y < curve(s.top, 0.99) - 0.06) { c = [150, 14, 14]; e = [255, 40, 30]; rough = 30; }          // الخلفيّة
    if (!glass && side > 0.6 && y < s.belt && y > s.bot + 0.15 && s.pillars.concat([s.glass[0] + 0.12]).some((p) => Math.abs(u - p) < 0.003)) c = [c[0] * 0.55, c[1] * 0.55, c[2] * 0.55];          // خطوط الأبواب
    if (y < s.bot + 0.12 && side > 0.2) { c = [40, 40, 42]; rough = 180; metal = 20; }          // الحافّة التحتيّة
    const o = (ty * TW + tx) * 4;
    im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255;
    ie.data[o] = e[0]; ie.data[o + 1] = e[1]; ie.data[o + 2] = e[2]; ie.data[o + 3] = 255;
    ir.data[o] = 0; ir.data[o + 1] = rough; ir.data[o + 2] = metal; ir.data[o + 3] = 255;          // roughness في الأخضر وmetalness في الأزرق (اتّفاق three)
  }
  g.putImageData(im, 0, 0); ge.putImageData(ie, 0, 0); gr.putImageData(ir, 0, 0);
  const tex = (c2, srgb) => { const t = new THREE.CanvasTexture(c2); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const out = { s, geo, map: tex(cv, true), emi: tex(em, true), rm: tex(rg, false),
    tyre: new THREE.CylinderGeometry(s.r, s.r, 0.25, 24).rotateZ(Math.PI / 2), rim: rimGeo(THREE, s.r),
    mirror: new THREE.BoxGeometry(0.2, 0.12, 0.22) };
  cache.set(kind, out); return out;
}
/** جنط: قرص بخمسة أذرع. */
function rimGeo(THREE, r) {
  const parts = [new THREE.CylinderGeometry(r * 0.66, r * 0.66, 0.05, 20).rotateZ(Math.PI / 2), new THREE.CylinderGeometry(r * 0.16, r * 0.16, 0.08, 10).rotateZ(Math.PI / 2)];
  for (let k = 0; k < 5; k++) { const b = new THREE.BoxGeometry(0.06, r * 1.2, 0.07); b.rotateX((k / 5) * Math.PI * 2); parts.push(b); }
  const pos = [], nor = [], idx = [];
  for (const p of parts) { const base = pos.length / 3, a = p.attributes.position, n = p.attributes.normal; for (let i = 0; i < a.count; i++) { pos.push(a.getX(i), a.getY(i), a.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); } for (let i = 0; i < p.index.count; i++) idx.push(base + p.index.getX(i)); p.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const mats = new Map();
const mat = (key, mk) => { let m = mats.get(key); if (!m) { m = mk(); mats.set(key, m); } return m; };
export function makeCar(THREE, kind = 'sedan', colour) {
  const G = build(THREE, kind), s = G.s, col = colour != null ? colour : (CARS.find((c) => c.id === kind) || CARS[0]).col;
  const paint = mat(kind + col, () => new THREE.MeshPhysicalMaterial({ color: col, map: G.map, emissive: 0xffffff, emissiveMap: G.emi, emissiveIntensity: 0.8, roughnessMap: G.rm, metalnessMap: G.rm, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.3 }));
  const tyre = mat('tyre', () => new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.92 })), rim = mat('rim', () => new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.95, roughness: 0.22 }));
  const body = new THREE.Mesh(G.geo, paint); body.castShadow = true;
  const holder = new THREE.Group(); holder.add(body);
  for (const wu of s.wheels) for (const side of [-1, 1]) {
    const z = -s.L / 2 + wu * s.L, x = side * ((s.W / 2) * curve(s.wid, wu) - 0.12);
    const t = new THREE.Mesh(G.tyre, tyre); t.position.set(x, s.r, z); t.castShadow = true; holder.add(t);
    const r = new THREE.Mesh(G.rim, rim); r.position.set(x + side * 0.1, s.r, z); holder.add(r);
  }
  const mu = s.glass[0] + 0.06, my = s.belt + 0.1, mx = (s.W / 2) * curve(s.wid, mu) * 0.86 + 0.1;
  for (const side of [-1, 1]) { const m = new THREE.Mesh(G.mirror, paint); m.position.set(side * mx, my, -s.L / 2 + mu * s.L); holder.add(m); }
  if (kind === 'taxi') { const sign = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.28), mat('sign', () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe9a0, emissiveIntensity: 0.6 }))); sign.position.set(0, curve(s.top, 0.55) + 0.1, -s.L / 2 + 0.55 * s.L); holder.add(sign); }
  holder.rotation.y = Math.PI;          // المقدّمة (z = -L/2) لـ+Z مثل سيّارات المختبر
  const outer = new THREE.Group(); outer.add(holder); outer.userData.holder = holder; outer.userData.kind = kind;
  return outer;
}
