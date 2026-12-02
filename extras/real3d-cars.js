// سيّارات اللعبة المبنيّة بالكود (بلا ملفّات ولا مختبر): هيكل من مقطع جانبيّ مبثوق بحوافّ ناعمة، طلاء لامع بطبقة ورنيش، زجاج، عجلات
// بجنوط، وأضواء. للاعب (الكراج) وللزحمة. أشكال أصليّة عامّة — ما هي نسخة من ماركة.
//
//   makeCar(THREE, kind, colour) → Group (الطول على +Z، العجلات على y = 0)      CARS: قائمة الكراج

export const CARS = [
  { id: 'sedan', ar: 'سيدان', en: 'Sedan', col: 0xf4f4f2 },
  { id: 'sports', ar: 'رياضيّة', en: 'Sports', col: 0xd7262e },
  { id: 'suv', ar: 'دفع رباعي', en: 'SUV', col: 0x1f2a36 },
  { id: 'taxi', ar: 'تاكسي', en: 'Taxi', col: 0xf2c230 },
  { id: 'pickup', ar: 'وانيت', en: 'Pickup', col: 0x8a9399 },
  { id: 'van', ar: 'باص صغير', en: 'Minibus', col: 0xffffff },
  { id: 'super', ar: 'سوبر', en: 'Supercar', col: 0x2a6df4 },
];
// المقاطع الجانبيّة [z, y] من مقدّمة السيّارة تحت إلى مؤخّرتها، والطول والعرض وارتفاع الجنب (للزجاج)
const SHAPES = {
  sedan: { L: 4.7, W: 1.82, body: [[0, 0.32], [0, 0.72], [0.25, 0.86], [1.25, 0.98], [1.85, 1.42], [3.25, 1.45], [4.05, 1.02], [4.7, 0.95], [4.7, 0.32]], glass: [[1.95, 1.0], [2.0, 1.36], [3.15, 1.38], [3.9, 1.02]], wheels: [0.95, 3.75], r: 0.34 },
  sports: { L: 4.45, W: 1.92, body: [[0, 0.28], [0, 0.55], [0.3, 0.68], [1.5, 0.82], [2.2, 1.2], [3.1, 1.22], [3.95, 0.86], [4.45, 0.8], [4.45, 0.28]], glass: [[2.25, 0.86], [2.3, 1.15], [3.0, 1.16], [3.75, 0.88]], wheels: [0.95, 3.55], r: 0.36 },
  super: { L: 4.5, W: 2.0, body: [[0, 0.24], [0, 0.48], [0.4, 0.6], [1.7, 0.8], [2.35, 1.1], [3.0, 1.12], [4.1, 0.85], [4.5, 0.82], [4.5, 0.24]], glass: [[2.4, 0.84], [2.45, 1.06], [2.95, 1.07], [3.8, 0.86]], wheels: [1.0, 3.65], r: 0.37 },
  suv: { L: 4.85, W: 1.98, body: [[0, 0.42], [0, 0.98], [0.2, 1.12], [1.15, 1.2], [1.75, 1.8], [4.55, 1.82], [4.85, 1.7], [4.85, 0.42]], glass: [[1.85, 1.24], [1.9, 1.74], [4.5, 1.76], [4.72, 1.26]], wheels: [1.0, 3.9], r: 0.42 },
  taxi: null,
  pickup: { L: 5.3, W: 1.95, body: [[0, 0.44], [0, 1.0], [0.2, 1.12], [1.2, 1.2], [1.8, 1.82], [3.0, 1.84], [3.1, 1.2], [5.3, 1.2], [5.3, 0.44]], glass: [[1.9, 1.24], [1.95, 1.76], [2.95, 1.78], [3.0, 1.26]], wheels: [1.05, 4.3], r: 0.42 },
  van: { L: 5.6, W: 2.0, body: [[0, 0.4], [0, 1.1], [0.25, 1.25], [0.9, 1.4], [1.3, 2.25], [5.45, 2.3], [5.6, 2.15], [5.6, 0.4]], glass: [[1.4, 1.45], [1.45, 2.15], [5.35, 2.18], [5.45, 1.5]], wheels: [1.05, 4.6], r: 0.38 },
};
SHAPES.taxi = SHAPES.sedan;

