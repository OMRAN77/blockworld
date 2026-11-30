// The fifteen guns of the armoury (the owner's picture, 30 November), each a model of boxes of our own design: what
// the hand holds in a world (shared/held.js) and what stands on the blocks of the armoury (shared/armory.js).
// A model points along -z (the muzzle), is about half a block long, and sits round its grip.
//
//   const g = gunModel('sniper');      scene.add(g);

import * as THREE from 'three';

// body / accent / glow of each gun
export const GUN_LOOKS = {
  pistol: { body: 0x2c333e, acc: 0x4a5564, glow: 0x7fe6f5 },
  rifle: { body: 0x2c333e, acc: 0x9aa4b4, glow: 0xc08aff },
  smg: { body: 0x3a4a44, acc: 0xc9b98a, glow: 0x5fe0c0 },
  sniper: { body: 0x1e3a5a, acc: 0x4f86b8, glow: 0x9fe8ff },
  lava: { body: 0x2a2220, acc: 0x4a3a34, glow: 0xff8a2a },
  lmg: { body: 0x3a3f2a, acc: 0x5a6238, glow: 0xb8e04a },
  gravity: { body: 0x3a3f4a, acc: 0xc9a35a, glow: 0x9a6aff },
  lbow: { body: 0x1e2a3a, acc: 0x3a4a5a, glow: 0x5ff0e0 },
  scatter: { body: 0xcfe6f6, acc: 0xe6f4fb, glow: 0xbfeaff },
  rocket: { body: 0x7a8052, acc: 0xc9b98a, glow: 0xffc24a },
  breaker: { body: 0x4a4f5a, acc: 0x8a909c, glow: 0xf0bd3f },
  hawk: { body: 0x8a7448, acc: 0xc9b47a, glow: 0xffe08a },
  frost: { body: 0x4f86b8, acc: 0xbfe0f4, glow: 0xdff6ff },
  mirage: { body: 0x5a5236, acc: 0xb8a878, glow: 0xffd84a },
  railgun: { body: 0x3a6a9a, acc: 0xbfe0f4, glow: 0x7fd8ff },
};
export const GUN_KEYS = Object.keys(GUN_LOOKS);

