// The crystal guns (the owner's list, 30 November): with مسدس الضوء or الرشّاش البلّوري in the hand the left button fires
// beams of light (held down, the rifle keeps firing), the right button closes the view in to aim, R puts fresh energy cells
// in, G (or E) throws a crystal grenade, V (or a side button of the mouse) is a close blow; the wheel and 1 … 9 change
// what is in the hand. They strike creatures only: never another player, never a befriended or ridden one. In a shared
// game the blow goes to whoever moves the creatures (life.hurtEntity). On a touch screen the dig button fires and the
// build button aims; while a gun is in the hand three buttons appear: تعبئة، قنبلة، ضربة.
//
//   const blaster = createBlaster({ play, kit, world });      (the bag makes it)

import * as THREE from 'three';
import { K, kitItem } from './kit.js';
import { EMPTY } from './play.js';
import { GUNS, MELEE, NADE, AIM, GIFT, LOADOUT_KEY, reloadOf, canHit, blastAt, spreadOf, rayHit, rayHitAll, takeFrom, countIn } from './blaster-rules.js';

export function createBlaster({ play, kit, world: worldKey }) {
  const st = play.state, scene = kit.scene, w = kit.world, camera = play.camera, P = play.tuning;
  const life = () => (window.__GAME_LIFE && window.__GAME_LIFE.life) || null;
  const creative = () => !!(window.__GAME_RULES && window.__GAME_RULES.creative);
  const held = () => st.slots[st.sel];
  const gunOf = (s) => (s && s.gun && GUNS[s.gun]) || null;
  const lists = () => [st.slots, st.pack];
  const tidy = () => { for (let i = 0; i < st.slots.length; i++) if (!st.slots[i]) st.slots[i] = EMPTY; play.changed(); };
  const take = (id, n) => { const got = takeFrom(lists(), id, n); if (got) tidy(); return got; };
  const sound = () => play.sound;
  const touch = () => !!document.querySelector('[data-act="dig"]') && !!document.querySelector('[data-act="dig"]').offsetParent;

  // ------------------------------------------------------------------ what is drawn: beams, sparks, grenades, bursts
  const beamGeo = new THREE.BoxGeometry(1, 1, 1); beamGeo.translate(0, 0, -0.5);
  const beams = [], sparks = [], nades = [], bursts = [];
  const glowMat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparkGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12), nadeGeo = new THREE.OctahedronGeometry(0.16), burstGeo = new THREE.SphereGeometry(1, 20, 14), rocketGeo = new THREE.BoxGeometry(0.14, 0.14, 0.5);
  const _v3 = new THREE.Vector3();
  const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
  function lookDir(out) { const cp = Math.cos(st.pitch); return out.set(-Math.sin(st.yaw) * cp, Math.sin(st.pitch), -Math.cos(st.yaw) * cp); }
  function eye(out) { return out.set(st.pos.x, st.pos.y + P.eye - (st.crouch || 0) * 0.5, st.pos.z); }
  function beam(from, to, color, thick = 0.035) {
    const m = new THREE.Mesh(beamGeo, glowMat(color, 0.9)); m.frustumCulled = false;
    const len = from.distanceTo(to); m.position.copy(from); m.lookAt(to); m.scale.set(thick, thick, len);
    scene.add(m); beams.push({ m, t: 0.07 });
  }
  function spark(at, color, n = 5) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(sparkGeo, glowMat(color)); m.position.copy(at); scene.add(m);
      sparks.push({ m, v: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(5), t: 0.3 });
    }
  }
  /** How far along the ray the first solid block is (or `range`). */
  function blockAt(o, d, range) {
    for (let t = 0.2; t < range; t += 0.12) {
      const id = w.get(Math.floor(o.x + d.x * t), Math.floor(o.y + d.y * t), Math.floor(o.z + d.z * t));
      if (id && play.isSolid(id)) return t;
    }
    return range;
  }

  // ------------------------------------------------------------------ the screen: ammunition, the scope, a hit
  const css = document.createElement('style');
  css.textContent = `#bwGun{position:fixed;z-index:16;right:max(18px,env(safe-area-inset-right));bottom:118px;pointer-events:none;font:700 15px/1.2 system-ui,sans-serif;color:#fff;text-align:right;text-shadow:0 1px 3px #000;direction:rtl}
#bwGun[hidden],#bwGunBtns[hidden]{display:none}#bwGun b{font-size:30px;letter-spacing:1px}#bwGun b i{font-style:normal;font-size:18px;opacity:.75}#bwGun .rl{display:block;height:4px;margin-top:4px;border-radius:2px;background:rgba(255,255,255,.25);overflow:hidden}#bwGun .rl i{display:block;height:100%;width:0;background:#7fe6f5}
#bwGun small{display:block;font-size:12px;opacity:.85}#bwScope{position:fixed;inset:0;z-index:15;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 50%,transparent 0,transparent 26vmin,rgba(0,0,0,.55) 27vmin,rgba(0,0,0,.82) 60vmin)}
#bwScope::before{content:'';position:absolute;left:50%;top:50%;width:52vmin;height:52vmin;transform:translate(-50%,-50%);border:2px solid rgba(160,240,255,.55);border-radius:50%}#bwScope::after{content:'';position:absolute;left:50%;top:50%;width:6px;height:6px;transform:translate(-50%,-50%);border-radius:50%;background:#7fe6f5;box-shadow:0 0 6px #7fe6f5}
#bwHit{position:fixed;left:50%;top:50%;z-index:17;width:22px;height:22px;transform:translate(-50%,-50%) rotate(45deg);pointer-events:none;opacity:0;background:linear-gradient(#fff,#fff) center/2px 100% no-repeat,linear-gradient(#fff,#fff) center/100% 2px no-repeat;-webkit-mask:radial-gradient(circle,transparent 4px,#000 5px);mask:radial-gradient(circle,transparent 4px,#000 5px)}
#bwGunBtns{position:fixed;z-index:30;display:flex;flex-direction:column;gap:8px}#bwGunBtns button{width:64px;height:44px;padding:0;border-radius:12px;border:2px solid rgba(255,255,255,.7);background:rgba(10,14,20,.62);color:#fff;font:700 14px/1 system-ui,sans-serif;touch-action:none}#bwGunBtns button.down{background:rgba(255,255,255,.35)}`;
  document.head.appendChild(css);
  const hud = document.createElement('div'); hud.id = 'bwGun'; hud.hidden = true; hud.innerHTML = '<small class="nm"></small><b class="am"></b><small class="cl"></small><span class="rl"><i></i></span>';
  const scope = document.createElement('div'); scope.id = 'bwScope';
  const hit = document.createElement('div'); hit.id = 'bwHit';
  document.body.append(scope, hud, hit);
  let hitT = 0;
  const showHit = () => { hitT = 0.18; };
  // touch: reload, grenade, blow, beside the dig button, only while a gun is in the hand
  const btns = document.createElement('div'); btns.id = 'bwGunBtns'; btns.hidden = true;
  for (const [a, t] of [['reload', 'تعبئة'], ['throw', 'قنبلة'], ['melee', 'ضربة']]) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.gun = a; b.textContent = t;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); play.fire(a); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => b.classList.remove('down'));
    btns.appendChild(b);
  }
  document.body.appendChild(btns);
  function seatButtons() {
    const dig = document.querySelector('[data-act="dig"]'); if (!dig) return;
    const r = dig.getBoundingClientRect(), h = 3 * 44 + 16;
    btns.style.left = Math.max(4, r.left - 64 - 14) + 'px';
    btns.style.top = Math.max(60, Math.min(innerHeight - h - 8, r.top + r.height / 2 - h / 2 - 30)) + 'px';
    // on a touch screen the count stands above these buttons, clear of «بناء» and «حفر»
    hud.style.right = 'auto'; hud.style.bottom = 'auto'; hud.style.textAlign = 'center';
    hud.style.left = (parseFloat(btns.style.left) - 18) + 'px'; hud.style.width = '100px'; hud.style.top = Math.max(4, parseFloat(btns.style.top) - 66) + 'px';
  }
  window.addEventListener('resize', () => { if (!btns.hidden) seatButtons(); });

  // ------------------------------------------------------------------ aiming
  let aimK = 0, fov0 = null, mouse0 = P.mouse, look0 = P.touchLook;
  st.aiming = false;
  const setAim = (on) => { st.aiming = !!on; };
  play.onUseFirst((h, how) => {
    if (how === 'use' || st.modal || !gunOf(held())) return false;          // F still rides and opens doors
    if (reloadT > 0) return true;
    setAim(!st.aiming); if (sound()) sound().ui();
    return true;
  });

  // ------------------------------------------------------------------ firing, reloading, the blow, the grenade
  let reloadFull = 1.3;
  let cool = 0, reloadT = 0, kick = 0, swing = 0, meleeCool = 0, lastTrig = false, emptyNote = 0;
  const _b = new THREE.Vector3();
  function shoot(s, g) {
    s.mag--; cool = g.rate; kick = 1;
    eye(_o); lookDir(_b);
    const moving = Math.hypot(st.vel.x, st.vel.z) > 1, sp = spreadOf(g, aimK, (st.crouch || 0) > 0.5, moving);
    _r.set(Math.cos(st.yaw), 0, -Math.sin(st.yaw)); _u.crossVectors(_r, _b);
    // the beam leaves the gun's muzzle (lower right, or the middle when aiming)
    const from = _o.clone().addScaledVector(_b, 0.55).addScaledVector(_r, 0.22 * (1 - aimK)).add(new THREE.Vector3(0, -0.16 + 0.06 * aimK, 0));
    st.shots = (st.shots || 0) + 1;
    if (g.proj) {                                                  // a rocket or a grenade: it flies, then bursts
      const rocket = g.proj === 'rocket';
      const m = new THREE.Mesh(rocket ? rocketGeo : nadeGeo, new THREE.MeshStandardMaterial({ color: g.color, emissive: g.color, emissiveIntensity: 0.9, roughness: 0.3 }));
      const v = _b.clone().multiplyScalar(rocket ? 42 : 21); if (!rocket) v.y += 3;
      m.position.copy(from); if (rocket) m.lookAt(from.clone().add(_b)); scene.add(m);
      nades.push({ m, p: from.clone(), v, t: rocket ? 3 : 1.5, rocket, blast: { r: g.blast || NADE.radius, dmg: g.dmg } });
      if (sound()) sound().swing();
      play.changed(); return;
    }
    const l = life(); let any = false;
    for (let k = 0; k < (g.pellets || 1); k++) {
      _d.copy(_b).addScaledVector(_r, (Math.random() - 0.5) * 2 * sp).addScaledVector(_u, (Math.random() - 0.5) * 2 * sp).normalize();
      const wall = blockAt(_o, _d, g.range);
      const hits = !l ? [] : g.pierce ? rayHitAll(_o, _d, l.ents, wall) : [rayHit(_o, _d, l.ents, wall)].filter(Boolean);
      const t = g.pierce || !hits.length ? wall : hits[0].t;
      _e.copy(_o).addScaledVector(_d, t);
      beam(from, _e, g.color, g.pierce ? 0.09 : g.pellets ? 0.02 : 0.035);
      for (const hit1 of hits) { l.hurtEntity(hit1.e, g.dmg); if (g.push && !hit1.e.k.still && !(l.share && l.share.mode === 'guest')) { hit1.e.x += _d.x * g.push; hit1.e.z += _d.z * g.push; } any = true; }
      if (hits.length) spark(g.pierce ? _v3.copy(_o).addScaledVector(_d, hits[0].t) : _e, 0xffffff, g.pellets ? 2 : 6);
      else if (t < g.range) spark(_e, g.color, g.pellets ? 2 : 4);
    }
    if (any) { showHit(); st.shotsHit = (st.shotsHit || 0) + 1; }
    if (g.breaks && play.breakHit) {                               // the block-breaker: the block it is pointed at comes away, as if dug
      for (let t = 0.3; t < g.breaks; t += 0.1) {
        const x = Math.floor(_o.x + _b.x * t), y = Math.floor(_o.y + _b.y * t), z = Math.floor(_o.z + _b.z * t), id = w.get(x, y, z);
        if (id && play.isSolid(id)) { play.breakHit({ x, y, z, id, nx: 0, ny: 1, nz: 0 }); break; }
      }
    }
    if (sound()) sound().zap(g.auto);
    play.changed();
  }
  function startReload(s, g) {
    if (reloadT > 0 || s.mag >= g.mag) return;
    if (!creative() && countIn(lists(), K.CELLS) <= 0) { play.notice('ما عندك خلايا طاقة. اصنعها عند الطاولة من زجاج وحجر.', false, 2600); return; }
    reloadT = reloadFull = reloadOf(g); setAim(false);
    if (sound()) sound().clip();
  }
  function finishReload(s, g) {
    const need = g.mag - s.mag, got = creative() ? need : take(K.CELLS, need);
    s.mag += got; play.changed();
  }
  function melee() {
    if (meleeCool > 0 || st.modal || !st.running) return;
    meleeCool = MELEE.cool; swing = 1;
    if (sound()) sound().swing();
    const l = life(); if (!l) return;
    eye(_o); lookDir(_d);
    let best = null, bd = MELEE.reach;
    for (const e of l.ents) {
      if (!canHit(e)) continue;
      _e.set(e.x, e.y + (e.lift || 0) + e.k.height * 0.5, e.z).sub(_o);
      const d = Math.max(0, _e.length() - e.k.radius);
      if (d > bd || _e.normalize().dot(_d) < MELEE.cone) continue;
      best = e; bd = d;
    }
    if (best) { l.hurtEntity(best, MELEE.dmg); showHit(); if (sound()) sound().dig(); }
  }
  function throwNade() {
    if (st.modal || !st.running) return;
    if (!creative() && !take(K.GRENADE, 1)) { play.notice('ما عندك قنابل بلّورية. اصنعها عند الطاولة من زجاج وحجر وفحم.', false, 2600); return; }
    eye(_o); lookDir(_d);
    const m = new THREE.Mesh(nadeGeo, new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x4fc8ff, emissiveIntensity: 0.9, roughness: 0.3 }));
    const p = _o.clone().addScaledVector(_d, 0.6), v = _d.clone().multiplyScalar(NADE.speed).add(new THREE.Vector3(st.vel.x * 0.5, 3, st.vel.z * 0.5));
    m.position.copy(p); scene.add(m); nades.push({ m, p, v, t: NADE.fuse });
    if (sound()) sound().swing();
  }
  function burst(p, blast) {
    const R = (blast && blast.r) || NADE.radius, D = (blast && blast.dmg) || NADE.dmg;
    const m = new THREE.Mesh(burstGeo, glowMat(0xaef4ff, 0.8)); m.position.copy(p); m.scale.setScalar(0.3); scene.add(m); bursts.push({ m, t: 0, r: R });
    spark(p, 0x9fe8ff, 14); spark(p, 0xffffff, 6);
    if (sound()) sound().boom();
    const l = life();
    if (l) for (const e of l.ents) {
      if (!canHit(e)) continue;
      const d = Math.hypot(e.x - p.x, e.y + (e.lift || 0) + e.k.height * 0.5 - p.y, e.z - p.z), pow = blastAt(d, R, D);
      if (pow > 0) { l.hurtEntity(e, pow); showHit(); }
    }
    const near = Math.hypot(st.pos.x - p.x, st.pos.y - p.y, st.pos.z - p.z);
    shake = Math.max(shake, 1 - near / 12);
  }
  let shake = 0;
  play.onAction((a) => {
    if (a === 'melee') { melee(); return; }
    if (a === 'throw') { throwNade(); return; }
    if (a === 'reload') { const s = held(), g = gunOf(s); if (g && !st.modal) startReload(s, g); }
  });

  // ------------------------------------------------------------------ every frame
  let gifted = false, playedT = 0, loaded = false;
  let lastGun = '';
  const giftKey = 'bw-guns-' + (worldKey || 'world');
  play.onTick((s0, dt) => {
    // once in each world, a few seconds in (after the save has been read): the pistol and something to fire
    if (!gifted && st.running && !st.modal && (playedT += dt) > 3) {
      gifted = true;
      let had = false; try { had = !!window.localStorage.getItem(giftKey); window.localStorage.setItem(giftKey, '1'); } catch (e) { had = true; /* storage closed: no gift, every load would give it again */ }
      if (!had && !lists().some((l) => l.some((q) => q && q.gun))) {
        play.give(kitItem(K.PISTOL, 1)); play.give(kitItem(K.CELLS, GIFT.cells)); play.give(kitItem(K.GRENADE, GIFT.grenades));
        play.notice(touch() ? 'هدية: «مسدس الضوء». زر الحفر يطلق، زر البناء يقرّب، وتحت: تعبئة وقنبلة وضربة.' : 'هدية: «مسدس الضوء». الزر الأيسر يطلق، الأيمن يقرّب، R يعبّي، G قنبلة، V ضربة قريبة.', false, 6500);
      }
    }
    if (gifted && !loaded && st.running && !st.modal) {
      loaded = true;
      let want = ''; try { want = window.localStorage.getItem(LOADOUT_KEY) || ''; } catch (e) { want = ''; /* storage closed: nothing was taken */ }
      const G = GUNS[want];
      if (G && !lists().some((l) => l.some((q) => q && q.gun === want))) {
        play.give(kitItem(G.id, 1));
        if (!creative() && countIn(lists(), K.CELLS) <= 0) play.give(kitItem(K.CELLS, GIFT.cells));
        play.notice('سلاحك من الترسانة: «' + G.name + '».', false, 3600);
      }
    }
    const s = held(), g = gunOf(s);
    if ((s && s.gun || '') !== lastGun) { lastGun = (s && s.gun) || ''; cool = Math.min(cool, 0.3); reloadT = 0; setAim(false); }      // another gun in the hand: a short draw, not the last one's wait
    st.armed = !!g && !st.modal;
    if (g && s.mag == null) s.mag = g.mag;                         // a new gun comes full
    cool -= dt; meleeCool -= dt; kick = Math.max(0, kick - dt * 9); swing = Math.max(0, swing - dt * 4); hitT -= dt;
    if (!g) { reloadT = 0; setAim(false); }
    if (reloadT > 0 && (reloadT -= dt) <= 0) { reloadT = 0; if (g) finishReload(s, g); }
    if (play.input.sprint && st.aiming && (play.input.fx || play.input.fz)) setAim(false);
    if (st.modal) setAim(false);
    // the trigger: the left button (or the dig button); a pistol fires once a press, the rifle while it is held
    const trig = !!g && play.input.dig && !st.modal && st.running, pressed = trig && !lastTrig;
    lastTrig = trig;
    if (trig && reloadT <= 0 && cool <= 0 && (g.auto || pressed)) {
      if (s.mag > 0) shoot(s, g);
      else if (pressed || (emptyNote -= dt) <= 0) { emptyNote = 1.5; startReload(s, g); }
    }
    // aiming: the view closes in, turning slows
    aimK += ((st.aiming ? 1 : 0) - aimK) * Math.min(1, dt * 12);
    if (aimK < 0.002 && !st.aiming) aimK = 0;
    const spy = window.__GAME_GEAR && window.__GAME_GEAR.zoom;
    if (!spy) {
      if (aimK > 0) { if (fov0 == null) { fov0 = camera.fov; mouse0 = P.mouse; look0 = P.touchLook; } camera.fov = fov0 * (1 - ((g && g.zoom) || AIM.zoom) * aimK); camera.updateProjectionMatrix(); P.mouse = mouse0 * (1 - AIM.look * aimK); P.touchLook = look0 * (1 - AIM.look * aimK); }
      else if (fov0 != null) { camera.fov = fov0; camera.updateProjectionMatrix(); P.mouse = mouse0; P.touchLook = look0; fov0 = null; }
    }
    if (shake > 0) { st.pitch += (Math.random() - 0.5) * shake * 0.03; st.yaw += (Math.random() - 0.5) * shake * 0.03; shake = Math.max(0, shake - dt * 2.5); }
    if (window.__GAME_HELD) window.__GAME_HELD.pose(aimK, kick, swing);
    // the screen
    scope.style.opacity = aimK > 0.05 ? String(Math.min(1, aimK * 1.2)) : '0';
    hit.style.opacity = hitT > 0 ? '1' : '0';
    hud.hidden = !g || st.modal;
    if (g && !st.modal) {
      hud.querySelector('.nm').textContent = s.name;
      hud.querySelector('.am').innerHTML = s.mag + ' <i>/ ' + (creative() ? '∞' : countIn(lists(), K.CELLS)) + '</i>';
      const left = creative() ? '∞' : countIn(lists(), K.GRENADE);
      hud.querySelector('.cl').textContent = reloadT > 0 ? 'جاري التعبئة…' : s.mag === 0 ? 'فاضي: ' + 'R للتعبئة' : 'قنابل: ' + left;
      hud.querySelector('.rl i').style.width = reloadT > 0 ? Math.round(100 * (1 - reloadT / reloadFull)) + '%' : '0%';
    }
    const showBtns = !!g && !st.modal && touch();
    if (showBtns && btns.hidden) { btns.hidden = false; seatButtons(); } else if (!showBtns) btns.hidden = true;
    // what flies
    for (let i = beams.length - 1; i >= 0; i--) { const b = beams[i]; if ((b.t -= dt) <= 0) { scene.remove(b.m); b.m.material.dispose(); beams.splice(i, 1); } else b.m.material.opacity = b.t / 0.07; }
    for (let i = sparks.length - 1; i >= 0; i--) { const q = sparks[i]; if ((q.t -= dt) <= 0) { scene.remove(q.m); q.m.material.dispose(); sparks.splice(i, 1); continue; } q.v.y -= 12 * dt; q.m.position.addScaledVector(q.v, dt); q.m.material.opacity = q.t / 0.3; }
    for (let i = bursts.length - 1; i >= 0; i--) { const b = bursts[i]; b.t += dt; const k = b.t / 0.35; if (k >= 1) { scene.remove(b.m); b.m.material.dispose(); bursts.splice(i, 1); continue; } b.m.scale.setScalar(0.3 + (b.r || NADE.radius) * k); b.m.material.opacity = 0.8 * (1 - k); }
    for (let i = nades.length - 1; i >= 0; i--) {
      const n = nades[i];
      if (!n.rocket) n.v.y -= NADE.gravity * dt;
      let met = false;
      for (const ax of ['x', 'y', 'z']) {
        const was = n.p[ax]; n.p[ax] += n.v[ax] * dt;
        const id = w.get(Math.floor(n.p.x), Math.floor(n.p.y), Math.floor(n.p.z));
        if (id && play.isSolid(id)) { n.p[ax] = was; n.v[ax] *= -0.35; if (ax === 'y') { n.v.x *= 0.7; n.v.z *= 0.7; } if (n.rocket) met = true; }
      }
      n.m.position.copy(n.p); n.m.rotation.x += dt * 8; n.m.rotation.y += dt * 6;
      if (n.blast) { const l2 = life(); if (l2 && l2.ents.some((e) => canHit(e) && Math.hypot(e.x - n.p.x, e.y + e.k.height * 0.5 - n.p.y, e.z - n.p.z) < e.k.radius + 0.5)) met = true; }      // fired from a launcher: it bursts on a creature
      if ((n.t -= dt) <= 0 || n.p.y < 0 || met) { scene.remove(n.m); n.m.material.dispose(); nades.splice(i, 1); burst(n.p, n.blast); }
    }
  });

  const api = { get aiming() { return st.aiming; }, get aim() { return aimK; }, get reloading() { return reloadT > 0; }, melee, throwNade, gunOf };
  window.__GAME_BLASTER = api;
  return api;
}
