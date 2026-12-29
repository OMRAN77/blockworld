// «عبور البحر»: the crossing between two islands. The worlds are separate pages, so the sea between them is this scene:
// the player stands on the deck of the ship of the islands, the island they leave falls behind, the sea goes by, and the
// island they sail to rises ahead. It lasts SECONDS (the owner: «نركب القارب ويكون مدته 10 الى 15 ثانيه»), then the
// other world opens. The game is stopped while it shows (shared/switcher.js stops it), so this small scene has the
// graphics card to itself.
//
//   crossSea({ from, to, look, gear, fontFamily, onArrive })      from, to: keys of ISLANDS;  onArrive(): open the other world

import * as THREE from 'three';
import { makeAvatar } from './avatar.js';
import { buildShip, ISLANDS } from './voyage.js';

export const SECONDS = 12;

const CSS = `
#bwCrossing { position: fixed; inset: 0; z-index: 90; direction: rtl; overflow: hidden; color: #f3f6fb; background: linear-gradient(#8fc8f0 0 55%, #1f78bd 55% 100%); -webkit-user-select: none; user-select: none; touch-action: none; }
#bwCrossing canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
#bwCrossing .cap { position: absolute; left: 50%; top: max(14px, env(safe-area-inset-top)); transform: translateX(-50%); box-sizing: border-box; width: min(440px, 88vw); padding: 10px 16px 10px; border-radius: 14px; text-align: center;
  background: rgba(8, 14, 22, .74); border: 1px solid rgba(255, 255, 255, .22); box-shadow: 0 8px 26px rgba(0, 0, 0, .35); }
#bwCrossing .cap b { display: block; font-size: 20px; font-weight: 800; line-height: 1.3; }
#bwCrossing .bar { position: relative; height: 8px; margin: 12px 4px 6px; border-radius: 4px; background: rgba(255, 255, 255, .24); }
#bwCrossing .bar i { position: absolute; top: 0; bottom: 0; right: 0; width: 0; border-radius: 4px; background: #9ee6a8; }
#bwCrossing .bar span { position: absolute; top: -13px; right: 0; margin-right: -11px; font-size: 20px; line-height: 1; }
#bwCrossing .ends { display: flex; justify-content: space-between; font-size: 13px; font-weight: 700; opacity: .92; }
#bwCrossing small { display: block; margin-top: 3px; font-size: 12.5px; opacity: .8; }
#bwCrossing .fade { position: absolute; inset: 0; background: #eaf6ff; pointer-events: none; }
#bwCrossing .flat { position: absolute; left: 50%; top: 52%; display: none; font-size: 64px; transform: translate(-50%, -50%); animation: bwCross 1.6s ease-in-out infinite alternate; }
#bwCrossing.no3d .flat { display: block; }
@keyframes bwCross { from { transform: translate(-50%, -50%) rotate(-5deg); } to { transform: translate(-50%, -58%) rotate(5deg); } }
@media (max-height: 520px) { #bwCrossing .cap { padding: 6px 12px 6px; width: min(360px, 70vw); } #bwCrossing .cap b { font-size: 16px; } #bwCrossing .bar { margin-top: 10px; } #bwCrossing small { display: none; } }
`;

// what each island looks like from the sea: its shore, its land, its high ground
const LOOKS = {
  kawkab: { shore: 0x8a78a8, land: 0x5b4a7a, high: 0x3f335c },
  waha: { shore: 0xe6cf93, land: 0xd9b872, high: 0xc9a35e },
  barari: { shore: 0xdcca92, land: 0x5fa04a, high: 0x7f8a8f },
  dhalam: { shore: 0x565c66, land: 0x383e48, high: 0x282d35 },
  dino: { shore: 0xcfba80, land: 0x3f8a3a, high: 0x4a3a32 },
};

