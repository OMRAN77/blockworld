// The quests page opened while the map's picture is still being made: the page opens at once, and the map is drawn the moment
// the picture is ready.   node tools/probe.cjs --world dhalam --script tools/steps/map.cjs
module.exports = async ({ page, ev, log, shot }) => {
  const lit = () => ev(() => { const cv = document.querySelector('#bag .tmap canvas'); if (!cv) return null; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 60) n++; return +(n / (d.length / 4)).toFixed(2); });
  const first = await ev(() => { const a = window.__game.bag.adv; let n = 0; while (!a.mapOf() && n < 6000) { window.__play.tick(1); n++; } return { ready: !!a.mapOf(), worstStepMs: +a.mapWorst().toFixed(1) }; });
  await page.keyboard.press('Tab'); await page.waitForTimeout(400);
  const open = await ev(() => { const a = window.__game.bag.adv; a.mapRedo(); const t0 = performance.now(); document.querySelector('#bag [data-tab="quests"]').click(); return { ms: Math.round(performance.now() - t0), ready: !!a.mapOf() }; });
  const before = await lit();
  const ticks = await ev(() => { const a = window.__game.bag.adv; let n = 0; while (!a.mapOf() && n < 6000) { window.__play.tick(1); n++; } return n; });
  const after = await lit();
  await shot('map');
  const ok = first.ready && first.worstStepMs < 40 && open.ms < 30 && !open.ready && before === 0 && ticks > 0 && after > 0.9;
  log('map', { ok, first, open, before, ticks, after });
  if (!ok) throw new Error('map: ' + JSON.stringify({ first, open, before, ticks, after }));
};
