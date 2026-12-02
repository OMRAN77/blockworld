// «مدينتك الحقيقيّة» مع ربعك: غرفة بكود أربع أرقام (نفس وسيط الغرف api/play-room.js، عالم 'city')، صاحب الغرفة يدخّل اللي يبيه،
// فريقان (الصقر 🔴 والموج 🔵)، كل واحد يشوف سيّارات الباقين بأسمائهم في نفس المدينة، كتابة قصيرة نظيفة ووجوه، وسباق نقاط للفرق:
// صاحب الغرفة يطلق نقطة على شارع، وأوّل واحد يوصلها ياخذ نقطة لفريقه. اللعب يمرّ بين المتصفّحات مباشرة (WebRTC)، والموقع يعرّف بس.
// (المالك ٢ ديسمبر: «الي اريده يكون فيها تواصل يعني تيم يلعبون فيها» — وبلا شي مخلّ.)
//
//   const net = createCityNet({ THREE, scene, me: () => ({ c, p, h, v }), lanes: () => [...], say, T });   net.tick(dt)   net.open()

const API = '../api/play-room', RTC = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }, MAX = 8;
export const TEAMS = { r: { ar: 'الصقر', en: 'Falcons', col: 0xe5484d, css: '#e5484d', face: '🔴' }, b: { ar: 'الموج', en: 'Waves', col: 0x3b82f6, css: '#3b82f6', face: '🔵' } };
export const EMOTES = ['👋', '😂', '👍', '🎉', '😮', '🏁', '🚗', '❤️'];
// كلمات ما تنكتب في الغرفة (اللعبة للعائلة): تنستبدل بنجوم. القائمة قصيرة عمدًا وتنزاد.
const BAD = new Set(['كلب', 'حمار', 'غبي', 'تافه', 'خرا', 'كس', 'زب', 'شرموط', 'شرموطة', 'قحبة', 'قحبه', 'نيك', 'منيوك', 'fuck', 'shit', 'bitch', 'dick', 'sex', 'porn']);
/** سطر كما ينعرض: نصّ بس، بلا رموز تحكّم، ٨٠ حرف، والكلمات الممنوعة (كلمة كاملة، مع «ال» والتكرار) نجوم. */
export function cleanLine(v) {
  const s = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return s.split(/([\s.,!?؟،:;"'()\-]+)/).map((w) => { const k = w.toLowerCase().replace(/^(ال|يا)/, '').replace(/(.)\1+/g, '$1'); return BAD.has(k) || BAD.has(w.toLowerCase()) ? '*'.repeat(w.length) : w; }).join('');
}
export const cleanName = (v) => cleanLine(v).replace(/\*/g, '').slice(0, 16) || 'لاعب';

export function createCityNet({ THREE, scene, me, lanes, say, T }) {
  let role = '', code = '', key = '', myId = '', myName = '', myTeam = 'r', pollT = 0, busy = '', error = '';
  const peers = new Map();          // id -> { pc, dc, name }
  const others = new Map();         // id -> { name, team, c, p, h, v, mesh, at }
  const asks = [];                  // طلبات الدخول عند صاحب الغرفة
  const score = { r: 0, b: 0 }; let goal = null;          // { x, z, until } سباق النقاط
  const root = new THREE.Group(); root.name = 'net-players'; scene.add(root);

  // —— الواجهة
  const css = document.createElement('style');
  css.textContent = `#cnBtn{position:fixed;top:12px;inset-inline-end:12px;z-index:4;border:1px solid rgba(255,255,255,.25);background:rgba(10,14,22,.78);color:#fff;border-radius:999px;padding:8px 14px;font:800 14px inherit;font-family:inherit;cursor:pointer}
#cnPanel{position:fixed;top:56px;inset-inline-end:12px;z-index:5;width:min(360px,calc(100vw - 24px));background:rgba(10,14,22,.92);border:1px solid rgba(255,255,255,.16);border-radius:16px;padding:14px;color:#eef;display:none;font-size:14px}
#cnPanel.open{display:block}#cnPanel h3{margin:0 0 8px;font-size:16px}#cnPanel .code{font:800 40px ui-monospace,monospace;letter-spacing:8px;text-align:center;direction:ltr;color:#f2c27a}
#cnPanel button{border:0;border-radius:10px;padding:8px 12px;margin:3px;font:700 14px inherit;font-family:inherit;cursor:pointer;background:#f2a33a;color:#1a1206}#cnPanel button.soft{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.3)}
#cnPanel input{box-sizing:border-box;width:100%;margin:4px 0;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;font:inherit;text-align:center}
#cnPanel .row{display:flex;gap:6px;align-items:center;justify-content:space-between;margin:3px 0}#cnPanel .err{color:#ff8a80}#cnPanel .muted{opacity:.7;font-size:12px}
#cnScore{position:fixed;top:54px;left:50%;transform:translateX(-50%);z-index:4;display:none;gap:10px;background:rgba(10,14,22,.78);border-radius:999px;padding:6px 14px;color:#fff;font:800 15px ui-monospace,monospace}
#cnChat{position:fixed;bottom:318px;left:12px;z-index:3;width:min(340px,calc(100vw - 24px));display:flex;flex-direction:column;gap:3px;pointer-events:none}
#cnChat div{align-self:flex-start;background:rgba(8,11,16,.7);color:#fff;border-radius:9px;padding:3px 10px;font:600 13px/1.5 inherit;font-family:inherit;transition:opacity .8s}#cnChat div.old{opacity:0}
#cnSay{position:fixed;bottom:318px;left:12px;z-index:4;width:min(340px,calc(100vw - 24px));display:none}#cnSay.open{display:flex;gap:4px}#cnSay input{flex:1;padding:8px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,14,22,.85);color:#fff;font:inherit}
#cnSay button{border:0;background:rgba(255,255,255,.12);border-radius:999px;font-size:16px;cursor:pointer;padding:0 6px}`;
  document.head.appendChild(css);
  const el = (tag, id, html) => { const e = document.createElement(tag); if (id) e.id = id; if (html != null) e.innerHTML = html; document.body.appendChild(e); return e; };
  const btn = el('button', 'cnBtn'); btn.type = 'button'; btn.textContent = '👥 ' + T('العب مع ربعك', 'Play with friends');
  const panel = el('div', 'cnPanel'), scoreEl = el('div', 'cnScore'), chatEl = el('div', 'cnChat'), sayEl = el('div', 'cnSay');
  sayEl.innerHTML = '<input maxlength="80">' + EMOTES.map((e) => '<button type="button">' + e + '</button>').join('');
  const sayIn = sayEl.querySelector('input');
  try { myName = cleanName(localStorage.getItem('bw-name') || ''); } catch (e) { myName = 'لاعب'; }
  btn.onclick = () => { panel.classList.toggle('open'); draw(); };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function draw() {
    if (!panel.classList.contains('open')) return;
    const team = (t) => '<span style="color:' + TEAMS[t].css + '">' + TEAMS[t].face + ' ' + T(TEAMS[t].ar, TEAMS[t].en) + '</span>';
    let h = '<h3>👥 ' + T('العب مع ربعك', 'Play with friends') + '</h3>';
    if (busy) h += '<p>' + esc(busy) + '</p>';
    if (error) h += '<p class="err">' + esc(error) + '</p>';
    if (!role) {
      h += '<input id="cnName" placeholder="' + T('اسمك', 'Your name') + '" value="' + esc(myName) + '">';
      h += '<div class="row"><span>' + T('فريقك:', 'Team:') + '</span><span><button class="' + (myTeam === 'r' ? '' : 'soft') + '" data-team="r">' + team('r') + '</button><button class="' + (myTeam === 'b' ? '' : 'soft') + '" data-team="b">' + team('b') + '</button></span></div>';
      h += '<button id="cnHost">' + T('افتح غرفة', 'Open a room') + '</button>';
      h += '<input id="cnCode" inputmode="numeric" maxlength="4" placeholder="' + T('كود الغرفة (٤ أرقام)', 'Room code (4 digits)') + '"><button id="cnJoin" class="soft">' + T('ادخل', 'Join') + '</button>';
      h += '<p class="muted">' + T('تلعبون في نفس المدينة وتشوفون سيّارات بعض. الكلام القصير بس، وصاحب الغرفة يدخّل اللي يبيه.', 'Same city, see each other’s cars. Short lines only; the host lets people in.') + '</p>';
    } else {
      if (role === 'host') h += '<div class="code">' + esc(code) + '</div><p class="muted" style="text-align:center">' + T('عطه ربعك يدخلون فيه', 'Give this to your friends') + '</p>';
      for (const a of asks) h += '<div class="row"><span>' + esc(cleanName(a.name)) + ' ' + T('يبي يدخل', 'wants in') + '</span><span><button data-admit="' + a.id + '">' + T('دخّله', 'Let in') + '</button><button class="soft" data-deny="' + a.id + '">' + T('لا', 'No') + '</button></span></div>';
      h += '<div class="row"><b>' + esc(myName) + '</b>' + team(myTeam) + '</div>';
      for (const [, o] of others) h += '<div class="row"><span>' + esc(o.name) + '</span>' + team(o.team) + '</div>';
      if (role === 'host') h += '<button id="cnRace">🏁 ' + T('سباق نقاط للفرق', 'Team checkpoint race') + '</button>';
      h += '<button id="cnTalk" class="soft">💬 ' + T('اكتب (T)', 'Chat (T)') + '</button><button id="cnLeave" class="soft">' + T('اطلع من الغرفة', 'Leave') + '</button>';
    }
    panel.innerHTML = h;
    panel.querySelectorAll('[data-team]').forEach((b) => (b.onclick = () => { myTeam = b.dataset.team; draw(); }));
    const q = (id) => panel.querySelector('#' + id);
    if (q('cnName')) q('cnName').oninput = (e) => { myName = cleanName(e.target.value); try { localStorage.setItem('bw-name', myName); } catch (err) { /* ما ينحفظ */ } };
    if (q('cnHost')) q('cnHost').onclick = host;
    if (q('cnJoin')) q('cnJoin').onclick = () => join(q('cnCode').value);
    if (q('cnRace')) q('cnRace').onclick = startRace;
    if (q('cnTalk')) q('cnTalk').onclick = openSay;
    if (q('cnLeave')) q('cnLeave').onclick = () => leave('');
    panel.querySelectorAll('[data-admit]').forEach((b) => (b.onclick = () => admit(b.dataset.admit)));
    panel.querySelectorAll('[data-deny]').forEach((b) => (b.onclick = () => deny(b.dataset.deny)));
    panel.querySelectorAll('input').forEach((i) => { i.addEventListener('keydown', (e) => e.stopPropagation()); i.addEventListener('keyup', (e) => e.stopPropagation()); });
  }

  // —— الكلام
  function line(name, team, text) {
    const d = document.createElement('div'); d.innerHTML = '<b style="color:' + (TEAMS[team] ? TEAMS[team].css : '#ffd76a') + '">' + esc(name) + ':</b> ' + esc(text);
    chatEl.appendChild(d); while (chatEl.children.length > 7) chatEl.firstChild.remove();
    setTimeout(() => d.classList.add('old'), 9000); setTimeout(() => d.remove(), 10000);
  }
  function openSay() { if (!role) return; sayEl.classList.add('open'); sayIn.focus(); }
  function sendSay(text) {
    const t = cleanLine(text); if (!t) return;
    line(myName, myTeam, t);
    if (role === 'host') toAll({ t: 'say', n: myName, tm: myTeam, s: t }); else toHost({ t: 'say', s: t });
  }
  sayIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { sendSay(sayIn.value); sayIn.value = ''; sayEl.classList.remove('open'); sayIn.blur(); } if (e.key === 'Escape') { sayEl.classList.remove('open'); sayIn.blur(); } });
  sayIn.addEventListener('keyup', (e) => e.stopPropagation());
  sayEl.querySelectorAll('button').forEach((b) => (b.onclick = () => { sendSay(b.textContent); sayEl.classList.remove('open'); }));
  addEventListener('keydown', (e) => { if (e.code === 'KeyT' && role && document.activeElement === document.body) { e.preventDefault(); openSay(); } });

  // —— الشبكة
  async function call(body) { const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }
  // ننتظر عناوين الاتّصال: لين يخلص الجمع، أو ٢٫٥ ث لو فيه عنوان واحد على الأقلّ، وأقصى شي ٨ ث (الجهاز البطيء كان يرسل عرض بلا عناوين فما يتّصل)
  const gathered = (pc) => new Promise((res) => {
    if (pc.iceGatheringState === 'complete') return res();
    const has = () => /a=candidate/.test((pc.localDescription && pc.localDescription.sdp) || ''), t0 = performance.now();
    const iv = setInterval(() => { const dt = performance.now() - t0; if ((dt > 2500 && has()) || dt > 8000) { clearInterval(iv); res(); } }, 200);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearInterval(iv); res(); } });
  });
  const send = (dc, m) => { if (dc && dc.readyState === 'open') try { dc.send(JSON.stringify(m)); } catch (e) { /* انقطع: onclose يرتّب */ } };
  const toAll = (m, except) => { for (const [id, p] of peers) if (id !== except) send(p.dc, m); };
  const toHost = (m) => { const h = peers.get('host'); if (h) send(h.dc, m); };
  const WHY = { 'no-room': T('ما في غرفة بهذا الكود.', 'No room with that code.'), busy: T('الغرفة زحمة، جرّب بعد شوي.', 'Room busy.'), world: T('هذا الكود لعالم ثاني.', 'That code is for another world.'), 'slow-down': T('محاولات كثيرة، انتظر دقيقة.', 'Too many tries.'), store: T('الغرف متوقّفة الحين.', 'Rooms are off right now.'), full: T('ما في أكواد فاضية الحين.', 'No free codes now.') };
  async function host() {
    busy = T('أفتح الغرفة…', 'Opening…'); error = ''; draw();
    try {
      const r = await call({ op: 'open', world: 'city', name: myName });
      busy = ''; if (r.error) { error = WHY[r.error] || r.error; draw(); return; }
      code = r.code; key = r.key; role = 'host'; myId = 'host';
      clearInterval(pollT); pollT = setInterval(poll, 4000);
      scoreEl.style.display = 'flex'; drawScore();
    } catch (e) { busy = ''; error = T('ما قدرت أوصل للموقع.', 'Could not reach the site.'); }
    draw();
  }
  // ما نعيد رسم اللوحة كل سؤال إلّا لو جا طلب جديد (الأزرار كانت تتبدّل تحت الماوس)
  async function poll() {
    if (role !== 'host') return;
    try { const r = await call({ op: 'pending', code, key }); if (r.error === 'no-room') { error = T('انتهى وقت الكود — افتح غرفة جديدة.', 'Code expired.'); clearInterval(pollT); draw(); return; }
      let fresh = false; for (const j of r.joins || []) if (!asks.some((a) => a.id === j.id)) { asks.push(j); fresh = true; say(cleanName(j.name) + T(' يبي يدخل غرفتك — افتح «العب مع ربعك».', ' wants to join.')); setTimeout(() => say(''), 4000); }
      if (fresh) draw(); } catch (e) { /* المرّة الجاية */ }
  }
  async function admit(id) {
    const i = asks.findIndex((a) => a.id === id); if (i < 0) return; const a = asks.splice(i, 1)[0];
    if (peers.size >= MAX - 1) { call({ op: 'deny', code, key, id }).catch(() => {}); error = T('الغرفة مليانة.', 'Room full.'); draw(); return; }
    const pc = new RTCPeerConnection(RTC), p = { pc, dc: null, name: cleanName(a.name) }; peers.set(id, p);
    pc.ondatachannel = (ev) => { p.dc = ev.channel; p.dc.onopen = () => { send(p.dc, { t: 'welcome', id, score, goal }); line('🛈', '', p.name + T(' دخل الغرفة', ' joined')); draw(); };
      p.dc.onmessage = (e) => { let m = null; try { m = JSON.parse(e.data); } catch (err) { m = null; } if (m) fromGuest(id, m); }; p.dc.onclose = () => drop(id); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') drop(id); };
    try { await pc.setRemoteDescription({ type: 'offer', sdp: a.offer }); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc); await call({ op: 'admit', code, key, id, answer: pc.localDescription.sdp }); } catch (e) { drop(id); }
    draw();
  }
  function deny(id) { const i = asks.findIndex((a) => a.id === id); if (i >= 0) asks.splice(i, 1); call({ op: 'deny', code, key, id }).catch(() => {}); draw(); }
  function drop(id) { const p = peers.get(id); if (!p) return; peers.delete(id); try { p.pc.close(); } catch (e) { /* مسكّر */ } gone(id); if (role === 'host') toAll({ t: 'bye', id }); draw(); }
  function gone(id) { const o = others.get(id); if (o) { root.remove(o.mesh); others.delete(id); } }
  async function join(c) {
    c = String(c || '').replace(/\D/g, '').slice(0, 4); if (c.length !== 4) { error = T('الكود أربع أرقام.', 'The code is four digits.'); draw(); return; }
    busy = T('أطلب الدخول…', 'Asking…'); error = ''; draw();
    const pc = new RTCPeerConnection(RTC), dc = pc.createDataChannel('city'); peers.set('host', { pc, dc, name: 'host' });
    dc.onmessage = (e) => { let m = null; try { m = JSON.parse(e.data); } catch (err) { m = null; } if (m) fromHost(m); };
    dc.onclose = () => { if (role === 'guest') leave(T('انقطع الاتصال بالغرفة.', 'Disconnected.')); };
    const fail = (t) => { peers.delete('host'); try { pc.close(); } catch (e) { /* مسكّر */ } busy = ''; error = t; draw(); };
    try {
      await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
      const r = await call({ op: 'join', code: c, world: 'city', name: myName, offer: pc.localDescription.sdp });
      if (r.error) return fail(WHY[r.error] || r.error);
      busy = T('ننتظر صاحب الغرفة يدخّلك…', 'Waiting for the host…'); draw();
      for (let i = 0; i < 36; i++) {
        await new Promise((res) => setTimeout(res, 2500));
        const a = await call({ op: 'answer', code: c, id: r.id }).catch(() => ({ wait: true }));
        if (a.denied) return fail(T('صاحب الغرفة ما دخّلك.', 'The host said no.'));
        if (a.answer) { await pc.setRemoteDescription({ type: 'answer', sdp: a.answer }); code = c; busy = T('أتصل…', 'Connecting…'); draw(); return; }
      }
      fail(T('صاحب الغرفة ما ردّ.', 'The host did not answer.'));
    } catch (e) { fail(T('ما قدرت أوصل للموقع.', 'Could not reach the site.')); }
  }
  function leave(why) {
    if (role === 'host') { call({ op: 'close', code, key }).catch(() => {}); toAll({ t: 'end' }); }
    clearInterval(pollT); for (const [id] of peers) drop(id); for (const [id] of others) gone(id);
    role = ''; code = ''; key = ''; asks.length = 0; goal = null; score.r = score.b = 0; scoreEl.style.display = 'none'; beacon.visible = false; error = why || ''; busy = ''; draw();
  }
  // —— الرسائل
  function fromGuest(id, m) {
    const p = peers.get(id); if (!p) return;
    if (m.t === 's') { m.id = id; m.n = p.name; seen(m); toAll(m, id); }
    else if (m.t === 'say') { const s = cleanLine(m.s); if (s) { const tm = (others.get(id) || {}).team || ''; line(p.name, tm, s); toAll({ t: 'say', n: p.name, tm, s }, id); } }
    else if (m.t === 'got' && goal && goal.id === m.g) win(id, (others.get(id) || {}).team);
  }
  function fromHost(m) {
    if (m.t === 'welcome') { role = 'guest'; myId = m.id; Object.assign(score, m.score || {}); goal = m.goal || null; busy = ''; scoreEl.style.display = 'flex'; drawScore(); line('🛈', '', T('دخلت الغرفة — حيّاك!', 'You are in!')); draw(); }
    else if (m.t === 's') { if (m.id !== myId) seen(m); }
    else if (m.t === 'bye') gone(m.id);
    else if (m.t === 'say') line(m.n, m.tm, cleanLine(m.s));
    else if (m.t === 'goal') { goal = m.goal; drawScore(); line('🏁', '', T('نقطة جديدة! أوّل واحد يوصلها ياخذ نقطة لفريقه', 'New checkpoint!')); }
    else if (m.t === 'score') { Object.assign(score, m.score); goal = null; drawScore(); line('🏁', m.tm, m.n + T(' وصل أوّل! نقطة لفريق ', ' got it! Point for ') + T(TEAMS[m.tm].ar, TEAMS[m.tm].en)); }
    else if (m.t === 'end') leave(T('صاحب الغرفة سكّرها.', 'The host closed the room.'));
  }
  // —— سيّارات الباقين
  function nameTag(text, css) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = 'rgba(10,14,22,.75)'; g.beginPath(); g.roundRect ? g.roundRect(4, 8, 248, 48, 24) : g.rect(4, 8, 248, 48); g.fill();
    g.fillStyle = css; g.font = 'bold 28px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 33);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.set(8, 2, 1); s.position.y = 4.2; s.renderOrder = 5; return s;
  }
  function carMesh(team, name) {
    const g = new THREE.Group(), col = TEAMS[team] ? TEAMS[team].col : 0xdddddd;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.7, 4.4), new THREE.MeshStandardMaterial({ color: col, metalness: 0.5, roughness: 0.35 })); body.position.y = 0.65; g.add(body);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 2.2), new THREE.MeshStandardMaterial({ color: 0x223040, metalness: 0.7, roughness: 0.15 })); cab.position.set(0, 1.25, -0.2); g.add(cab);
    for (const [x, z] of [[-0.9, 1.4], [0.9, 1.4], [-0.9, -1.4], [0.9, -1.4]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0x111111 })); w.rotation.z = Math.PI / 2; w.position.set(x, 0.38, z); g.add(w); }
    g.add(nameTag(name, TEAMS[team] ? TEAMS[team].css : '#fff')); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function seen(m) {
    let o = others.get(m.id);
    if (!o || o.team !== m.tm || o.name !== m.n) { if (o) root.remove(o.mesh); o = { name: cleanName(m.n), team: m.tm === 'b' ? 'b' : 'r', mesh: null }; o.mesh = carMesh(o.team, o.name); root.add(o.mesh); others.set(m.id, o); draw(); }
    o.c = m.c; o.tp = m.p; o.h = m.h; o.at = performance.now();
    if (!o.p) o.p = m.p.slice();
  }
  // —— سباق النقاط
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 400, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  beacon.visible = false; beacon.position.y = 200; scene.add(beacon);
  function drawScore() { scoreEl.innerHTML = '<span style="color:' + TEAMS.r.css + '">' + TEAMS.r.face + ' ' + score.r + '</span><span style="color:' + TEAMS.b.css + '">' + TEAMS.b.face + ' ' + score.b + '</span>' + (goal ? '<span id="cnDist">🏁</span>' : ''); }
  function startRace() {
    const s = me(), L = lanes() || []; if (!s || !L.length) { say(T('نزّل سيّارتك أوّل', 'Drop your car first')); setTimeout(() => say(''), 2500); return; }
    // نقطة على شارع بين ٥٠٠ و١٥٠٠ م من صاحب الغرفة
    const cands = []; for (const ln of L) for (const v of ln.line.v) { const d = Math.hypot(v.x - s.p[0], v.z - s.p[2]); if (d > 500 && d < 1500) cands.push(v); }
    if (!cands.length) return;
    const v = cands[Math.floor(Math.random() * cands.length)];
    goal = { id: Date.now() % 1e9, x: v.x, z: v.z, c: s.c }; toAll({ t: 'goal', goal }); drawScore(); line('🏁', '', T('السباق بدأ! الشعاع الأصفر — أوّل واحد يوصله', 'Race on! Reach the yellow beam'));
  }
  function win(id, team) {
    if (!goal || !TEAMS[team]) return; score[team]++; const n = id === 'host' ? myName : (peers.get(id) || {}).name || '';
    goal = null; toAll({ t: 'score', score, n, tm: team }); drawScore(); line('🏁', team, n + T(' وصل أوّل! نقطة لفريق ', ' got it! Point for ') + T(TEAMS[team].ar, TEAMS[team].en));
  }
  // —— كل إطار
  let sendT = 0;
  function tick(dt) {
    if (!role) return;
    const s = me();
    if (s && (sendT += dt) > 0.12) { sendT = 0; const m = { t: 's', n: myName, tm: myTeam, c: s.c, p: s.p.map((x) => Math.round(x * 10) / 10), h: Math.round(s.h * 100) / 100 }; if (role === 'host') { m.id = 'host'; toAll(m); } else toHost(m); }
    const now = performance.now();
    for (const [id, o] of others) {
      if (now - o.at > 8000) { gone(id); continue; }
      const here = s && o.c === s.c; o.mesh.visible = !!here; if (!here || !o.tp) continue;
      for (let k = 0; k < 3; k++) o.p[k] += (o.tp[k] - o.p[k]) * Math.min(1, dt * 8);
      o.mesh.position.set(o.p[0], o.p[1], o.p[2]); o.mesh.rotation.y = o.h;
    }
    beacon.visible = !!(goal && s && goal.c === s.c);
    if (beacon.visible) { beacon.position.x = goal.x; beacon.position.z = goal.z; beacon.material.opacity = 0.25 + 0.15 * Math.sin(now / 200);
      const d = Math.hypot(goal.x - s.p[0], goal.z - s.p[2]), de = document.getElementById('cnDist'); if (de) de.textContent = '🏁 ' + Math.round(d) + ' m';
      if (d < 12) { if (role === 'host') win('host', myTeam); else if (!goal.sent) { goal.sent = true; toHost({ t: 'got', g: goal.id }); } } }
  }
  return { tick, open: () => { panel.classList.add('open'); draw(); }, get role() { return role; }, get others() { return others; }, score, links: () => [...peers].map(([id, p]) => id + ':' + p.pc.connectionState + '/' + p.pc.iceConnectionState + '/' + (p.dc ? p.dc.readyState : '-')) };
}
