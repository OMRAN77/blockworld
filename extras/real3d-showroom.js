// الكراج كمعرض: أقسام فوق (هايبر، سوبر ورياضي، مسل وكلاسيك، المدينة، الكبيرة، الخدمات)، وكل سيّارة تدور على منصّة مضيئة بلونها،
// تنقر عليها وتنزلها في المدينة. سيّارات المختبر (مجسّمات حقيقيّة) قسم لحالها بصورها. (المالك ٢ ديسمبر أرسل صور معرض سيّارات:
// منصّات مضيئة وأقسام — الفكرة عامّة والسيّارات أشكالنا الأصليّة.)
//
//   const room = createShowroom({ THREE, makeCar, CARS, T, onPick(car), onPickLab(c) });   room.open(labCars)   room.close()

export const SECTIONS = [
  { id: 'hyper', ar: 'هايبر وسوبر', en: 'Hyper & super', cars: ['hyper', 'super'], glow: 0xb36bff },
  { id: 'sport', ar: 'رياضيّة', en: 'Sports', cars: ['sports', 'coupe'], glow: 0x3ddcff },
  { id: 'muscle', ar: 'مسل وكلاسيك', en: 'Muscle & classic', cars: ['muscle', 'classic'], glow: 0xff9a3d },
  { id: 'city', ar: 'المدينة', en: 'City', cars: ['sedan', 'luxury', 'compact', 'taxi'], glow: 0x6dff8a },
  { id: 'big', ar: 'دفع رباعي ووانيت', en: 'SUVs & trucks', cars: ['suv', 'offroad', 'pickup', 'van'], glow: 0xffd23f },
  { id: 'service', ar: 'خدمات', en: 'Service', cars: ['ambulance', 'firetruck'], glow: 0xff4d5e },
];

export const TINTS = [0xd7262e, 0x2a6df4, 0xe8a317, 0x2fb34a, 0x8b3dff, 0x1c1c1e];          // ألوان الطلاء للمجسّمات الحقيقيّة

