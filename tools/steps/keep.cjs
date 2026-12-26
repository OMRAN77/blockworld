// الآلات والشظايا تبقى بعد إعادة الفتح: node tools/probe.cjs --world <key> --script tools/steps/keep.cjs
module.exports = async ({ page, shot, ev, log, touch }) => {
  log('before', await ev(() => { const p = window.__play, g = window.__game, s = p.state, T = window.__GAME_JOURNEY.temple; const x = Math.floor(s.pos.x) + 2, y = Math.floor(s.pos.y) + 6, z = Math.floor(s.pos.z);
    const y0 = s.yaw; s.yaw = 0; p.put(x, y, z, 117); p.put(x + 1, y, z, 126); p.put(x + 2, y, z, 127); p.put(x + 3, y, z, 154); s.yaw = y0; g.bag.interact({ x, y, z, id: 117, nx: 0, ny: 1, nz: 0 }); for (let i = 0; i < 30; i++) p.advance(1 / 60);
    window.localStorage.setItem('t-cell', JSON.stringify([x, y, z])); const J = window.__GAME_JOURNEY; J.data.got.barari = 1; J.take && window.localStorage.setItem('bw-journey', JSON.stringify(J.data));
    s.pos.set(T.px + 0.5, T.g + 0.1, T.pz + 0.5); s.vel.set(0, 0, 0); for (let i = 0; i < 20; i++) p.advance(1 / 60);
    return { T: JSON.stringify(T, ['x0','z0','y','g']), f: g.kit.world.get(T.x0 + 1, T.y - 1, T.z0), lamp: window.__GAME_MACHINES.circuit.at(x + 2, y, z).on, ok: window.__GAME_SAVE.save(), floor5: [1, 5].map((u) => g.kit.world.get(T.x0 + u, T.y - 1, T.z0)), dig: p.breakHit ? p.breakHit({ x: T.x0 + 1, y: T.y - 1, z: T.z0, id: g.kit.world.get(T.x0 + 1, T.y - 1, T.z0) }) : 'n', put: p.put(T.x0 + 10, T.y + 2, T.z0, 101) }; }));
  if (touch) { // the lever of the lift, pressed with the place button as a finger does
    await ev(() => { const p = window.__play, s = p.state, T = window.__GAME_JOURNEY.temple; s.pos.set(T.px + 0.5, T.g + 0.1, T.pz + 0.9); s.vel.set(0, 0, 0); s.yaw = Math.PI; s.pitch = -0.95; for (let i = 0; i < 30; i++) p.advance(1 / 60); p.tick(1); });
    await shot('k0-touch');
    log('buttons', await ev(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent && b.getBoundingClientRect().width > 0).map((b) => [b.id || b.className, (b.textContent || '').trim().slice(0, 12)].join(':')).slice(0, 30)));
    log('aim', await ev(() => { const h = window.__play.state.hit; return h ? [h.id, h.x, h.y, h.z] : null; }));
  }
  await ev(() => { window.__GAME_SAVE.save(); window.localStorage.removeItem('bw-journey'); });      // as on another device: only the save itself came over
  await page.reload({ waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__READY === true && !!window.__play && !!window.__GAME_SAVE, null, { timeout: 120000 }); await page.waitForTimeout(400);
  log('after', await ev(() => { const g = window.__game, [x, y, z] = JSON.parse(localStorage.getItem('t-cell')), c = window.__GAME_MACHINES.circuit, J = window.__GAME_JOURNEY, T = J.temple; const o = { T: JSON.stringify(T, ['x0','z0','y','g']), col: [-2,-1,0,1,2].map((h) => g.kit.world.get(T.x0 + 1, T.y + h, T.z0)), wall: g.kit.world.get(T.x0, T.y, T.z0), loaded: window.__GAME_SAVE.loaded, ids: [0, 1, 2, 3].map((i) => g.world.get(x + i, y, z)), open: [J.solved, J.count] }; window.__play.state.running = true; for (let i = 0; i < 40; i++) window.__play.advance(1 / 60); const q = c.at(x + 2, y, z); o.lamp = q && q.on; o.parts = c.parts.size; o.floor = g.kit.world.get(T.x0 + 1, T.y - 1, T.z0); return o; }));
};
