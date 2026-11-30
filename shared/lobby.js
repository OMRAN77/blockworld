// The lobby's scene (the first page, before the map of the islands), drawn over the whole screen behind the buttons:
// the player's own figure (the same one the game dresses) big in the middle on a ring of light, facing the player and
// swaying a little (dragged, it turns by hand); beside it, as in the owner's picture of a lobby, a creature, a car and two
// islands floating in the sky, all of the world picked below (the owner, 30 November: everything follows the world):
// the crystal fox and crystal islands of كوكب, a camel and a palm and a dune for واحة, a horse and a tree for البراري,
// a wolf and dark rocks with a lantern for ظلام, «ملك الأنياب» and a smoking volcano for الديناصورات. The car is that
// world's (the sports car once earned).
// All of them are the game's own models (shared/avatar.js, dinos.js, cars.js). On a screen held upright only the figure
// stays. Drawn only while the lobby is up, and let go of entirely (its WebGL context too) before a world opens, so the
// world has the GPU to itself.
//
//   const hero = createHero(canvas);   hero.dress(outfitColours);   hero.world('dino');   hero.ride('jeep');   hero.start();   hero.stop();   hero.dispose()

import * as THREE from 'three';
import { makeAvatar } from './avatar.js';
import { fangKing } from './dinos.js';
import { fox, camel, horse, wolf } from './beasts.js';
import { makeCar } from './cars.js';

// where the figure stands on the screen: its feet this far down, its height this part of the screen
export const FRAME = { wide: { feet: 0.80, size: 0.64 }, tall: { feet: 0.75, size: 0.46 } };
const HERO_H = 2.05;

const std = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...(o || {}) });
const shine = (c, k) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.3 });

/** An island of cubes floating in the sky, dressed for its world: crystals (كوكب), a palm or a dune (واحة), a tree (البراري),
 *  dark rock and a lantern (ظلام), a smoking volcano (الديناصورات). */
function floatingIsle(kind) {
  const g = new THREE.Group(), add = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  const TOP = { crystal: 0x7a5ab8, palm: 0x5aa83a, dune: 0xe2c98e, tree: 0x5aa83a, rock: 0x3a3f4a, volcano: 0x4a3a30 };
  const earth = std(kind === 'rock' || kind === 'volcano' ? 0x2c2a30 : kind === 'dune' ? 0xc9a86a : 0x8a6038), rock = std(0x6f6a64);
  add(3, 0.5, 3, 0, 0, 0, std(TOP[kind] || 0x5aa83a)); add(2.6, 0.6, 2.6, 0, -0.55, 0, earth); add(1.8, 0.6, 1.8, 0, -1.15, 0, earth); add(1.0, 0.6, 1.0, 0, -1.75, 0, rock); add(0.4, 0.5, 0.4, 0, -2.3, 0, rock);
  const palm = (x, z) => {
    add(0.28, 1.8, 0.28, x, 1.15, z, std(0x8a6a44));
    const leaf = std(0x3f9a3a);
    for (const [dx, dz, ry, rz] of [[0.6, 0, 0, -0.3], [-0.6, 0, 0, 0.3], [0, 0.6, Math.PI / 2, -0.3], [0, -0.6, Math.PI / 2, 0.3]]) { const l = add(1.3, 0.16, 0.5, x + dx, 2.05, z + dz, leaf); l.rotation.y = ry; l.rotation.z = rz; }
  };
  if (kind === 'crystal') {
    for (const [x, z, h, c, tilt] of [[0, 0, 2.2, 0x9fe8ff, 0], [-0.6, 0.3, 1.5, 0xc08aff, 0.35], [0.6, -0.2, 1.7, 0x7fd0ff, -0.3], [0.3, 0.7, 1.1, 0xe0a8ff, -0.2], [-0.4, -0.6, 1.2, 0x9fe8ff, 0.25]]) {
      const c2 = add(0.45, h, 0.45, x, 0.25 + h / 2, z, shine(c, 0.75)); c2.rotation.z = tilt; c2.rotation.y = 0.6;
    }
  } else if (kind === 'palm') { palm(0.4, 0); add(1.2, 0.5, 0.9, -0.7, 0.5, 0.5, std(0xd8c08a)); }
  else if (kind === 'dune') { add(2.2, 0.5, 1.6, -0.2, 0.5, 0.2, std(0xe8d29a)); add(1.2, 0.4, 1.0, 0.1, 0.95, 0.1, std(0xeedcaa)); add(0.22, 1.0, 0.22, 0.9, 0.75, -0.8, std(0x4f8a3a)); add(0.5, 0.18, 0.18, 0.9, 0.95, -0.8, std(0x4f8a3a)); }
  else if (kind === 'tree') { add(0.4, 1.4, 0.4, 0, 0.95, 0, std(0x6a4a2a)); add(1.8, 1.2, 1.8, 0, 2.1, 0, std(0x3f8a3a)); add(1.1, 0.7, 1.1, 0, 3.0, 0, std(0x4f9a46)); }
  else if (kind === 'rock') { add(0.9, 1.6, 0.9, -0.5, 1.05, 0.2, std(0x4a4f5a)); add(0.6, 1.0, 0.6, 0.6, 0.75, -0.5, std(0x3a3f4a)); add(0.16, 1.2, 0.16, 0.7, 0.85, 0.7, std(0x2a2a30)); add(0.36, 0.36, 0.36, 0.7, 1.6, 0.7, shine(0xffc96a, 1.1)); }
  else if (kind === 'volcano') {
    add(2.4, 0.7, 2.4, 0, 0.6, 0, std(0x4a3a30)); add(1.7, 0.7, 1.7, 0, 1.3, 0, std(0x3f3028)); add(1.0, 0.6, 1.0, 0, 1.95, 0, std(0x35282a));
    add(0.6, 0.12, 0.6, 0, 2.3, 0, shine(0xff6a20, 1.4)); add(0.3, 0.9, 0.3, 0.15, 0.9, 1.21, shine(0xff7a2a, 1.1));
    for (const [y, k] of [[2.9, 0.5], [3.5, 0.7], [4.2, 0.9]]) { const m = add(k, k, k, (y - 2.9) * 0.3, y, 0, new THREE.MeshStandardMaterial({ color: 0x8a8a90, transparent: true, opacity: 0.55, roughness: 1 })); m.userData.smoke = true; }
  }
  return g;
}

