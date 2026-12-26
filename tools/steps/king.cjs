// ملك الظل من أول الساحة إلى شاشة النهاية: node tools/probe.cjs --world barari --strict 1 --script tools/steps/king.cjs
module.exports = async ({ page, shot, ev, log }) => {
  log('enter', await ev(() => {
    const p = window.__play, g = window.__game, s = p.state, J = window.__GAME_JOURNEY, l = window.__GAME_LIFE.life;
    for (const k of l.kinds) k.max = 0; for (const e of [...l.ents]) l.retire(e);
    window.__run = (t) => { for (let i = 0; i < t * 60; i++) p.advance(1 / 60); };
    window.__hit = (x, y, z) => ({ x, y, z, id: g.kit.world.get(x, y, z), nx: 0, ny: 1, nz: 0 });
    J.enter(); const early = !!J.king;
    for (const q of J.shards) J.data.got[q.key] = 1; J.buildArena(); J.enter(); window.__run(0.5);
    s.yaw = Math.atan2(-(J.king.x - s.pos.x), -(J.king.z - s.pos.z)); s.pitch = 0.18; p.tick(1);
    return { early, king: !!J.king, quiet: l.quiet, inRing: J.inRing(s.pos), y: +(s.pos.y - J.arena.y).toFixed(2) }; }));
  await page.waitForTimeout(120); await shot('b1-start');
  log('part1', await ev(() => {
    const p = window.__play, g = window.__game, s = p.state, J = window.__GAME_JOURNEY, l = window.__GAME_LIFE.life, k = J.king, v = g.vitals.values, seen = {}, o = {}; const hp0 = v.hp; let low = hp0;
    for (let i = 0; i < 60 * 14; i++) { p.advance(1 / 60); seen[J.fight.mode] = (seen[J.fight.mode] || 0) + 1; low = Math.min(low, v.hp); v.hp = Math.max(v.hp, 45); }
    o.modes = Object.fromEntries(Object.entries(seen).map(([a, b]) => [a, +(b / 60).toFixed(1)])); o.low = Math.round(low);
    let d = 0; while (J.fight.part === 1 && d < 40) { l.hurtEntity(k, 8); window.__run(0.05); d++; } o.hits = d; o.hp = k.hp; o.guard = J.fight.guard; o.lit = J.pillars.filter((q) => q.on).length;
    const h = k.hp; l.hurtEntity(k, 20); o.shieldHolds = k.hp === h; window.__run(1.2); v.hp = 100;
    s.yaw = Math.atan2(-(k.x - s.pos.x), -(k.z - s.pos.z)); s.pitch = 0.2; p.tick(1); return o; }));
  await shot('b2-shield');
  log('part2', await ev(() => {
    const p = window.__play, g = window.__game, s = p.state, J = window.__GAME_JOURNEY, l = window.__GAME_LIFE.life, k = J.king, v = g.vitals.values, o = {};
    for (const q of J.pillars) { s.pos.set(J.arena.x + 0.5, J.arena.y + 0.05, J.arena.z + 0.5); g.bag.interact(window.__hit(q.button.x, q.button.y, q.button.z)); window.__run(0.3); v.hp = 100; } window.__run(0.2);
    o.lit = J.pillars.filter((q) => q.on).length; o.guard = J.fight.guard; let d = 0; while (J.fight.part === 2 && d < 40) { l.hurtEntity(k, 8); window.__run(0.05); d++; v.hp = 100; } o.part = J.fight.part;
    let w = 0; for (let i = 0; i < 60 * 9 && J.fight.mode !== 'stun'; i++) { p.advance(1 / 60); w++; v.hp = 100; } o.stunAfter = +(w / 60).toFixed(1); window.__run(0.4);
    s.yaw = Math.atan2(-(k.x - s.pos.x), -(k.z - s.pos.z)); s.pitch = 0; p.tick(1); o.d = +Math.hypot(k.x - s.pos.x, k.z - s.pos.z).toFixed(1); return o; }));
  await shot('b3-stun');
  log('win', await ev(() => { const g = window.__game, J = window.__GAME_JOURNEY, l = window.__GAME_LIFE.life, k = J.king, v = g.vitals.values; let d = 0; while (J.king && d < 40) { l.hurtEntity(k, 8); window.__run(0.05); d++; v.hp = 100; } return { hits: d, king: !!J.king, quiet: l.quiet }; }));
  await page.waitForTimeout(2500); await shot('b4-end');
  log('end', await ev(() => { const J = window.__GAME_JOURNEY, s = window.__play.state, e = document.querySelector('#bwEnd'); const o = { shown: !e.hidden, won: J.data.won, modal: s.modal, saved: localStorage.getItem('bw-journey') }; e.querySelector('button').click(); window.__run(0.3); o.after = [e.hidden, s.modal, +(s.pos.x - J.temple.x0).toFixed(1)]; J.enter(); window.__run(0.4); o.again = !!J.king; window.__GAME_VITALS.kill('x'); window.__run(2.5); o.afterDeath = [!!J.king, window.__GAME_LIFE.life.quiet]; return o; }));
};