export function createShowroom({ THREE, makeCar, CARS, T, onPick, onPickLab }) {
  const css = document.createElement('style');
  css.textContent = `#srRoom{position:fixed;inset:0;z-index:20;display:none;flex-direction:column;background:radial-gradient(ellipse at 50% 30%,#2a2440,#0b0c14 70%);color:#fff;font-family:inherit}
#srRoom.open{display:flex}#srTabs{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;padding:14px 12px 6px}#srTabs button{border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#fff;border-radius:999px;padding:8px 16px;font:800 14px inherit;font-family:inherit;cursor:pointer}
#srTabs button.on{background:#f2a33a;color:#1a1206;border-color:#f2a33a}#srTitle{text-align:center;font:900 22px inherit;font-family:inherit;margin-top:6px;letter-spacing:1px}
#srCanvas{flex:1;width:100%;min-height:0;cursor:pointer}#srLab{display:none;flex-wrap:wrap;gap:12px;justify-content:center;padding:20px}#srLab img{width:220px;height:150px;object-fit:cover;border-radius:14px;border:2px solid rgba(255,255,255,.2);cursor:pointer}
#srLab img:hover{border-color:#f2a33a}.srCar{display:flex;flex-direction:column;gap:6px;align-items:center}.srTints{display:flex;gap:6px}.srTints button{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.6);cursor:pointer;padding:0}#srClose{position:absolute;top:12px;inset-inline-end:14px;border:0;background:rgba(255,255,255,.12);color:#fff;border-radius:999px;width:40px;height:40px;font-size:18px;cursor:pointer}
#srHint{text-align:center;opacity:.7;font-size:13px;padding:0 0 12px}`;
  document.head.appendChild(css);
  const root = document.createElement('div'); root.id = 'srRoom';
  root.innerHTML = '<button id="srClose" type="button">✕</button><div id="srTitle"></div><div id="srTabs"></div><canvas id="srCanvas"></canvas><div id="srLab"></div><div id="srHint"></div>';
  document.body.appendChild(root);
  const $ = (id) => root.querySelector('#' + id), canvas = $('srCanvas');
  $('srTitle').textContent = '🚗 ' + T('الكراج', 'Garage'); $('srHint').textContent = T('انقر السيّارة اللي تبيها — بعدها انقر أيّ شارع', 'Click a car, then click any street');
  let renderer = null, scene, cam, raf = 0, items = [], section = SECTIONS[0].id, lab = [], t = 0, last = 0, hover = null;
  function setup() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: 0x6a5f8a, side: THREE.BackSide })));
    for (const [x, c] of [[-20, 0xff5fd2], [20, 0x5fd8ff], [0, 0xffffff]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 8), new THREE.MeshBasicMaterial({ color: c })); b.position.set(x, 25, 15); es.add(b); }
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(es, 0).texture;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x302040, 0.8)); const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(4, 10, 8); scene.add(d);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x1c1a26, roughness: 0.25, metalness: 0.6 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    cam = new THREE.PerspectiveCamera(34, 1, 0.1, 300);
    canvas.addEventListener('pointermove', (e) => { hover = pick(e); });
    canvas.addEventListener('click', (e) => { const it = pick(e); if (it) { close(); onPick(it.car); } });
  }
  const ray = new THREE.Raycaster();
  function pick(e) {
    const r = canvas.getBoundingClientRect(), v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(v, cam); const hit = ray.intersectObjects(items.map((i) => i.g), true)[0];
    return hit ? items.find((i) => { let o = hit.object; while (o) { if (o === i.g) return true; o = o.parent; } return false; }) : null;
  }
  function show(id) {
    section = id;
    $('srTabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.s === id));
    const isLab = id === 'lab'; canvas.style.display = isLab ? 'none' : 'block'; $('srLab').style.display = isLab ? 'flex' : 'none';
    if (isLab) return;
    for (const it of items) scene.remove(it.g); items = [];
    const sec = SECTIONS.find((s) => s.id === id), list = sec.cars.map((k) => CARS.find((c) => c.id === k)).filter(Boolean), n = list.length;
    list.forEach((car, i) => {
      const g = new THREE.Group(), x = (i - (n - 1) / 2) * 7.2;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.5, 0.3, 48), new THREE.MeshStandardMaterial({ color: 0x15141c, roughness: 0.3, metalness: 0.7 })); pad.position.y = 0.15; g.add(pad);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.07, 8, 64), new THREE.MeshBasicMaterial({ color: sec.glow })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.3; g.add(ring);
      const m = makeCar(THREE, car.id); const box = new THREE.Box3().setFromObject(m), len = box.getSize(new THREE.Vector3()).length(); if (len > 7.5) m.scale.setScalar(7.5 / len); m.position.y = 0.3; g.add(m);
      const label = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const q = c.getContext('2d'); q.fillStyle = 'rgba(0,0,0,.6)'; q.fillRect(0, 10, 512, 76); q.fillStyle = '#fff'; q.font = 'bold 40px system-ui,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(T(car.ar, car.en), 256, 50); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.set(5, 0.95, 1); s.position.set(0, 0.2, 4.2); return s; })();
      g.add(label); g.position.x = x; scene.add(g); items.push({ g, car: car, spin: m, ring });
    });
    const w = Math.max(n * 7.2, 12); cam.position.set(0, w * 0.42, w * 0.95); cam.lookAt(0, 0.8, 0);
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt;
    const r = canvas.getBoundingClientRect(); if (r.width && r.height) { renderer.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); }
    for (const it of items) { it.spin.rotation.y = t * 0.5 + it.g.position.x * 0.1; const on = it === hover; it.g.scale.setScalar(on ? 1.06 : 1); it.ring.material.color.offsetHSL(0, 0, 0); }
    renderer.render(scene, cam); raf = requestAnimationFrame(frame);
  }
  function open(labCars) {
    if (!renderer) setup();
    lab = labCars || [];
    const tabs = SECTIONS.map((s) => '<button type="button" data-s="' + s.id + '">' + T(s.ar, s.en) + '</button>').join('') + (lab.length ? '<button type="button" data-s="lab">⭐ ' + T('مجسّمات حقيقيّة', 'Real models') + '</button>' : '');
    $('srTabs').innerHTML = tabs; $('srTabs').querySelectorAll('button').forEach((b) => (b.onclick = () => show(b.dataset.s)));
    // المجسّمات الحقيقيّة (سيّارات المختبر الموجودة): كل وحدة بلونها الأصلي وبستّة ألوان ثانية — تنويع بلا أيّ كلفة
    $('srLab').innerHTML = '';
    for (const c of lab) {
      const box = document.createElement('div'); box.className = 'srCar';
      const im = document.createElement('img'); im.src = c.image; im.title = c.desc || ''; im.onclick = () => { close(); onPickLab(c, null); }; box.appendChild(im);
      const row = document.createElement('div'); row.className = 'srTints';
      for (const t of TINTS) { const b = document.createElement('button'); b.type = 'button'; b.style.background = '#' + t.toString(16).padStart(6, '0'); b.onclick = () => { close(); onPickLab(c, t); }; row.appendChild(b); }
      box.appendChild(row); $('srLab').appendChild(box);
    }
    root.classList.add('open'); show(lab.length ? 'lab' : section); last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function close() { root.classList.remove('open'); cancelAnimationFrame(raf); }
  $('srClose').onclick = close;
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('open')) close(); });
  return { open, close, get isOpen() { return root.classList.contains('open'); } };
}
