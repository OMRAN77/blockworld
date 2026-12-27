// The V key shows the player's own figure and V again goes back; H is the close blow and leaves the view alone. The keys are really pressed.
module.exports = async ({ page, shot, ev, log }) => {
  const look = () => ev(() => { const g = window.__game, p = g.play; p.tick(3); const f = g.bag.adv.me.group, c = g.camera.position; let hand = 0; g.camera.traverse((o) => { if (o !== g.camera && o.isMesh && o.layers.test(g.camera.layers) && o.visible) hand++; }); return { third: p.state.third, figure: f.visible, hand, away: +Math.hypot(c.x - p.state.pos.x, c.z - p.state.pos.z).toFixed(1) }; });
  await ev(() => { const s = window.__play.state; s.pitch = -0.12; window.__play.tick(3); });
  log('first', await look());
  await page.keyboard.press('KeyV'); log('V', await look()); await shot('v1');
  await page.keyboard.down('KeyW'); await ev(() => window.__play.tick(25)); await page.keyboard.up('KeyW'); await shot('v2-walk');
  await page.keyboard.press('KeyH'); log('H', await look());
  await page.keyboard.press('KeyV'); log('V again', await look());
};
