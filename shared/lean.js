// The same picture for less work. Every surface worked out the full light of every lamp in the world, also of lamps out
// of reach and lamps that are off (a world keeps ten or more, so its shaders are built once). Such a lamp gives exactly
// nothing, so its share is now skipped: the picture does not change, a slow graphics card does less.
//
//   import './lean.js'      before any material is drawn (shared/stage.js does it for every world)

import * as THREE from 'three';

const CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

/** The light code with the check in its loop over the point lights; null if the library no longer looks the way this expects. */
export function leaner(code) {
  const a = code.indexOf('NUM_POINT_LIGHTS; i ++'), b = a < 0 ? -1 : code.indexOf(CALL, a), end = a < 0 ? -1 : code.indexOf('#pragma unroll_loop_end', a);
  return b < 0 || b > end ? null : code.slice(0, b) + 'if ( directLight.visible ) { ' + CALL + ' }' + code.slice(b + CALL.length);
}

const next = leaner(THREE.ShaderChunk.lights_fragment_begin);
if (next) THREE.ShaderChunk.lights_fragment_begin = next;
export const lean = !!next;
