// «مدينتك الحقيقيّة» كلعبة: تمشي على رجولك (E تنزل من السيّارة وتركب)، خارطة صغيرة بالزاوية، عملات، ومهمّات نظيفة للعائلة:
//   🚕 تاكسي: راكب ينتظر على الشارع، توصله لمكانه قبل ما يخلص الوقت
//   📦 توصيل: طرد من مكان لمكان
//   🏁 تحدّي الوقت: خمس نقاط ورا بعض
//   🗺️ معالم المدينة: روح لأقرب معلم حقيقي (متحف، جامع، حديقة، برج…) وتعرف اسمه
// العملات للّعب بس (ما فيها فلوس حقيقيّة) وتنحفظ في الجهاز. (المالك ٢ ديسمبر: «استعين في فكرة اللعبة كاملة… غير مخلّه لي الاداب».)
//
//   const play = createPlay({ THREE, scene, camera, DRV, life, stream, net, groundAt, solid, say, T, placeName });   play.tick(dt)

export const REWARD = { taxi: 120, delivery: 90, race: 150, landmark: 60 };
export const MISSIONS = [
  { id: 'taxi', face: '🚕', ar: 'تاكسي', en: 'Taxi' },
  { id: 'delivery', face: '📦', ar: 'توصيل', en: 'Delivery' },
  { id: 'race', face: '🏁', ar: 'تحدّي الوقت', en: 'Time trial' },
  { id: 'landmark', face: '🗺️', ar: 'معالم المدينة', en: 'City landmarks' },
];
/** الوقت المسموح لمسافة (م) بالسيّارة: ٤٥ كم/س متوسّط + ٢٠ ثانية. */
export const allowFor = (m) => Math.round(m / 12.5 + 20);
/** الجائزة: كاملة لو وصلت بنصّ الوقت، وتقلّ لين النصّ لو وصلت آخره. */
export const prize = (base, used, allowed) => Math.round(base * Math.max(0.5, Math.min(1, 1.5 - used / allowed)));