/** قصّ مضلّع المقطع بخطّ أفقيّ: keepBelow = النصّ التحتي (y ≤ cut) وإلّا الفوقي. */
export function clipY(pts, cut, keepBelow) {
  const out = [], ins = (p) => (keepBelow ? p[1] <= cut : p[1] >= cut);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ia = ins(a), ib = ins(b);
    if (ia) out.push(a);
    if (ia !== ib) out.push([a[0] + ((b[0] - a[0]) * (cut - a[1])) / (b[1] - a[1]), cut]);
  }
  return out;
}
const cache = new Map();
function geos(THREE, kind) {
  if (cache.has(kind)) return cache.get(kind);
  const s = SHAPES[kind] || SHAPES.sedan;
  const shape = (pts) => { const sh = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y))); sh.closePath(); return sh; };
  const ext = (pts, depth, bevel) => { const g = new THREE.ExtrudeGeometry(shape(pts), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 }); g.rotateY(-Math.PI / 2); g.translate(depth / 2, 0, -s.L / 2); g.computeVertexNormals(); return g; };
  // الهيكل لين خطّ الشبابيك، وفوقه الكابينة زجاج أضيق شوي، وفوقها السقف بلون السيّارة
  const belt = Math.min(...s.glass.map((q) => q[1])) + 0.02, top = Math.max(...s.body.map((q) => q[1])), roofCut = top - 0.07;
  const out = {
    body: ext(clipY(s.body, belt, true), s.W - 0.16, 0.08),
    glass: ext(clipY(clipY(s.body, belt - 0.02, false), roofCut + 0.01, true), s.W - 0.34, 0.03),
    roof: ext(clipY(s.body, roofCut, false), s.W - 0.36, 0.04),
    wheel: new THREE.CylinderGeometry(s.r, s.r, 0.26, 20).rotateZ(Math.PI / 2),
    rim: new THREE.CylinderGeometry(s.r * 0.62, s.r * 0.62, 0.27, 10).rotateZ(Math.PI / 2),
    light: new THREE.BoxGeometry(0.42, 0.1, 0.06), s,
  };
  cache.set(kind, out); return out;
}
const mats = new Map();
const mat = (THREE, key, mk) => { let m = mats.get(key); if (!m) { m = mk(); mats.set(key, m); } return m; };
export function makeCar(THREE, kind = 'sedan', colour) {
  const g = geos(THREE, kind), s = g.s, col = colour != null ? colour : (CARS.find((c) => c.id === kind) || CARS[0]).col;
  const root = new THREE.Group();
  const paint = mat(THREE, 'p' + col, () => new THREE.MeshPhysicalMaterial({ color: col, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 }));
  const glass = mat(THREE, 'glass', () => new THREE.MeshPhysicalMaterial({ color: 0x16202a, metalness: 0.9, roughness: 0.05, envMapIntensity: 1.6 }));
  const tyre = mat(THREE, 'tyre', () => new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 }));
  const rim = mat(THREE, 'rim', () => new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.9, roughness: 0.25 }));
  const head = mat(THREE, 'head', () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 0.9 }));
  const tail = mat(THREE, 'tail', () => new THREE.MeshStandardMaterial({ color: 0x8a0d0d, emissive: 0xff2020, emissiveIntensity: 0.6 }));
  const body = new THREE.Mesh(g.body, paint); body.castShadow = true; root.add(body);
  const gl = new THREE.Mesh(g.glass, glass); root.add(gl);
  const roof = new THREE.Mesh(g.roof, paint); roof.castShadow = true; root.add(roof);
  for (const z of s.wheels) for (const side of [-1, 1]) {
    const w = new THREE.Mesh(g.wheel, tyre), r = new THREE.Mesh(g.rim, rim), x = side * (s.W / 2 - 0.1), zz = z - s.L / 2;
    w.position.set(x, s.r, zz); r.position.set(x + side * 0.01, s.r, zz); w.castShadow = true; root.add(w, r);
  }
  // الأمام على +Z: المقطع يبدأ من z = 0 (المقدّمة) فننقلب
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(g.light, head); hl.position.set(side * (s.W / 2 - 0.35), s.body[1][1] - 0.08, -s.L / 2 - 0.02); root.add(hl);
    const tl = new THREE.Mesh(g.light, tail); tl.position.set(side * (s.W / 2 - 0.35), s.body[s.body.length - 2][1] - 0.12, s.L / 2 + 0.02); root.add(tl);
  }
  root.rotation.y = 0;
  const holder = new THREE.Group(); holder.add(root); root.rotation.y = Math.PI;          // المقدّمة باتّجاه +Z مثل سيّارات المختبر
  if (kind === 'taxi') { const sign = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.3), mat(THREE, 'sign', () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe9a0, emissiveIntensity: 0.6 }))); sign.position.set(0, 1.58, 0.1); holder.add(sign); }
  const outer = new THREE.Group(); outer.add(holder); outer.userData.holder = holder; outer.userData.kind = kind;
  return outer;
}
