// The lobby's showcase (the first page, before the map of the islands): the player's own figure, the same one the game
// dresses, big in the middle on a ring of light, facing the player and swaying a little; dragged, it turns by hand. Drawn only while the lobby
// is up, and let go of entirely (its WebGL context too) before a world opens, so the world has the GPU to itself.
//
//   const hero = createHero(canvas);   hero.dress(outfitColours);   hero.start();   hero.stop();   hero.dispose()

import * as THREE from 'three';
import { makeAvatar } from './avatar.js';

export function createHero(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  cam.position.set(0, 1.0, 5.6); cam.lookAt(0, 0.93, 0);
  scene.add(new THREE.HemisphereLight(0xfff2dc, 0x3a4a5c, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(2.4, 4, 3.2); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 1.0); rim.position.set(-3, 2.2, -2.5); scene.add(rim);
  // the stand: a soft shadow and a ring of light under the feet
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.66, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.005; scene.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.03, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffd36a }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; scene.add(ring);
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.95, 64), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.015; scene.add(glow);
  const av = makeAvatar();
  scene.add(av.group);

  let yaw = 0, t = 0, raf = 0, last = 0, running = false, drag = null, w = 0, h = 0;
  function fit() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height || (r.width === w && r.height === h)) return;
    w = r.width; h = r.height;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    // the whole figure in view whatever the shape of the space: further back when it is narrow
    const need = Math.max(2.25 / (2 * Math.tan(cam.fov * Math.PI / 360)), 1.3 / (2 * Math.tan(cam.fov * Math.PI / 360) * cam.aspect));
    cam.position.set(0, 1.0, need + 0.4); cam.lookAt(0, 0.93, 0);
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt;
    fit();
    // it faces the player (the camera is in front, on +Z) and sways a little; dragged, it turns by hand
    if (!drag) yaw *= Math.max(0, 1 - dt * 0.8);
    av.place(0, 0, 0, Math.PI + yaw + Math.sin(t * 0.45) * 0.42); av.walk(t, 0); av.nod(Math.sin(t * 0.7) * 0.06);
    glow.material.opacity = 0.16 + 0.08 * Math.sin(t * 2.2);
    renderer.render(scene, cam);
    if (running) raf = requestAnimationFrame(frame);
  }
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, yaw }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (drag) yaw = drag.yaw + (e.clientX - drag.x) * 0.012; });
  const end = () => { drag = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  return {
    dress(c) { av.dress(c || null, null); },
    start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    dispose() {
      running = false; cancelAnimationFrame(raf);
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); });
      renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) { /* already lost */ }
    },
    get running() { return running; },
  };
}