/** An island as the ship sees it: three steps of land, and on top what the world is known for. */
export function buildIsle(key) {
  const g = new THREE.Group(), L = LOOKS[key] || LOOKS.barari;
  const lam = (c, glow) => new THREE.MeshLambertMaterial({ color: c, emissive: glow ? c : 0, emissiveIntensity: glow ? 0.9 : 0 });
  const box = (w, h, d, x, y, z, m, p = g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); p.add(b); return b; };
  const shore = lam(L.shore), land = lam(L.land), high = lam(L.high);
  box(40, 2.4, 28, 0, 0.3, 0, shore); box(31, 2.4, 21, -1, 2.4, 0.5, land); box(18, 2.8, 13, 2, 4.8, -0.5, land); box(11, 2.6, 8, 3, 7.3, -1, high);
  box(9, 1.6, 7, -17, 0.2, 6, shore); box(7, 1.4, 6, 18, 0.2, -5, shore);                 // sand bars at the two ends
  if (key === 'kawkab') {
    const cry = lam(0x5ff0ff, true), pink = lam(0xff7ad9, true), rock = lam(0x4a3d68);
    for (const [x, z, h, m, r] of [[-8, 3, 7, cry, 0.2], [-5, -4, 5, pink, -0.25], [9, 4, 6, cry, -0.15], [4, -1, 9, cry, 0.1], [12, -3, 4, pink, 0.3], [-12, -2, 4.5, cry, -0.3]]) { const c = box(1.1, h, 1.1, x, 3.6 + h / 2, z, m); c.rotation.z = r; }
    const fl = box(7, 3, 5, -3, 17, -2, rock); box(4, 1.6, 3, -3, 14.8, -2, rock); box(0.8, 3, 0.8, -4, 20, -2, cry); g.userData.float = fl;
  } else if (key === 'waha') {
    const mud = lam(0xb5834f), dark = lam(0x8f6238), trunk = lam(0x7a5632), leaf = lam(0x4f9a3c), water = lam(0x3fa8c8);
    box(8, 4.5, 6, 3, 10.8, -1, mud); for (const [x, z] of [[-1.2, -4.2], [7.2, -4.2], [-1.2, 2.2], [7.2, 2.2]]) box(2, 6.5, 2, x, 11.8, z, mud); box(2, 2.6, 0.4, 3, 9.8, 2.1, dark);
    box(6, 0.3, 4, -9, 3.7, 3, water);
    for (const [x, z, h] of [[-11, 6, 5.5], [-6, 6.5, 6.5], [-12, 0, 5], [10, 6, 6], [13, 1, 5]]) { box(0.6, h, 0.6, x, 3.6 + h / 2, z, trunk); for (const [dx, dz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) box(dx ? 3.2 : 0.9, 0.3, dz ? 3.2 : 0.9, x + dx, 3.6 + h, z + dz, leaf); }
  } else if (key === 'dhalam') {
    const stone = lam(0x636975), dark = lam(0x2b3038), lamp = lam(0xbfe6ff, true), wood = lam(0x3a2f2a);
    box(4, 12, 4, 3, 14.6, -1, stone); box(1.6, 3, 1.6, 1.8, 21.5, -2.2, stone); box(1.6, 1.6, 1.6, 4.2, 20.8, 0.2, stone); box(1, 1.6, 0.3, 3, 14, 1.05, dark);
    box(0.5, 0.5, 0.5, 3, 17.5, 1.1, lamp); box(6, 3, 1.2, -7, 5.1, 2, stone); box(1.2, 5, 1.2, -11, 6.1, 2, stone); box(1.2, 3.4, 1.2, -4, 5.3, 2, stone);
    for (const [x, z] of [[-9, -3], [10, 4], [13, -2]]) { box(0.5, 4.5, 0.5, x, 5.9, z, wood); box(2.4, 0.3, 0.3, x + 0.7, 7.6, z, wood); box(0.3, 0.3, 1.8, x, 6.9, z + 0.6, wood); box(0.4, 0.4, 0.4, x, 8.4, z, lamp); }
  } else if (key === 'dino') {
    const ash = lam(0x4a3a32), lava = lam(0xff6a1e, true), trunk = lam(0x5e4a2a), leaf = lam(0x2f7a34), fern = lam(0x58b04a);
    box(9, 4, 8, 3, 10.6, -1, ash); box(6, 4, 5.5, 3, 14.4, -1, ash); box(3.4, 2.6, 3.2, 3, 17.5, -1, ash); box(2.2, 0.6, 2, 3, 19, -1, lava); box(0.8, 5, 0.6, 5.2, 13.5, 1.9, lava);
    for (const [x, z, h] of [[-10, 4, 8], [-13, -1, 6.5], [-6, 5, 7], [11, 5, 7.5], [14, 0, 6]]) { box(0.9, h, 0.9, x, 3.6 + h / 2, z, trunk); box(4.2, 1.2, 4.2, x, 3.6 + h, z, leaf); box(2.6, 1, 2.6, x, 4.6 + h, z, fern); }
  } else {
    const snow = lam(0xf2f6fa), rock = lam(0x6f7a80), trunk = lam(0x6b4a2c), pine = lam(0x2f6b3a), oak = lam(0x4f9a3c);
    box(7, 4, 6, 3, 10.6, -1, rock); box(4.4, 3, 4, 3, 14, -1, rock); box(4.6, 1, 4.2, 3, 16, -1, snow); box(2.4, 1.4, 2.2, 3, 17.1, -1, snow);
    for (const [x, z, h, m] of [[-10, 4, 4, oak], [-13, -1, 5, pine], [-6, 5, 4.5, pine], [11, 5, 4, oak], [14, 0, 5, pine], [-8, -4, 4, oak]]) { box(0.6, h, 0.6, x, 3.6 + h / 2, z, trunk); box(3, 2.2, 3, x, 4.4 + h, z, m); box(1.8, 1.4, 1.8, x, 6 + h, z, m); }
  }
  return g;
}

