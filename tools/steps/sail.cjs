// عبور البحر بين الجزر: node tools/probe.cjs --world kawkab --script tools/steps/sail.cjs      (SHOT=1: مع لقطتين لكل رحلة)
// من «تبديل العالم» ثم من سفينة الجزر: العالم ينحفظ، يطلع مشهد البحر (السفينة والشخصية والجزيرتين)، وبعد 10 إلى 15 ثانية ينفتح العالم الثاني.
module.exports = async ({ page, shot, ev, log }) => {
  const crossing = async (name, to, press) => {
    const t0 = Date.now();
    await ev(press);
    await page.waitForFunction(() => !!window.__GAME_CROSSING, null, { timeout: 20000 });
    const start = await ev(() => { const c = window.__GAME_CROSSING, el = c.el; return { from: c.from, to: c.to, seconds: c.seconds, flat: c.flat, cap: el.querySelector('.cap b').textContent, ends: [...el.querySelectorAll('.ends span')].map((s) => s.textContent),
      running: window.__play.state.running, canvas: el.querySelector('canvas').width }; });
    // a screenshot of a 3D page takes seconds here and holds the page meanwhile: pictures only when asked for (SHOT=1)
    const shots = [], pics = [];
    for (const at of [1, 3, 5, 6.5, 8, 9.5]) {
      const wait = at * 1000 - (Date.now() - t0); if (wait > 0) await page.waitForTimeout(wait);
      shots.push(await ev(() => { const c = window.__GAME_CROSSING; return c ? { left: +c.left.toFixed(1), text: c.el.querySelector('small').textContent, bar: parseFloat(c.el.querySelector('.bar i').style.width), hash: location.hash } : null; }).catch(() => null));
      if (process.env.SHOT && (at === 1 || at === 6.5)) pics.push(shot(name + '-' + at).catch(() => {}));
    }
    await Promise.all(pics);
    await page.waitForFunction((k) => window.__GAME && window.__GAME.key === k && window.__READY === true && !!window.__play, to, { timeout: 240000, polling: 100 }).catch(() => {});
    const took = await ev(() => performance.timeOrigin).then((origin) => (origin - t0) / 1000);      // when the other world's page began to load
    const end = await ev(() => ({ key: window.__GAME && window.__GAME.key, hash: location.hash, crossing: !!window.__GAME_CROSSING, ship: !!window.__GAME_VOYAGE, sw: !!(window.__GAME_SWITCH && window.__GAME_SWITCH.sail) }));
    const seen = shots.filter(Boolean);      // the software card of the test may hold the page for a second or two: what was read must still go forward
    const r = { start, shots, took: +took.toFixed(1), end };
    r.ok = start.to === to && start.seconds >= 10 && start.seconds <= 15 && !start.flat && start.running === false && start.canvas > 0 && seen.length >= 4 && seen.every((s, i) => s.hash !== '#' + to && (!i || s.bar >= seen[i - 1].bar)) && seen[seen.length - 1].bar - seen[0].bar > 40
      && took >= 10 && took <= 15 && end.key === to && !end.crossing;
    log(name, r);
    return r;
  };
  const a = await crossing('switch', 'waha', () => { window.__GAME_SWITCH.open(); document.querySelector('#bwSwitch [data-go="waha"]').click(); });
  await page.waitForFunction(() => !!window.__GAME_VOYAGE, null, { timeout: 60000 }).catch(() => {});
  const b = await crossing('ship', 'dino', () => { window.__GAME_VOYAGE.open(); document.querySelector('#bwVoyage .isl[data-k="dino"]').click(); document.querySelector('#bwVoyage .go').click(); });
  if (!a.ok || !b.ok) throw new Error('crossing: ' + JSON.stringify({ a: a.ok, b: b.ok }));
};