export function gunModel(key) {
  const L = GUN_LOOKS[key] || GUN_LOOKS.pistol, g = new THREE.Group();
  const mk = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.35, ...(o || {}) });
  const body = mk(L.body), acc = mk(L.acc), glow = new THREE.MeshStandardMaterial({ color: L.glow, emissive: L.glow, emissiveIntensity: 0.9, roughness: 0.25, transparent: true, opacity: 0.92 });
  const P = (w, h, d, x, y, z, m, rx = 0, rz = 0) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.rotation.x = rx; q.rotation.z = rz; q.frustumCulled = false; g.add(q); return q; };
  const grip = (z = 0.04) => P(0.065, 0.17, 0.08, 0, -0.11, z, body, 0.28);
  const stock = (len, z = 0.2) => { P(0.075, 0.1, len, 0, 0, z + len / 2, acc); P(0.075, 0.14, 0.05, 0, -0.02, z + len, body); };
  const scope = (z = -0.1, len = 0.24) => { P(0.05, 0.05, len, 0, 0.12, z, acc); P(0.056, 0.056, 0.03, 0, 0.12, z - len / 2, glow); P(0.02, 0.05, 0.03, 0, 0.08, z + len / 3, body); P(0.02, 0.05, 0.03, 0, 0.08, z - len / 3, body); };
  switch (key) {
    case 'rifle':
      P(0.085, 0.11, 0.62, 0, 0, -0.12, body); stock(0.2, 0.19); P(0.04, 0.04, 0.3, 0, 0.01, -0.56, glow); P(0.055, 0.16, 0.09, 0, -0.12, -0.12, glow, -0.15); grip(0.1); P(0.09, 0.025, 0.4, 0, 0.068, -0.14, glow); P(0.035, 0.06, 0.12, 0, 0.1, -0.05, body); break;
    case 'smg':
      P(0.085, 0.12, 0.4, 0, 0, -0.06, body); P(0.05, 0.05, 0.14, 0, 0.01, -0.32, acc); P(0.06, 0.06, 0.04, 0, 0.01, -0.4, glow); grip(0.08); P(0.055, 0.24, 0.08, 0, -0.16, -0.1, acc); stock(0.14, 0.14); P(0.09, 0.02, 0.26, 0, 0.07, -0.06, glow); P(0.09, 0.05, 0.1, 0, 0.02, -0.18, acc); break;
    case 'sniper':
      P(0.075, 0.1, 0.5, 0, 0, -0.05, body); P(0.035, 0.035, 0.5, 0, 0.01, -0.55, acc); P(0.055, 0.055, 0.07, 0, 0.01, -0.82, glow); stock(0.24, 0.2); grip(0.1); scope(-0.06, 0.3); P(0.05, 0.1, 0.08, 0, -0.09, -0.08, acc); for (const z of [-0.36, -0.5, -0.64]) P(0.02, 0.07, 0.02, 0, -0.035, z, glow); break;
    case 'lava':
      P(0.1, 0.11, 0.5, 0, 0, -0.08, body); P(0.07, 0.07, 0.34, 0, 0.015, -0.48, acc); P(0.08, 0.05, 0.22, 0, -0.06, -0.4, body); stock(0.2, 0.17); grip(0.1); for (const sx of [-1, 1]) { P(0.012, 0.03, 0.5, sx * 0.052, 0.02, -0.1, glow); P(0.012, 0.02, 0.3, sx * 0.038, 0.03, -0.48, glow); } P(0.075, 0.075, 0.03, 0, 0.015, -0.66, glow); break;
    case 'lmg':
      P(0.1, 0.13, 0.56, 0, 0, -0.1, body); P(0.05, 0.05, 0.36, 0, 0.01, -0.55, acc); P(0.065, 0.065, 0.06, 0, 0.01, -0.74, body); stock(0.2, 0.18); grip(0.1); P(0.2, 0.16, 0.16, 0, -0.14, -0.14, acc); P(0.21, 0.03, 0.17, 0, -0.14, -0.14, glow); P(0.1, 0.03, 0.3, 0, 0.08, -0.1, acc); for (const sx of [-1, 1]) P(0.02, 0.2, 0.02, sx * 0.06, -0.1, -0.6, acc, 0, sx * 0.3); break;
    case 'gravity': {
      P(0.085, 0.1, 0.3, 0, 0, -0.06, body); grip(0.04); P(0.09, 0.04, 0.2, 0, 0.06, -0.06, acc);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), new THREE.MeshStandardMaterial({ color: 0x0a0612, roughness: 0.2 })); orb.position.set(0, 0, -0.27); orb.frustumCulled = false; g.add(orb);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 24), glow); ring.position.set(0, 0, -0.27); ring.frustumCulled = false; g.add(ring); g.userData.spin = ring; break; }
    case 'lbow': {
      for (const s of [-1, 1]) { P(0.04, 0.26, 0.05, 0, s * 0.14, -0.08, body, s * -0.35); P(0.035, 0.22, 0.045, 0, s * 0.34, 0.0, glow, s * -0.75); }
      P(0.05, 0.12, 0.06, 0, 0, -0.12, acc); P(0.01, 0.82, 0.01, 0, 0, 0.08, glow); P(0.02, 0.02, 0.5, 0, 0, -0.14, acc); P(0.05, 0.05, 0.08, 0, 0, -0.42, glow); break; }
    case 'scatter': {
      const ice = new THREE.MeshStandardMaterial({ color: L.body, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.72, emissive: 0x7fbfe0, emissiveIntensity: 0.25 });
      P(0.1, 0.11, 0.44, 0, 0, -0.06, ice); for (const [x, y] of [[-0.03, 0.03], [0.03, 0.03], [0, -0.02]]) P(0.045, 0.045, 0.34, x, y, -0.44, ice); stock(0.2, 0.16); grip(0.1); P(0.08, 0.05, 0.2, 0, -0.07, -0.36, acc); for (const z of [-0.5, -0.56, -0.62]) P(0.03, 0.09, 0.03, 0, 0.09, z, glow, 0.5); break; }
    case 'rocket':
      P(0.17, 0.17, 0.72, 0, 0.03, -0.08, body); P(0.2, 0.2, 0.08, 0, 0.03, -0.44, acc); P(0.2, 0.2, 0.1, 0, 0.03, 0.3, acc); P(0.13, 0.13, 0.1, 0, 0.03, -0.5, glow); grip(-0.02); P(0.06, 0.12, 0.07, 0, -0.1, -0.2, body, -0.2); P(0.05, 0.08, 0.14, 0.11, 0.12, -0.1, acc); P(0.18, 0.03, 0.72, 0, 0.125, -0.08, acc); break;
    case 'breaker':
      P(0.12, 0.13, 0.46, 0, 0, -0.06, body); P(0.11, 0.1, 0.26, 0, 0.01, -0.4, acc); stock(0.18, 0.17); grip(0.1); P(0.09, 0.06, 0.2, 0, -0.08, -0.34, body); for (let i = 0; i < 4; i++) { P(0.125, 0.03, 0.03, 0, 0.04 * (i % 2 ? 1 : -1), -0.3 - i * 0.07, glow); } P(0.13, 0.12, 0.03, 0, 0.01, -0.54, glow); break;
    case 'hawk':
      P(0.075, 0.1, 0.48, 0, 0, -0.05, body); P(0.035, 0.035, 0.44, 0, 0.01, -0.5, acc); P(0.05, 0.05, 0.06, 0, 0.01, -0.74, body); stock(0.24, 0.19); grip(0.1); scope(-0.06, 0.26); P(0.05, 0.12, 0.08, 0, -0.1, -0.1, acc); for (const [y, z] of [[0.03, -0.2], [-0.02, 0.0], [0.02, 0.3]]) P(0.078, 0.04, 0.08, 0, y, z, acc); break;
    case 'frost':
      P(0.09, 0.12, 0.5, 0, 0, -0.08, body); P(0.06, 0.06, 0.3, 0, 0.01, -0.48, glow); stock(0.18, 0.17); grip(0.1); P(0.07, 0.16, 0.1, 0, -0.12, -0.12, acc); for (const [z, h] of [[-0.3, 0.12], [-0.2, 0.16], [-0.08, 0.11], [-0.42, 0.09]]) P(0.035, h, 0.035, 0, 0.06 + h / 2, z, glow, 0.4); scope(0.04, 0.16); break;
    case 'mirage':
      P(0.1, 0.12, 0.42, 0, 0, -0.04, body); P(0.1, 0.1, 0.24, 0, 0.01, -0.36, acc); P(0.11, 0.11, 0.03, 0, 0.01, -0.49, glow); P(0.2, 0.2, 0.18, 0, -0.06, -0.12, acc); for (const [x, y] of [[-0.06, -0.01], [0.06, -0.01], [0, -0.13]]) P(0.05, 0.05, 0.185, x, y, -0.12, glow); stock(0.18, 0.17); grip(0.1); P(0.04, 0.05, 0.05, 0, 0.09, -0.3, glow); break;
    case 'railgun':
      P(0.085, 0.12, 0.44, 0, 0, 0.0, body); for (const y of [0.045, -0.035]) P(0.05, 0.03, 0.56, 0, y, -0.48, acc); P(0.02, 0.05, 0.56, 0, 0.005, -0.48, glow); for (const z of [-0.3, -0.46, -0.62]) P(0.09, 0.13, 0.03, 0, 0.005, z, body); stock(0.2, 0.22); grip(0.12); scope(0.0, 0.22); P(0.06, 0.14, 0.09, 0, -0.11, -0.06, glow); break;
    default:      // the pistol
      P(0.075, 0.09, 0.34, 0, 0, -0.08, body); grip(0.04); P(0.03, 0.03, 0.3, 0, 0.055, -0.08, glow); P(0.045, 0.045, 0.06, 0, 0, -0.28, glow);
  }
  return g;
}
