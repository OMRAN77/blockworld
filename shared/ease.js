// Lighter drawing for the worlds with a mirror lake and post-processing (kawkab, dhalam).
//
// How much is drawn follows window.__GAME_QUALITY (shared/play.js): mode 'sharp' draws everything every frame;
// otherwise `detail` says how far the device had to go down: 0 all, 1 lighter, 2 lightest.
//
//   easeLake(water, { keep: [sky.mesh, far.group], dim: 0.4 })   the mirror picture: not every frame, and on slow devices only
//                                 `keep`, dimmed (uDim) because the open sky is brighter than the banks that hide it
//   easePost({ composer, bloom })                         glow at half the size, fewer samples on slow devices

const Q = () => window.__GAME_QUALITY || { mode: 'sharp', detail: 0 };
export const detailNow = () => { const q = Q(); return q.mode === 'sharp' ? 0 : q.detail || 0; };
export const isSharp = () => Q().mode === 'sharp';

/**
 * A mirror plane draws the whole world a second time. The picture it holds stays right while the camera turns (it is
 * laid on the water by the matrix it was made with), so a new one every third frame looks the same on moving water.
 */
export function easeLake(water, { keep = [], every = 3, dim = 0.4 } = {}) {
  const full = water.onBeforeRender, kept = new Set(keep), at = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 0, w: 0, h: 0, d: -1 };
  let since = Infinity;
  const stats = { drawn: 0, skipped: 0 };
  water.onBeforeRender = function (renderer, scene, camera) {
    const rt = water.getRenderTarget(), p = camera.position, q = camera.quaternion, d = detailNow();
    const jumped = d !== at.d || rt.width !== at.w || rt.height !== at.h || Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z) > 1.2
      || Math.abs(q.x * at.qx + q.y * at.qy + q.z * at.qz + q.w * at.qw) < 0.985;      // turned by more than about 20 degrees
    if (!isSharp() && !jumped && ++since < every) { stats.skipped++; return; }
    since = 0; stats.drawn++;
    at.x = p.x; at.y = p.y; at.z = p.z; at.qx = q.x; at.qy = q.y; at.qz = q.z; at.qw = q.w; at.w = rt.width; at.h = rt.height; at.d = d;
    water.material.uniforms.uDim.value = d > 0 ? dim : 1;
    const hidden = [], auto = scene.matrixWorldAutoUpdate;
    if (d > 0) for (const o of scene.children) if (o.visible && !o.isLight && o !== water && !kept.has(o)) { o.visible = false; hidden.push(o); }
    scene.matrixWorldAutoUpdate = false;                       // nothing has moved since the main picture began
    try { full.call(water, renderer, scene, camera); } finally {
      scene.matrixWorldAutoUpdate = auto;
      for (const o of hidden) o.visible = true;
    }
  };
  return stats;
}

/** Returns apply(): call it once per frame; it only does something when the level changed. */
export function easePost({ composer, bloom }) {
  const targets = [composer.renderTarget1, composer.renderTarget2], samples = targets.map((t) => t.samples);
  const size = bloom.setSize.bind(bloom);
  let w = 0, h = 0, k = 1, last = '';
  bloom.setSize = (a, b) => { w = a; h = b; size(Math.max(2, a * k), Math.max(2, b * k)); };
  return function apply() {
    const d = detailNow(), key = (isSharp() ? 's' : 'b') + d;
    if (key === last) return;
    last = key;
    k = isSharp() ? 1 : 0.5;
    targets.forEach((t, i) => { const n = d === 0 ? samples[i] : d === 1 ? Math.min(2, samples[i]) : 0; if (t.samples !== n) { t.samples = n; t.dispose(); } });
    bloom.enabled = d < 2;
    const pr = composer._pixelRatio;
    bloom.setSize(w || composer._width * pr, h || composer._height * pr);
  };
}