// each world: its creature (and how tall it stands) and its two islands
const WORLD_LOOK = {
  kawkab: { make: fox, h: 0.95, isles: ['crystal', 'crystal'] },
  waha: { make: camel, h: 2.0, isles: ['palm', 'dune'] },
  barari: { make: () => horse(), h: 1.9, isles: ['tree', 'palm'] },
  dhalam: { make: wolf, h: 1.15, isles: ['rock', 'rock'] },
  dino: { make: fangKing, h: 2.2, isles: ['volcano', 'palm'] },
};
export const LOOK_WORLDS = Object.keys(WORLD_LOOK);

/** Scale a model so that it is h tall, its feet on y = 0. */
function standTo(obj, h) {
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
  const k = h / (size.y || 1); obj.scale.setScalar(k);
  const b2 = new THREE.Box3().setFromObject(obj); obj.position.y -= b2.min.y;
  return obj;
}

export function createHero(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  scene.add(new THREE.HemisphereLight(0xfff2dc, 0x3a4a5c, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(2.4, 4, 3.2); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 1.0); rim.position.set(-3, 2.2, -2.5); scene.add(rim);
  const shadow = (r) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.005; return m; };
  // the stand: a soft shadow and a ring of light under the feet
  scene.add(shadow(0.66));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.03, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffd36a }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; scene.add(ring);
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.95, 64), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.015; scene.add(glow);
  const av = makeAvatar();
  scene.add(av.group);
  // the company: the dinosaur behind on the right, a car in front of it, two islands in the sky
  const side = new THREE.Group(); scene.add(side);
  const dino = new THREE.Group(); dino.add(shadow(0.9)); side.add(dino);
  let rex = null, lookKey = '';
  const carSpot = new THREE.Group(); side.add(carSpot);
  let carKey = '';
  const isles = [new THREE.Group(), new THREE.Group()];
  isles[0].scale.setScalar(0.42); isles[1].scale.setScalar(0.3); for (const i of isles) side.add(i);

  let yaw = 0, t = 0, raf = 0, last = 0, running = false, drag = null, w = 0, h = 0;
  // put a thing at a point of the screen (fractions of its width and height) at depth z
  const atScreen = (obj, fx, fy, z, d, hv) => { const k = (d - z) / d, wv = hv * cam.aspect; obj.position.x = (fx - 0.5) * wv * k; obj.position.y = obj.userData.baseY = (0.5 - fy) * hv * k + cam.position.y; obj.position.z = z; };
  function fit() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height || (r.width === w && r.height === h)) return;
    w = r.width; h = r.height;
    renderer.setSize(w, h, false); cam.aspect = w / h;
    const tall = w < h * 1.05, f = tall ? FRAME.tall : FRAME.wide;
    // so much of the world is seen up and down at the figure's depth that it is f.size of the screen; narrow screens back off so it fits across
    let hv = HERO_H / f.size; if (tall) hv = Math.max(hv, (HERO_H * 0.62) / 0.6 / cam.aspect);
    const d = hv / 2 / Math.tan(cam.fov * Math.PI / 360);
    cam.position.set(0, (f.feet - 0.5) * hv, d); cam.lookAt(0, cam.position.y, 0); cam.updateProjectionMatrix();
    side.visible = !tall;
    if (!tall) {
      // as in the picture: the dinosaur further back just right of the figure, the car further right, the islands high up
      dino.position.set(0.17 * hv * cam.aspect * (d + 5) / d, 0, -5);
      carSpot.position.set(0.27 * hv * cam.aspect * (d + 2.5) / d, 0, -2.5);
      atScreen(isles[0], 0.67, 0.21, -7, d, hv); atScreen(isles[1], 0.38, 0.2, -9, d, hv);
    }
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt;
    fit();
    // it faces the player (the camera is in front, on +Z) and sways a little; dragged, it turns by hand
    if (!drag) yaw *= Math.max(0, 1 - dt * 0.8);
    av.place(0, 0, 0, Math.PI + yaw + Math.sin(t * 0.45) * 0.42); av.walk(t, 0); av.nod(Math.sin(t * 0.7) * 0.06);
    glow.material.opacity = 0.16 + 0.08 * Math.sin(t * 2.2);
    if (side.visible) {
      if (rex && rex.userData.anim) rex.userData.anim(t, false, false);
      for (const i of isles) for (const m of i.children[0] ? i.children[0].children : []) if (m.userData.smoke) { m.position.y += dt * 0.5; if (m.position.y > 4.6) m.position.y = 2.9; }
      isles[0].position.y = isles[0].userData.baseY + Math.sin(t * 0.8) * 0.18; isles[0].rotation.y = t * 0.12;
      isles[1].position.y = isles[1].userData.baseY + Math.sin(t * 0.6 + 1) * 0.14;
    }
    renderer.render(scene, cam);
    if (running) raf = requestAnimationFrame(frame);
  }
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, yaw }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (drag) yaw = drag.yaw + (e.clientX - drag.x) * 0.012; });
  const end = () => { drag = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  const free = (o) => o.traverse((q) => { if (q.geometry) q.geometry.dispose(); if (q.material) (Array.isArray(q.material) ? q.material : [q.material]).forEach((m) => m.dispose()); });
  return {
    dress(c) { av.dress(c || null, null); },
    /** The world picked: its creature beside the figure and its islands in the sky (kawkab, waha, barari, dhalam, dino). */
    world(key) {
      const L = WORLD_LOOK[key] || WORLD_LOOK.dino;
      if (key === lookKey) return;
      lookKey = key;
      if (rex) { dino.remove(rex); free(rex); }
      rex = standTo(L.make(), L.h); rex.rotation.y = -0.55; dino.add(rex);
      L.isles.forEach((k, i) => { for (const o of [...isles[i].children]) { isles[i].remove(o); free(o); } isles[i].add(floatingIsle(k)); });
    },
    /** The car beside the figure: 'sport', 'rover', 'buggy', 'jeep', 'dino' or 'ghost'. */
    ride(key) {
      if (!key || key === carKey) return;
      carKey = key;
      for (const o of [...carSpot.children]) { carSpot.remove(o); free(o); }
      const car = makeCar(key).g; standTo(car, 0.95); car.rotation.y = -0.85; carSpot.add(car, shadow(1.0));
    },
    start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    dispose() {
      running = false; cancelAnimationFrame(raf);
      free(scene);
      renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) { /* already lost */ }
    },
    get running() { return running; },
  };
}
