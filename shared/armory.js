// The armoury's picture (the owner's picture, 30 November): the fifteen guns, each turning slowly over its block. One
// canvas lies over the page's cards; the page says where each card's middle is (in pixels) and this draws that gun there,
// seen from the side with the muzzle to the right. The one chosen is bigger and turns all the way round.
//
//   const arm = createArmory(canvas);   arm.place([{ key, x, y, size }]);   arm.choose(key);   arm.start();  arm.stop();  arm.dispose()

import * as THREE from 'three';
import { gunModel } from './gunmodels.js';

export function createArmory(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 2000);          // one unit = one pixel of the page, y down the screen is -y
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a94a8, 2.0));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(0.4, 1, 1); scene.add(sun);
  const guns = new Map();          // key -> { hold, i, size }
  let chosen = '', t = 0, raf = 0, last = 0, running = false, w = 0, h = 0;
  function fit() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height || (r.width === w && r.height === h)) return;
    w = r.width; h = r.height;
    renderer.setSize(w, h, false); cam.right = w; cam.bottom = -h; cam.updateProjectionMatrix();
  }
  /** Where each gun stands: the middle of its card (x, y in pixels of the canvas) and how wide it may be. */
  function place(list) {
    list.forEach((it, i) => {
      let q = guns.get(it.key);
      if (!q) {
        const m = gunModel(it.key), box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
        m.position.sub(c);                                    // turns about its own middle
        const hold = new THREE.Group(); hold.add(m); scene.add(hold);
        q = { hold, i, len: Math.max(s.z, s.y * 1.7, 0.6), spin: m.userData.spin || null }; guns.set(it.key, q);          // short guns and the tall bow stay inside their cards
      }
      q.hold.position.set(it.x, -it.y, 0); q.size = it.size / q.len; q.i = i;
    });
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt;
    fit();
    for (const [key, q] of guns) {
      const on = key === chosen;
      q.k = (q.k || 1) + ((on ? 1.18 : 1) - (q.k || 1)) * Math.min(1, dt * 8);
      q.hold.scale.setScalar(q.size * q.k);
      q.hold.rotation.set(0.12, on ? -Math.PI / 2 + t * 1.2 : -Math.PI / 2 + Math.sin(t * 0.8 + q.i * 0.7) * 0.35, 0);
      if (q.spin) q.spin.rotation.z = t * 2.4;
    }
    renderer.render(scene, cam);
    if (running) raf = requestAnimationFrame(frame);
  }
  const free = (o) => o.traverse((q) => { if (q.geometry) q.geometry.dispose(); if (q.material) (Array.isArray(q.material) ? q.material : [q.material]).forEach((m) => m.dispose()); });
  return {
    place, choose(key) { chosen = key; },
    start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    dispose() { running = false; cancelAnimationFrame(raf); free(scene); renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) { /* already lost */ } },
    get running() { return running; }, get chosen() { return chosen; },
  };
}