export function createPlay({ THREE, scene, camera, DRV, life, stream, net, groundAt, solid, say, T }) {
  const st = { coins: 0, done: 0, mission: null, walker: null, walk: false };
  try { const v = JSON.parse(localStorage.getItem('city-play') || '{}'); st.coins = v.coins | 0; st.done = v.done | 0; } catch (e) { /* أوّل مرّة */ }
  const save = () => { try { localStorage.setItem('city-play', JSON.stringify({ coins: st.coins, done: st.done })); } catch (e) { /* ما ينحفظ */ } };

  // —— الواجهة
  const css = document.createElement('style');
  css.textContent = `#pmMap{position:fixed;bottom:110px;left:12px;z-index:3;width:190px;height:190px;border-radius:50%;border:3px solid rgba(255,255,255,.7);box-shadow:0 4px 18px rgba(0,0,0,.4);background:#d6c49a}
#pmHud{position:fixed;top:56px;left:50%;transform:translateX(-50%);z-index:3;display:flex;gap:8px;align-items:center;background:rgba(10,14,22,.78);color:#fff;border-radius:999px;padding:6px 14px;font:800 14px inherit;font-family:inherit}
#pmHud:empty{display:none}#pmCoins{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:3;background:rgba(10,14,22,.7);color:#ffd76a;border-radius:999px;padding:6px 14px;font:800 15px inherit;font-family:inherit}
#pmMenu{position:fixed;bottom:110px;left:212px;z-index:4;display:none;flex-direction:column;gap:6px;background:rgba(10,14,22,.9);border-radius:14px;padding:10px}#pmMenu.open{display:flex}
#pmMenu button{border:0;border-radius:10px;padding:9px 14px;font:700 14px inherit;font-family:inherit;cursor:pointer;background:rgba(255,255,255,.1);color:#fff;text-align:start}
#pmMenu button:hover{background:#f2a33a;color:#1a1206}#pmCard{position:fixed;top:30%;left:50%;transform:translate(-50%,-50%);z-index:6;background:rgba(10,14,22,.92);color:#fff;border-radius:18px;padding:18px 26px;text-align:center;font:700 18px/1.6 inherit;font-family:inherit;display:none;max-width:80vw}
#pmCard b{display:block;font-size:24px;color:#ffd76a}`;
  document.head.appendChild(css);
  const el = (tag, id) => { const e = document.createElement(tag); e.id = id; document.body.appendChild(e); return e; };
  const map = el('canvas', 'pmMap'); map.width = map.height = 380; const mg = map.getContext('2d');
  const hud = el('div', 'pmHud'), coinsEl = el('div', 'pmCoins'), menu = el('div', 'pmMenu'), card = el('div', 'pmCard');
  const drawCoins = () => { coinsEl.textContent = '🪙 ' + st.coins + ' · ' + T('مهمّات ', 'missions ') + st.done; };
  drawCoins();
  menu.innerHTML = MISSIONS.map((m) => '<button data-m="' + m.id + '">' + m.face + ' ' + T(m.ar, m.en) + ' <small style="opacity:.7">+' + REWARD[m.id] + '🪙</small></button>').join('') + '<button data-m="stop">✖ ' + T('ألغِ المهمّة', 'Cancel mission') + '</button>';
  menu.querySelectorAll('button').forEach((b) => (b.onclick = () => { menu.classList.remove('open'); if (b.dataset.m === 'stop') stop(T('ألغيت المهمّة', 'Mission cancelled')); else start(b.dataset.m); }));
  let cardT = 0;
  function showCard(title, text, sec = 4) { card.innerHTML = '<b>' + title + '</b>' + (text || ''); card.style.display = 'block'; clearTimeout(cardT); cardT = setTimeout(() => { card.style.display = 'none'; }, sec * 1000); }

  // —— الهدف: عمود ضوء على الأرض + علامة في الخارطة
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 300, 18, 1, true), new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 150; beam.visible = false; scene.add(beam);
  const ring = new THREE.Mesh(new THREE.RingGeometry(5, 6.2, 40), new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.15; ring.visible = false; scene.add(ring);
  function human(colour) {
    const g = new THREE.Group(), m = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.62, 4, 10), m(colour)); body.position.y = 1.15; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), m(0xc68642)); head.position.y = 1.78; g.add(head);
    const legs = []; for (const x of [-0.11, 0.11]) { const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.62, 4, 8), m(0x2b3440)); l.position.set(x, 0.45, 0); g.add(l); legs.push(l); }
    const arms = []; for (const x of [-0.32, 0.32]) { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.5, 4, 8), m(colour)); a.position.set(x, 1.15, 0); g.add(a); arms.push(a); }
    g.userData.legs = legs; g.userData.arms = arms; g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  const passenger = human(0x2b6cb0); passenger.visible = false; scene.add(passenger);

  // —— نقاط على الشوارع
  const pos = () => (st.walk && st.walker ? st.walker.position : DRV.car ? DRV.car.position : null);
  function roadPoint(from, dMin, dMax) {
    const c = []; for (const ln of life.state.lanes || []) for (const v of ln.line.v) { const d = Math.hypot(v.x - from.x, v.z - from.z); if (d >= dMin && d <= dMax) c.push(v); }
    return c.length ? c[Math.floor(Math.random() * c.length)] : null;
  }
  function target(x, z, label) { st.mission.tx = x; st.mission.tz = z; st.mission.label = label; beam.position.x = ring.position.x = x; beam.position.z = ring.position.z = z; beam.visible = ring.visible = true; }
  function start(id) {
    const p = pos(); if (!p) { say(T('نزّل سيّارتك أوّل («نزّل سيّارتك»)', 'Drop your car first')); setTimeout(() => say(''), 3000); return; }
    stop('');
    const m = st.mission = { id, step: 0, t0: performance.now(), allow: 0 };
    if (id === 'taxi' || id === 'delivery') {
      const a = roadPoint(p, 150, 500); if (!a) return fail();
      target(a.x, a.z, id === 'taxi' ? T('الراكب ينتظرك', 'Passenger waiting') : T('استلم الطرد', 'Pick up the parcel'));
      if (id === 'taxi') { passenger.position.set(a.x + 3, 0, a.z); passenger.visible = true; }
      showCard(MISSIONS.find((q) => q.id === id).face + ' ' + T(MISSIONS.find((q) => q.id === id).ar, MISSIONS.find((q) => q.id === id).en), T('روح للشعاع الأخضر', 'Go to the green beam'));
    } else if (id === 'race') {
      m.points = []; let from = p; for (let k = 0; k < 5; k++) { const q = roadPoint(from, 200, 450); if (!q) break; m.points.push(q); from = q; }
      if (m.points.length < 3) return fail();
      let dist = 0, prev = p; for (const q of m.points) { dist += Math.hypot(q.x - prev.x, q.z - prev.z); prev = q; }
      m.allow = allowFor(dist * 1.3); m.t0 = performance.now(); target(m.points[0].x, m.points[0].z, '1/' + m.points.length);
      showCard('🏁 ' + T('تحدّي الوقت', 'Time trial'), m.points.length + T(' نقاط — ', ' checkpoints — ') + m.allow + T(' ثانية', ' s'));
    } else if (id === 'landmark') {
      const L = stream.landmarks().filter((q) => !(st.seen || (st.seen = new Set())).has(q.n)).map((q) => ({ ...q, d: Math.hypot(q.x - p.x, q.z - p.z) })).filter((q) => q.d > 60).sort((a, b) => a.d - b.d);
      if (!L.length) { st.mission = null; say(T('ما لقيت معالم قريبة — جرّب بعد ما تمشي شوي', 'No landmarks nearby yet')); setTimeout(() => say(''), 3000); return; }
      m.place = L[0]; target(L[0].x, L[0].z, T(L[0].n, L[0].en)); m.allow = allowFor(L[0].d * 1.5);
      showCard('🗺️ ' + T('معالم المدينة', 'City landmarks'), T('روح لـ', 'Go to ') + '«' + T(L[0].n, L[0].en) + '»');
    }
  }
  function fail() { st.mission = null; say(T('ما لقيت شوارع حولك — سوق شوي وجرّب', 'No streets around — drive a bit and retry')); setTimeout(() => say(''), 3000); }
  function stop(msg) { st.mission = null; beam.visible = ring.visible = passenger.visible = false; hud.textContent = ''; if (msg) { say(msg); setTimeout(() => say(''), 2500); } }
  function reward(base, used, allowed, title) {
    const got = allowed ? prize(base, used, allowed) : base; st.coins += got; st.done++; save(); drawCoins();
    showCard(title, '+' + got + ' 🪙'); stop('');
  }
  function reached() {
    const m = st.mission, used = (performance.now() - m.t0) / 1000;
    if (m.id === 'taxi' || m.id === 'delivery') {
      if (m.step === 0) {
        const p = pos(), b = roadPoint(p, 600, 1500) || roadPoint(p, 300, 2000); if (!b) return fail();
        m.step = 1; m.t0 = performance.now(); m.allow = allowFor(Math.hypot(b.x - p.x, b.z - p.z) * 1.4); passenger.visible = false;
        target(b.x, b.z, m.id === 'taxi' ? T('وصّل الراكب', 'Drop the passenger') : T('سلّم الطرد', 'Deliver the parcel'));
        showCard(m.id === 'taxi' ? '🚕 ' + T('ركب الراكب!', 'Passenger in!') : '📦 ' + T('استلمت الطرد!', 'Got the parcel!'), m.allow + T(' ثانية للوصول', ' s to arrive'), 3);
      } else reward(REWARD[m.id], used, m.allow, m.id === 'taxi' ? '🚕 ' + T('وصّلته! شكرًا', 'Delivered! Thanks') : '📦 ' + T('سلّمت الطرد!', 'Parcel delivered!'));
    } else if (m.id === 'race') {
      m.step++;
      if (m.step >= m.points.length) reward(REWARD.race, used, m.allow, '🏁 ' + T('خلّصت التحدّي!', 'Trial complete!'));
      else target(m.points[m.step].x, m.points[m.step].z, (m.step + 1) + '/' + m.points.length);
    } else if (m.id === 'landmark') { st.seen.add(m.place.n); reward(REWARD.landmark, used, m.allow, '🗺️ ' + T(m.place.n, m.place.en)); }
  }

  // —— المشي على الرجول
  addEventListener('keydown', (e) => {
    if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.code === 'KeyE' && DRV.car) toggleWalk();
    if (e.code === 'KeyM') menu.classList.toggle('open');
  });
  function toggleWalk() {
    if (!st.walk) {
      if (Math.abs(DRV.speed) > 3) { say(T('وقّف السيّارة أوّل', 'Stop the car first')); setTimeout(() => say(''), 2000); return; }
      if (!st.walker) { st.walker = human(0xf2a33a); scene.add(st.walker); }
      const h = DRV.heading, c = DRV.car.position; st.walker.position.set(c.x + Math.cos(h) * 2.4, c.y, c.z - Math.sin(h) * 2.4); st.walker.rotation.y = h; st.walker.visible = true;
      st.walk = DRV.walk = true; DRV.speed = 0; say(T('تمشي — W/S قدّام وورا، A/D تلفّ، Shift تركض، E تركب', 'On foot — W/S move, A/D turn, Shift run, E get in')); setTimeout(() => say(''), 3500);
    } else {
      if (st.walker.position.distanceTo(DRV.car.position) > 7) { say(T('قرّب من سيّارتك عشان تركب', 'Get closer to your car')); setTimeout(() => say(''), 2000); return; }
      st.walk = DRV.walk = false; st.walker.visible = false;
    }
  }
  const ray = new THREE.Raycaster(), camGoal = new THREE.Vector3(), look = new THREE.Vector3(); let swing = 0;
  function walkTick(dt) {
    const w = st.walker, k = DRV.keys, has = (...c) => c.some((x) => k.has(x));
    const turn = (has('KeyA', 'ArrowLeft') ? 1 : 0) - (has('KeyD', 'ArrowRight') ? 1 : 0), fw = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 0.6 : 0);
    w.rotation.y += turn * dt * 2.4;
    const sp = fw * (has('ShiftLeft', 'ShiftRight') ? 6.5 : 2.6), fx = Math.sin(w.rotation.y), fz = Math.cos(w.rotation.y);
    if (sp) {
      ray.set(new THREE.Vector3(w.position.x, w.position.y + 1, w.position.z), new THREE.Vector3(fx * Math.sign(sp), 0, fz * Math.sign(sp))); ray.far = Math.abs(sp) * dt + 0.5;
      const hit = solid() ? ray.intersectObject(solid(), true)[0] : null;
      if (!hit) { w.position.x += fx * sp * dt; w.position.z += fz * sp * dt; const gy = groundAt(w.position.x, w.position.z, w.position.y + 3); if (gy != null) w.position.y = gy; }
    }
    swing += dt * Math.abs(sp) * 2.2; const a = sp ? Math.sin(swing) * 0.6 : 0;
    w.userData.legs[0].rotation.x = a; w.userData.legs[1].rotation.x = -a; w.userData.arms[0].rotation.x = -a; w.userData.arms[1].rotation.x = a;
    camGoal.set(w.position.x - fx * 6.5, w.position.y + 3, w.position.z - fz * 6.5); camera.position.lerp(camGoal, Math.min(1, dt * 5));
    look.set(w.position.x + fx * 4, w.position.y + 1.4, w.position.z + fz * 4); camera.lookAt(look);
  }

  // —— الخارطة الصغيرة: الشوارع حولك (٤٠٠ م)، أنت سهم، الهدف أخضر، ربعك بلون فريقهم
  let mapT = 0;
  function drawMap(p, h) {
    const R = 400, S = map.width / 2 / R, W = map.width;
    mg.save(); mg.clearRect(0, 0, W, W); mg.beginPath(); mg.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); mg.clip();
    mg.fillStyle = '#e4dccb'; mg.fillRect(0, 0, W, W);
    mg.translate(W / 2, W / 2); mg.rotate(h + Math.PI);          // اتّجاهك لفوق
    const P = (x, z) => [-(x - p.x) * S, -(z - p.z) * S];          // الغرب +x في المشهد ← يسار الخارطة لمّا تواجه الشمال
    mg.lineCap = 'round';
    for (const ln of life.state.lanes || []) { const v = ln.line.v; if (!v.length) continue; mg.strokeStyle = ln.sp > 15 ? '#f0b44a' : '#ffffff'; mg.lineWidth = ln.sp > 15 ? 9 : 6; mg.beginPath(); v.forEach((q, i) => { const [a, b] = P(q.x, q.z); if (i) mg.lineTo(a, b); else mg.moveTo(a, b); }); mg.stroke(); }
    if (st.mission && st.mission.tx != null) { const [a, b] = P(st.mission.tx, st.mission.tz), d = Math.hypot(a, b), lim = W / 2 - 14, k = d > lim ? lim / d : 1; mg.fillStyle = '#20b765'; mg.beginPath(); mg.arc(a * k, b * k, 11, 0, Math.PI * 2); mg.fill(); mg.strokeStyle = '#fff'; mg.lineWidth = 3; mg.stroke(); }
    if (net) for (const [, o] of net.others) { if (!o.p || !o.mesh.visible) continue; const [a, b] = P(o.p[0], o.p[2]); mg.fillStyle = o.team === 'b' ? '#3b82f6' : '#e5484d'; mg.beginPath(); mg.arc(a, b, 8, 0, Math.PI * 2); mg.fill(); }
    mg.restore();
    mg.fillStyle = '#f2a33a'; mg.strokeStyle = '#1a1206'; mg.lineWidth = 3; mg.beginPath(); mg.moveTo(W / 2, W / 2 - 16); mg.lineTo(W / 2 + 11, W / 2 + 12); mg.lineTo(W / 2, W / 2 + 6); mg.lineTo(W / 2 - 11, W / 2 + 12); mg.closePath(); mg.fill(); mg.stroke();
  }

  function tick(dt) {
    const p = pos(); map.style.display = p ? 'block' : 'none';
    if (st.walk && st.walker && DRV.car) walkTick(dt);
    if (p && (mapT -= dt) <= 0) { mapT = 0.1; drawMap(p, st.walk && st.walker ? st.walker.rotation.y : DRV.heading); }
    const m = st.mission;
    if (m && p) {
      const d = Math.hypot(m.tx - p.x, m.tz - p.z), used = (performance.now() - m.t0) / 1000, left = m.allow ? Math.ceil(m.allow - used) : null;
      hud.textContent = (MISSIONS.find((q) => q.id === m.id) || {}).face + ' ' + m.label + ' · ' + Math.round(d) + ' m' + (left != null ? ' · ⏱ ' + Math.max(0, left) : '');
      beam.material.opacity = 0.25 + 0.12 * Math.sin(performance.now() / 220); ring.rotation.z += dt;
      if (passenger.visible) passenger.rotation.y += dt * 0.5;
      if (d < (m.id === 'landmark' ? 45 : 10)) reached();
      else if (left != null && left < -10 && m.id !== 'landmark') stop(T('خلص الوقت — جرّب مرّة ثانية', 'Out of time — try again'));
    }
  }
  function exit() { if (st.walker) st.walker.visible = false; st.walk = DRV.walk = false; menu.classList.remove('open'); }
  return { tick, start, stop, toggleWalk, exit, openMenu: () => menu.classList.toggle('open'), state: st };
}