/** Where the journey is after t seconds, from 0 to 1: a slow start from the pier and a slow end at the far shore. */
export const along = (t) => { const p = Math.min(1, Math.max(0, t / SECONDS)); return p * p * (3 - 2 * p); };

export function crossSea({ from, to, look, gear, fontFamily, onArrive }) {
  const A = ISLANDS.find((q) => q.key === from) || ISLANDS[2], B = ISLANDS.find((q) => q.key === to) || ISLANDS[2];
  const old = document.getElementById('bwCrossing'); if (old) old.remove();
  if (!document.getElementById('bwCrossingCss')) { const css = document.createElement('style'); css.id = 'bwCrossingCss'; css.textContent = CSS; document.head.appendChild(css); }
  const el = document.createElement('div');
  el.id = 'bwCrossing'; el.setAttribute('role', 'status');
  if (fontFamily) el.style.fontFamily = fontFamily;
  el.innerHTML = '<canvas></canvas><div class="flat">⛵</div><div class="cap"><b></b><div class="bar"><i></i><span>⛵</span></div><div class="ends"><span></span><span></span></div><small></small></div><div class="fade"></div>';
  document.body.appendChild(el);
  const cap = el.querySelector('.cap b'), fill = el.querySelector('.bar i'), mark = el.querySelector('.bar span'), left = el.querySelector('small'), fade = el.querySelector('.fade'), ends = el.querySelectorAll('.ends span');
  cap.textContent = 'نبحر إلى ' + B.name + '…'; ends[0].textContent = A.name; ends[1].textContent = B.name;
  try { if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); } catch (e) { /* nothing captured */ }
  // the keys belong to the crossing until the far shore: Esc must not open the pause panel under it
  const keys = (e) => { e.stopImmediatePropagation(); if (e.code === 'Escape' || e.code === 'Tab' || e.code === 'Space') e.preventDefault(); };
  window.addEventListener('keydown', keys, true);
  const snd = window.__GAME_SOUND; try { if (snd && snd.splash) snd.splash(); } catch (e) { /* no sound */ }

  // ---------------------------------------------------------------- the scene
  let draw = null, renderer = null;
  try {
    const canvas = el.querySelector('canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });      // as the worlds: no edge smoothing (Intel HD 4600 at 1920x1000: 40 pictures a second without it, 31 with)
    const SKY = 0x8fc8f0;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(SKY); scene.fog = new THREE.Fog(SKY, 70, 290);
    const cam = new THREE.PerspectiveCamera(58, 1, 0.3, 700);
    scene.add(new THREE.HemisphereLight(0xe6f4ff, 0x2b5d8a, 1.9));
    const sun = new THREE.DirectionalLight(0xfff2d6, 2.8); sun.position.set(40, 26, -30); scene.add(sun);      // low: the facets of the sea catch it one by one
    const size = () => {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(2.0e6 / (w * h))));      // a wide screen on a weak card: about two million points at most
      renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    };
    size(); window.addEventListener('resize', size);

    // the sea: a wide sheet of facets that rise and fall, and slide back as the ship goes
    const seaGeo = new THREE.PlaneGeometry(640, 640, 44, 44); seaGeo.rotateX(-Math.PI / 2);
    const sea = new THREE.Mesh(seaGeo, new THREE.MeshLambertMaterial({ color: 0x2a86cc, flatShading: true })); scene.add(sea);
    const sp = seaGeo.attributes.position;
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
    const foam = [];
    for (let i = 0; i < 46; i++) {      // flecks of foam on the water: what shows the speed
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.25 + (i % 4) * 0.22, 0.05, 0.8 + (i % 5) * 0.4), foamMat);
      f.userData = { x: ((i * 37) % 90) - 45, z: (i * 53) % 150 }; if (Math.abs(f.userData.x) < 3) f.userData.x += 7;
      scene.add(f); foam.push(f);
    }
    const wake = [];
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 1.5), foamMat); w.userData = { s, i }; scene.add(w); wake.push(w); }
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.92 });
    const clouds = [];
    for (const [x, y, z, w] of [[-90, 52, 150, 44], [70, 60, 190, 56], [130, 46, 40, 36], [-140, 58, -30, 50], [20, 66, -170, 60], [-60, 48, -120, 34]]) {
      const c = new THREE.Group(); c.position.set(x, y, z);
      for (const [dx, dy, s] of [[0, 0, 1], [w * 0.3, 2, 0.6], [-w * 0.28, 1.5, 0.7]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w * s, 7 * s, 18 * s), cloudMat); b.position.set(dx, dy, 0); c.add(b); }
      scene.add(c); clouds.push(c);
    }
    const disc = new THREE.Mesh(new THREE.BoxGeometry(22, 22, 1), new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false })); disc.position.set(150, 120, 320); disc.lookAt(0, 0, 0); scene.add(disc);

    // the ship (the same one that waits at the pier, without the pier), and the player on its deck
    const built = buildShip(), ship = built.userData.ship;
    const boat = new THREE.Group(); ship.position.x = -0.6; boat.add(ship); scene.add(boat);
    const me = makeAvatar();
    me.dress(look || null, gear || null); me.group.position.set(0.6, 1.27, 1.35); ship.add(me.group);
    const isleA = buildIsle(A.key), isleB = buildIsle(B.key); isleB.rotation.y = Math.PI;
    scene.add(isleA); scene.add(isleB);
    const FAR = 230;      // how much sea lies between the two shores
    draw = (t) => {
      const s = along(t) * FAR, p = Math.min(1, t / SECONDS);
      for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), z = sp.getZ(i); sp.setY(i, Math.sin(x * 0.11 + t * 1.3) * 0.42 + Math.sin((z + s) * 0.13 + t * 0.9) * 0.5 - 0.5); }
      sp.needsUpdate = true;
      for (const f of foam) { const z = ((f.userData.z - s) % 150 + 150) % 150 - 60; f.position.set(f.userData.x, 0.12, z); }
      const run = Math.min(1, 7.2 * p * (1 - p));      // how fast the ship goes just now, 0 to 1: the wake grows with it
      for (const w of wake) { const k = w.userData.i; w.position.set(w.userData.s * (1.2 + k * 0.75), 0.14, -3.2 - k * 2.3 + Math.sin(t * 5 + k) * 0.25); w.scale.set(run * (1 + k * 0.12), 1, run); w.visible = run > 0.05; }
      for (const c of clouds) c.position.x += 0.012;
      isleA.position.set(-16, 0, -30 - s); isleB.position.set(5, 0, 40 + (FAR - s));
      if (isleA.userData.float) isleA.userData.float.position.y = 17 + Math.sin(t * 1.1) * 0.6;
      if (isleB.userData.float) isleB.userData.float.position.y = 17 + Math.sin(t * 1.1) * 0.6;
      boat.position.y = Math.sin(t * 1.6) * 0.14 - 0.05; boat.rotation.x = Math.sin(t * 1.2) * 0.03; boat.rotation.z = Math.sin(t * 0.9) * 0.035;
      built.userData.sail.scale.z = 1 + Math.sin(t * 2.1) * 0.04; built.userData.flag.rotation.y = Math.sin(t * 3.2) * 0.35;
      me.nod(Math.sin(t * 0.7) * 0.08);
      // the camera: first from ahead, looking back at the island that is left, then round to behind the ship, looking at the one ahead
      const q = Math.min(1, Math.max(0, (p - 0.14) / 0.4)), e = q * q * (3 - 2 * q), a = 2.55 - e * 2.2, R = 13.5 - e * 1.5;      // the first second and a half stay on the shore that is left
      cam.position.set(Math.sin(a) * R, 5.2 + e * 0.8 + Math.sin(t * 0.8) * 0.15, -Math.cos(a) * R);
      cam.lookAt(0.4, 2.4, 1.5 + e * 4);
      renderer.render(scene, cam);
    };
    draw(0);
  } catch (e) { el.classList.add('no3d'); draw = null; }      // no 3D here: the sea is the page's own colours, and the crossing takes as long

  // ---------------------------------------------------------------- the time
  const t0 = performance.now();
  let raf = 0, over = false, shownLeft = -1;
  const elapsed = () => (performance.now() - t0) / 1000;
  function finish() {
    if (over) return; over = true;
    cancelAnimationFrame(raf); clearTimeout(late);
    try { if (snd && snd.bell) snd.bell(); } catch (e) { /* no sound */ }
    fade.style.opacity = '1';
    if (onArrive) onArrive();
  }
  function frame() {
    if (over) return;
    const t = elapsed(), p = Math.min(1, t / SECONDS);
    const n = Math.max(0, Math.ceil(SECONDS - t));
    if (n !== shownLeft) { shownLeft = n; left.textContent = 'الوصول بعد ' + n + ' ث'; }
    const along100 = (along(t) * 100).toFixed(1) + '%'; fill.style.width = along100; mark.style.right = along100;
    fade.style.opacity = String(Math.max(0, 1 - t / 0.7, (t - (SECONDS - 0.7)) / 0.7));      // out of the white at the start, into it at the end
    if (draw) { try { draw(t); } catch (e) { draw = null; el.classList.add('no3d'); } }
    if (p >= 1) { finish(); return; }
    raf = requestAnimationFrame(frame);
  }
  // a hidden tab stops the frames: the far shore is still reached on time
  const late = setTimeout(finish, SECONDS * 1000 + 1500);
  raf = requestAnimationFrame(frame);

  const api = {
    el, from: A.key, to: B.key, seconds: SECONDS,
    get left() { return Math.max(0, SECONDS - elapsed()); }, get done() { return over; }, get flat() { return !draw; },
    stop() { over = true; cancelAnimationFrame(raf); clearTimeout(late); window.removeEventListener('keydown', keys, true); if (renderer) renderer.dispose(); el.remove(); },
  };
  window.__GAME_CROSSING = api;
  return api;
}
