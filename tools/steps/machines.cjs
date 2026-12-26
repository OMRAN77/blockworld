// كل الآلات في عالم: node tools/probe.cjs --world <key> --strict 1 --script tools/steps/machines.cjs
module.exports = async ({ page, shot, ev, log }) => {
  await ev(() => {
    const p = window.__play, g = window.__game, s = p.state, M = window.__GAME_MACHINES;
    window.__M = { BUTTON: 116, LEVER: 117, LEVER_ON: 118, PLATE: 119, WIRE: 126, LAMP: 127, GATE: 129, GATE_OPEN: 135, JUMP: 136, LIFT: 137, SPIKES: 138, TICK1: 139, TICK2: 148, TICK4: 149, NOT: 152, AND: 153, MEM: 154, MEM_ON: 155, BELL: 156, SENSOR: 157, DART: 158, REAPER: 159 };
    if (window.__GAME_LIFE.life) { for (const k of window.__GAME_LIFE.life.kinds) k.max = 0; for (const e of window.__GAME_LIFE.life.ents) e.hp = 0; }
    const x0 = Math.floor(s.pos.x) - 8, z0 = Math.floor(s.pos.z) - 8, y = Math.floor(s.pos.y) + 12;
    for (let x = 0; x < 18; x++) for (let z = 0; z < 16; z++) g.kit.setBlock(x0 + x, y - 1, z0 + z, (x + z) % 2 ? 101 : 102);
    const put = (x, h, z, id, yaw = 0) => { const y0 = s.yaw; s.yaw = yaw; p.put(x0 + x, y + h, z0 + z, id); s.yaw = y0; };
    window.__at = { x0, y, z0 }; window.__put = put;
    const m = window.__M;
    put(2, 0, 12, m.BUTTON); for (let z = 11; z > 5; z--) put(2, 0, z, m.WIRE); for (let x = 1; x < 4; x++) for (let h = 0; h < 3; h++) put(x, h, 5, m.GATE);
    put(5, 0, 12, m.LEVER); put(5, 0, 11, m.WIRE); put(5, 0, 10, 102); put(5, 1, 10, m.WIRE); put(5, 0, 9, m.WIRE); put(4, 0, 8, m.LAMP); put(5, 0, 8, m.WIRE); put(5, 0, 7, m.WIRE); put(5, 0, 6, m.WIRE); put(5, 0, 5, m.LIFT);
    put(8, 0, 12, m.PLATE); put(8, 0, 11, m.JUMP); put(9, 0, 12, m.WIRE); put(10, 0, 12, m.WIRE); put(10, 0, 11, m.SPIKES);
    put(8, 0, 9, m.TICK1); put(8, 0, 8, m.WIRE); put(8, 0, 7, m.BELL); put(9, 0, 8, m.WIRE); put(10, 0, 8, m.DART, -Math.PI / 2);
    put(13, 0, 12, m.NOT); put(14, 0, 12, m.AND); put(15, 0, 12, m.MEM); put(13, 0, 11, m.LAMP); put(12, 0, 10, m.SENSOR); put(14, 0, 9, m.REAPER); put(15, 0, 9, 170); put(13, 0, 9, 193); put(13, 1, 9, 183);
    put(12, 0, 6, 173); put(12, 0, 7, m.LEVER);
    s.pos.set(x0 + 8.5, y + 0.01, z0 + 15.4); s.vel.set(0, 0, 0); s.yaw = 0; s.pitch = -0.42;
    p.setFlying(false);
    for (let i = 0; i < 20; i++) p.advance(1 / 60); p.tick(1);
  });
  await page.waitForTimeout(300);
  await shot('m1-off');
  const r = await ev(() => {
    const p = window.__play, g = window.__game, s = p.state, M = window.__GAME_MACHINES, m = window.__M, { x0, y, z0 } = window.__at, w = g.world, get = (x, h, z) => (g.kit.world || w).get(x0 + x, y + h, z0 + z), run = (t) => { for (let i = 0; i < t * 60; i++) p.advance(1 / 60); };
    const hit = (x, h, z) => ({ x: x0 + x, y: y + h, z: z0 + z, id: get(x, h, z), nx: 0, ny: 1, nz: 0 }), out = {};
    out.gate0 = get(2, 1, 5);
    out.used = g.bag.interact(hit(2, 0, 12)); g.bag.interact(hit(5, 0, 12)); g.bag.interact(hit(12, 0, 7));
    run(0.5); out.gate1 = [get(1, 0, 5), get(2, 2, 5), get(3, 1, 5)]; out.lamp = M.circuit.at(x0 + 5, y, z0 + 8).on; out.glow = g.kit.glow.has([x0 + 4, y, z0 + 8].join()); out.door = get(12, 0, 6); out.not = M.circuit.at(x0 + 13, y, z0 + 11).on;
    p.tick(1); return out;
  });
  await shot('m2-on');
  const r2 = await ev(() => {
    const p = window.__play, g = window.__game, s = p.state, M = window.__GAME_MACHINES, m = window.__M, { x0, y, z0 } = window.__at, get = (x, h, z) => g.kit.world.get(x0 + x, y + h, z0 + z), run = (t) => { for (let i = 0; i < t * 60; i++) p.advance(1 / 60); };
    const hit = (x, h, z) => ({ x: x0 + x, y: y + h, z: z0 + z, id: get(x, h, z), nx: 0, ny: 1, nz: 0 }), out = {}, hp = () => window.__GAME_VITALS.values.hp;
    run(4); out.gateBack = get(2, 1, 5);
    // lift
    s.pos.set(x0 + 5.5, y + 0.1, z0 + 5.5); s.vel.set(0, 0, 0); run(2); out.lift = +(s.pos.y - y).toFixed(1); run(6); out.liftTop = +(s.pos.y - y).toFixed(1);
    g.bag.interact(hit(5, 0, 12)); const h0 = hp(); run(8); out.down = +(s.pos.y - y).toFixed(1); out.fallHurt = +(h0 - hp()).toFixed(1);
    // plate -> spring beside it
    s.pos.set(x0 + 8.5, y, z0 + 12.5); s.vel.set(0, 0, 0); run(0.3); out.plate = M.circuit.at(x0 + 8, y, z0 + 12).on; out.pad = M.circuit.at(x0 + 8, y, z0 + 11).on; out.spikes = M.circuit.at(x0 + 10, y, z0 + 11).on;
    s.pos.set(x0 + 8.5, y, z0 + 11.5); let top = 0; for (let i = 0; i < 70; i++) { p.advance(1 / 60); top = Math.max(top, s.pos.y - y); } out.jump = +top.toFixed(1);
    // the reaper: ripe wheat to the chest
    out.crop = get(13, 1, 9); out.reap = M.harvest(M.circuit.at(x0 + 14, y, z0 + 9)); out.cropAfter = get(13, 1, 9); out.chest = g.kit.chestAt(x0 + 15, y, z0 + 9).filter(Boolean).map((q) => [q.id, q.n]);
    // a creature in the dart's way
    const l = window.__GAME_LIFE.life, k = l.kinds.find((q) => !q.fly && !q.swim && q.kind === 'animal' && (!q.where || true)); const e = k && l.spawnAt(k.key, x0 + 13.5, z0 + 8.5); if (e) { e.k = { ...k, speed: 0, height: 1 }; const a = e.hp; run(4); out.dart = [a, e.hp]; }
    // digging the open wire and the save's list
    const n = window.__GAME_NET.log.filter((q) => q[0] === 'put' && q[4] === 118).length; out.leverSaved = n; out.log = window.__GAME_NET.log.length;
    s.pos.set(x0 + 8.5, y + 3.5, z0 + 15.8); s.pitch = -0.6; s.vel.set(0, 0, 0); p.setFlying(true); p.tick(1); return out;
  });
  log('r', { ...r, ...r2 });
  await shot('m3');
};
