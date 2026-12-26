// معبد العالم: المصعد، اللغز، الشظية: node tools/probe.cjs --world <key> --strict 1 --script tools/steps/temple.cjs
module.exports = async ({ page, shot, ev, log }) => {
  const w = await ev(() => {
    const p = window.__play, g = window.__game, s = p.state, J = window.__GAME_JOURNEY, l = window.__GAME_LIFE.life;
    if (!J) return null;
    for (const k of l.kinds) k.max = 0; for (const e of [...l.ents]) l.retire(e);
    const T = J.temple; window.__run = (t) => { for (let i = 0; i < t * 60; i++) p.advance(1 / 60); };
    window.__hit = (x, y, z) => ({ x, y, z, id: g.kit.world.get(x, y, z), nx: 0, ny: 1, nz: 0 });
    window.__key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, key: c, bubbles: true })); window.__go = (u, h, v) => { s.pos.set(T.x0 + u + 0.5, T.y + h + 0.02, T.z0 + v + 0.5); s.vel.set(0, 0, 0); };
    p.setFlying(true); s.pos.set(T.px - 12, T.y + 7, T.pz + 20); s.yaw = -0.75; s.pitch = -0.28; s.vel.set(0, 0, 0); p.advance(1 / 60); p.tick(1);
    return { T: [T.px, T.g, T.pz, 'h' + (T.y - T.g)], arena: J.arena, where: J.where() };
  });
  log('place', w); if (!w) return;
  await page.waitForTimeout(250); await shot('t1-out');
  log('lift', await ev(() => {
    const p = window.__play, g = window.__game, s = p.state, T = window.__GAME_JOURNEY.temple; p.setFlying(false);
    s.pos.set(T.px + 0.5, T.g + 0.1, T.pz + 0.5); s.vel.set(0, 0, 0); window.__run(0.3); const y0 = s.pos.y;
    const used = g.bag.interact(window.__hit(T.px, T.g, T.pz + 2)); window.__run(5); const top = s.pos.y - T.y;
    s.yaw = -Math.PI / 2; window.__key('KeyW', 1); window.__run(0.8); window.__key('KeyW', 0); window.__run(0.6); const o = { y0: +(y0 - T.g).toFixed(2), used, top: +top.toFixed(1), off: [+(s.pos.x - T.x0).toFixed(1), +(s.pos.y - T.y).toFixed(2)], guard: p.guarded(T.x0 + 1, T.y - 1, T.z0) };
    window.__go(8, 0, 1); s.yaw = -Math.PI / 2; s.pitch = -0.05; window.__run(0.4); p.tick(1); return o; }));
  await page.waitForTimeout(150); await shot('t2-in');
  log('solve', await ev(() => {
    const p = window.__play, g = window.__game, s = p.state, J = window.__GAME_JOURNEY, T = J.temple, R = J.riddle, run = window.__run, go = window.__go, X = (u) => T.x0 + u, Z = (v) => T.z0 + v, o = { before: J.solved };
    const key = document.location.hash.slice(1), step = (u, v, t = 0.35) => { go(u, 0, v); run(t); };
    if (key === 'barari') { step(10, -3); g.bag.interact(window.__hit(X(9), T.y, Z(-4))); run(0.4); o.one = J.solved; step(15, 3); g.bag.interact(window.__hit(X(16), T.y, Z(4))); run(0.8); }
    else if (key === 'waha') { const h0 = g.vitals.values.hp; step(9, 0, 2); o.hurt = +(h0 - g.vitals.values.hp).toFixed(0); g.vitals.values.hp = 100; step(17, 0, 0.6); }
    else if (key === 'kawkab') { R.lev.forEach((q, i) => { if (R.want[i]) g.bag.interact(window.__hit(q.x, q.y, q.z)); }); run(0.5); o.want = R.want; }
    else if (key === 'dhalam') { for (const n of [3, 4, 5]) { for (let i = 0; i < n; i++) { step(11, 0, 1.0); step(13, [-3, -1, 1, 3][R.seq[i]], 0.4); } o['s' + n] = [R.need, R.done]; } }
    else { step(10, 0, 0.6); o.pit = [+(s.pos.x - T.x0).toFixed(1), +(s.pos.y - T.y).toFixed(1)]; o.walk = {}; for (const sprint of [1, 0]) { go(7, 0, 0); s.yaw = -Math.PI / 2; run(0.3); let top = 0, n = 0; window.__key('KeyW', 1); if (sprint) window.__key('ShiftLeft', 1); for (; n < 400 && s.pos.x < X(17.3); n++) { p.advance(1 / 60); top = Math.max(top, s.pos.y - T.y); } window.__key('KeyW', 0); window.__key('ShiftLeft', 0); run(0.5); o.walk[sprint] = [+(n / 60).toFixed(1), +top.toFixed(1), +(s.pos.x - T.x0).toFixed(1), +(s.pos.y - T.y).toFixed(1), +g.vitals.values.hp.toFixed(0)]; } }
    o.after = J.solved; run(0.4); o.gate = g.kit.world.get(X(18), T.y, Z(0)); go(18, 0, 0); run(0.2); s.yaw = -Math.PI / 2; s.pitch = 0; p.tick(1); return o; }));
  await shot('t3-gate');
  log('take', await ev(() => { const J = window.__GAME_JOURNEY; window.__go(19, 0, 1); window.__run(0.3); return { got: J.data.got, page: J.page().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200) }; }));
};
