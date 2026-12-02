'use strict';
// v-blockworld-online: الحفظ في الحساب، الغرف العامّة (في play-room.test.cjs)، الدردشة والوجوه، وتحديات اليوم.
// المنطق يُفحص هنا بلا شبكة ولا مفاتيح: الخادم بمخزن في الذاكرة، والوحدات التي بلا استيراد تُشغَّل كما هي.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { act, MAX_DATA } = require('../api/cloud-save.js');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const esm = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

function memoryKV() {
  const data = new Map(), ttl = new Map();
  const run = ([cmd, key, ...a]) => {
    if (cmd === 'GET') { const v = data.get(key); return typeof v === 'string' ? v : null; }
    if (cmd === 'SET') { data.set(key, String(a[0])); if (a[1] === 'EX') ttl.set(key, Number(a[2])); return 'OK'; }
    if (cmd === 'EXPIRE') { ttl.set(key, Number(a[0])); return 1; }
    throw new Error('unexpected command ' + cmd);
  };
  return {
    data, ttl,
    kvGetRaw: async (k) => run(['GET', k]),
    kvSetIfAbsent: async (k, v, t) => { if (data.has(k)) return false; data.set(k, String(v)); if (t) ttl.set(k, t); return true; },
    kvIncr: async (k) => { const n = Number(data.get(k) || 0) + 1; data.set(k, String(n)); return n; },
    kvExpire: async (k, t) => { ttl.set(k, t); },
    kvPipeline: async (cmds) => cmds.map(run),
  };
}

test('الحساب: رمز من ١٢ حرف ورقم، والعالم يرتفع ويرجع كما هو', async () => {
  const K = memoryKV();
  const n = await act({ op: 'new' }, '1.1.1.1', K);
  assert.equal(n.status, 200);
  assert.match(n.json.code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/, 'بلا حروف تلتبس (0 O 1 I L)');
  const code = n.json.code, data = 'j:' + JSON.stringify({ v: 1, world: 'kawkab', log: [['put', 1, 2, 3, 4, 0]] });
  assert.deepEqual((await act({ op: 'get', code, world: 'kawkab' }, 'x', K)).json, { none: true });
  const p = await act({ op: 'put', code, world: 'kawkab', at: 1234, data }, 'x', K);
  assert.equal(p.status, 200);
  const g = await act({ op: 'get', code: code.toLowerCase().replace(/-/g, ' '), world: 'kawkab' }, 'x', K);
  assert.deepEqual(g.json, { at: 1234, data }, 'الرمز يُقبل بحروف صغيرة وبدون شرطات');
  assert.deepEqual((await act({ op: 'info', code }, 'x', K)).json, { worlds: { kawkab: 1234 } });
  assert.deepEqual((await act({ op: 'get', code, world: 'waha' }, 'x', K)).json, { none: true }, 'كل عالم حفظه');
  for (const k of K.ttl.keys()) if (k.startsWith('save/')) assert.equal(K.ttl.get(k), 365 * 86400, 'يبقى سنة من آخر استعمال: ' + k);
});

test('الحساب: الرمز نفسه ما ينحفظ، والرمز الغلط والحفظ الكبير والغريب ينرفضون', async () => {
  const K = memoryKV();
  const { code } = (await act({ op: 'new' }, 'a', K)).json;
  const plain = code.replace(/-/g, '');
  for (const k of K.data.keys()) assert.ok(!k.includes(plain) && !k.includes(code), 'المخزن فيه بصمة الرمز لا الرمز');
  assert.equal((await act({ op: 'get', code: 'AAAA-BBBB-CCCC', world: 'kawkab' }, 'a', K)).status, 404);
  assert.equal((await act({ op: 'get', code: '123', world: 'kawkab' }, 'a', K)).json.error, 'code');
  assert.equal((await act({ op: 'put', code, world: 'mars', data: 'j:' + 'x'.repeat(20) }, 'a', K)).json.error, 'world');
  assert.equal((await act({ op: 'put', code, world: 'kawkab', data: 'hello world!' }, 'a', K)).json.error, 'data');
  assert.equal((await act({ op: 'put', code, world: 'kawkab', data: 'g:' + 'A'.repeat(MAX_DATA) }, 'a', K)).status, 413);
  assert.equal((await act({ op: 'nope' }, 'a', K)).json.error, 'op');
  const future = await act({ op: 'put', code, world: 'kawkab', at: Date.now() + 1e9, data: 'j:' + 'x'.repeat(20) }, 'a', K);
  assert.ok(future.json.at <= Date.now() + 60000, 'وقت من المستقبل ما يغلب كل الأجهزة');
});

test('الحساب: إنشاء الحسابات والرفع محدودان لكل عنوان في الدقيقة', async () => {
  const K = memoryKV();
  let slow = 0;
  for (let i = 0; i < 6; i++) if ((await act({ op: 'new' }, 'same', K)).status === 429) slow++;
  assert.equal(slow, 3);
  const src = read('api/cloud-save.js');
  assert.ok(!/process\.env/.test(src), 'لا قراءة بيئة في الملف: المخزن يُحمَّل داخل المعالج');
  assert.ok(!/console\.(log|error|warn)/.test(src));
});

test('الحساب في اللعبة: الحفظ يُضغط ويرجع كما هو، ويرتبط بالحفظ والقائمة', async () => {
  const { pack, unpack, showCode } = await esm('shared/cloud.js');
  const text = JSON.stringify({ v: 1, world: 'kawkab', log: Array.from({ length: 2000 }, (_, i) => ['put', i % 64, 10, i % 50, 4, 0]) });
  const p = await pack(text);
  assert.match(p, /^g:/);
  assert.ok(p.length < text.length / 4, 'المضغوط أصغر بوايد: ' + p.length + ' من ' + text.length);
  assert.equal(await unpack(p), text);
  assert.equal(await unpack('j:{"a":1}'), '{"a":1}');
  assert.equal(showCode('k7qm 2xpa 9dtr'), 'K7QM-2XPA-9DTR');
  assert.equal(showCode('short'), '');
  // the linked code is read live (it was once copied when the object was made, so a new account looked unlinked)
  global.window = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  global.fetch = async () => ({ json: async () => ({ code: 'K7QM-2XPA-9DTR' }) });
  const { createCloud } = await esm('shared/cloud.js');
  const c = createCloud({ world: 'kawkab' });
  assert.equal(c.code, '');
  assert.equal(await c.create(), true);
  assert.equal(c.code, 'K7QM-2XPA-9DTR', 'بعد ما ينسوّى الحساب، الرمز مربوط');
  c.unlink();
  assert.equal(c.code, '');
  delete global.window; delete global.fetch;
  const save = read('shared/save.js'), play = read('shared/play.js');
  assert.match(save, /cloud: createCloud\(\{ world \}\)/);
  assert.match(save, /got && got\.at > mine \? JSON\.parse\(got\.text\) : null/, 'حفظ الحساب ياخذ مكان حفظ المتصفح إذا كان أحدث بس');
  assert.match(save, /api\.disabled = 'pulling'/, 'ما ينكتب فوق شي وهو يجيب حفظ الحساب');
  assert.match(play, /btn\('cloud', window\.__GAME_CLOUD\.code \? 'حسابي ✓'/);
  assert.match(play, /view === 'cloud'/);
});

test('الدردشة: السطر ينظَّف ويُقصّ، والوجوه ثمانية، وصاحب الغرفة يمرّرها باسم المرسل', async () => {
  const { cleanLine, EMOTES, MAX_LINE } = await esm('shared/chat.js');
  assert.equal(cleanLine('  هلا\n<b>والله</b>  '), 'هلا <b>والله</b>', 'يبقى كما كُتب: يُعرض نصًّا لا HTML');
  assert.equal(cleanLine('\u202eعكس'), 'عكس', 'علامات قلب الاتجاه تنشال');
  assert.equal(cleanLine('x'.repeat(500)).length, MAX_LINE);
  assert.equal(cleanLine('   '), '');
  assert.equal(EMOTES.length, 8);
  const chat = read('shared/chat.js'), net = read('shared/net.js');
  assert.match(chat, /b\.textContent = cleanName\(name\);/, 'الاسم والنص يُكتبان نصًّا لا HTML');
  assert.match(chat, /d\.append\(b, document\.createTextNode\(text\)\);/);
  assert.match(chat, /if \(t\.length >= 5\) \{ heard\.set\(id, t\); return false; \}/, 'ضيف يرسل وايد بسرعة ينقطع');
  assert.match(chat, /net\.say\(null, \{ t: 'chat', s: text, who: from, n: nameOf\(from\) \}\);/);
  assert.match(net, /net\.chat = createChat\(\{ play, net \}\);/);
  assert.match(net, /data-chat="1"/);
});

test('الغرف العامة في اللعبة: زر غرفة عامة وقائمة تطلب الدخول بدون كود', () => {
  const net = read('shared/net.js');
  assert.match(net, /call\(\{ op: 'open', world, pub: open \? 1 : 0, name: myName \}\)/);
  assert.match(net, /call\(\{ op: 'list', world \}\)/);
  assert.match(net, /data-host="2">افتح غرفة عامة/);
  assert.match(net, /else if \(t\.dataset\.pick\) join\(t\.dataset\.pick,/, 'الدخول من القائمة نفس الدخول بالكود: صاحب الغرفة يدخّل');
});

test('تحديات اليوم: ثلاثة مختلفة، نفسها للكل في اليوم نفسه، وتتغيّر مع الأيام', async () => {
  const { dailyFor, DAILY, DAILY_COUNT } = await esm('shared/daily.js');
  const a = dailyFor('2026-11-23'), b = dailyFor('2026-11-23');
  assert.equal(a.length, DAILY_COUNT);
  assert.equal(new Set(a.map((q) => q[0])).size, DAILY_COUNT, 'ما يتكرر تحدي في اليوم');
  assert.deepEqual(a.map((q) => q[0]), b.map((q) => q[0]));
  const days = new Set(Array.from({ length: 30 }, (_, i) => dailyFor('2026-12-' + (i + 1)).map((q) => q[0]).join()));
  assert.ok(days.size > 15, 'تتغيّر مع الأيام: ' + days.size + ' تشكيلة في 30 يوم');
  const st = { broken: 7, kills: { animal: 2 } };
  assert.equal(DAILY.find((q) => q[0] === 'break')[2](st), 7);
  assert.equal(DAILY.find((q) => q[0] === 'hunt')[2](st), 2);
  assert.equal(DAILY.find((q) => q[0] === 'trade')[2]({}), 0, 'عدّاد ما بدأ = صفر');
  const adv = read('shared/adventure.js');
  assert.match(adv, /if \(!daily\.base && played > 3\)/, 'بداية اليوم تنحسب بعد ما يرجع الحفظ، مو قبله');
  assert.match(adv, /play\.give\(kitItem\(K\.LUCKY, 1\)\)/, 'الثلاثة كلها = صندوق حظ');
});

test('بطاقات الشخصيات ما تتأثر بقواعد العوالم: عالم «ظلام» عنده .look (تلميح النظر) بموضع مطلق، فالبطاقات كانت فوق بعض', () => {
  const bag = read('shared/bag.js');
  assert.match(bag, /#bag \.look \{ position: relative; right: auto; bottom: auto; text-shadow: none;/);
  assert.match(read('styles/dhalam/hud.css'), /^\.look \{ position: absolute;/m, 'السبب ما زال موجود هناك: لذلك البطاقة تحدّد موضعها بنفسها');
  const out = read('shared/outfits.js');
  for (const k of ['greenelf', 'wanderer']) assert.match(out, new RegExp("key: '" + k + "'"), k);
  assert.match(out, /'bow', 'compass'\]\.includes\(c\.holds\)/, 'البوصلة تمرّ للاعبين الثانيين في الغرفة');
  assert.match(read('shared/avatar.js'), /H\('compass'\)/);
});

test('الصفحة الأولى: «عالمك اللانهائي المتجدد» بأربع بطاقات نصًّا (لا صورة فيها كتابة ولا شخصيات من لعبة ثانية)', () => {
  const html = read('index.html');
  const g = /<section class="guide"[\s\S]*?<\/section>/.exec(html);
  assert.ok(g, 'القسم موجود');
  assert.equal((g[0].match(/<li>/g) || []).length, 4);
  for (const t of ['عالم لا ينتهي', 'تضاريس تتجدّد', 'استكشاف بلا حدود', 'كنوز ومفاجآت']) assert.ok(g[0].includes(t), t);
  assert.ok(!/<img/.test(g[0]), 'نص وأيقونات بس، بلا صورة');
  assert.ok(html.indexOf('class="guide"') > html.indexOf('class="cards"') && html.indexOf('class="guide"') < html.indexOf('class="who"'), 'تحت العوالم وفوق الشخصيات');
});

test('تبديل العالم: زرّان في الزاوية، ونافذة توقف اللعب وتعرض العوالم الأربعة الثانية بصورها', async () => {
  const { WORLDS } = await esm('shared/switcher.js');
  const html = read('index.html');
  const ready = JSON.parse(/const READY = (\[[^\]]*\])/.exec(html)[1]);
  assert.deepEqual(WORLDS.map((w) => w.key).sort(), [...ready].sort(), 'نفس عوالم الصفحة الأولى');
  for (const w of WORLDS) assert.ok(fs.existsSync(path.join(ROOT, 'previews', w.key + '.webp')), 'صورة ' + w.key);
  const sw = read('shared/switcher.js');
  for (const t of ['تبديل العالم', 'الإعدادات', 'الانتقال إلى عالم آخر', 'أنت الآن في:', 'انتقل الآن', 'استكمال اللعب', 'العودة للقائمة الرئيسية']) assert.ok(sw.includes(t), t);
  assert.match(sw, /WORLDS\.filter\(\(w\) => w\.key !== G\.key\)/, 'العالم الحالي ما يطلع بين البطاقات');
  assert.match(sw, /play\.stop\(\)/, 'النافذة توقف اللعب');
  assert.match(sw, /const ok = save\(\);[\s\S]*?location\.reload\(\)/, 'يحفظ قبل ما ينتقل');
  const play = read('shared/play.js');
  assert.match(play, /return \(window\.__GAME_PLAY = \{/, 'اللعبة توصل للمتحكّم');
  assert.match(play, /import\('\.\/switcher\.js'\)\.then/, 'الزاوية تنركّب لما العالم انفتح من الصفحة الأولى');
  assert.match(play, /btn\('switch', 'تبديل العالم'\)/, 'وفي قائمة الإيقاف بعد');
});

test('الغرف في العوالم اللانهائية: صاحب الغرفة يقبل حفر الضيف وبناه داخل حدود العالم (16384) لا 4096', () => {
  const net = read('shared/net.js');
  assert.ok(!/n < 4096/.test(net), 'الحدّ الثابت القديم راح');
  assert.match(net, /lim = \[W\.sx \|\| 16384, W\.sy \|\| 256, W\.sz \|\| 16384\]/);
});

test('بدون نت: اللعبة كلها محفوظة في الجهاز (sw.js محدّث بكل ملفات اللعبة)، والـapi ما ينحفظ', () => {
  const { build, list } = require('../tools/offline.cjs');
  assert.equal(read('sw.js'), build(), 'sw.js قديم: شغّل «node tools/offline.cjs»');
  const files = list().map((f) => f[0]);
  for (const f of ['', 'manifest.webmanifest', 'shared/play.js', 'shared/net.js', 'shared/localroom.js', 'vendor/three.module.js', 'vendor/qr/jsQR.js', 'vendor/qr/qrcode.module.js', 'styles/barari/index.html', 'styles/dino/main.js', 'previews/kawkab.webp'])
    assert.ok(files.includes(f), 'محفوظ: ' + (f || 'الصفحة الأولى'));
  assert.ok(!files.some((f) => /^(api|tests|tools|knowledge)\//.test(f)), 'ما ينحفظ إلا ملفات اللعبة');
  const sw = read('sw.js');
  assert.match(sw, /rel\.startsWith\('api\/'\)[^\n]*return;/, 'الغرف والحفظ السحابي يروحون للشبكة دايم');
  const html = read('index.html');
  assert.match(html, /navigator\.serviceWorker\.register\('\.\/sw\.js'\)/);
  assert.match(html, /اللعبة محفوظة في جهازك/);
  assert.match(read('vercel.json'), /camera=\(self\)/, 'الكاميرا مسموحة عشان تصوير كود الغرفة');
});

test('غرفة بدون نت: كود الاتصال يتغلّف ويرجع نفسه، والكود الغلط ينرفض', async () => {
  const { packCode, unpackCode, trimSdp } = await esm('shared/localroom.js');
  const sdp = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\na=group:BUNDLE 0\r\na=extmap-allow-mixed\r\na=msid-semantic: WMS\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nc=IN IP4 0.0.0.0\r\na=candidate:1 1 udp 2113937151 0b5c9f1e-1111-2222-3333-444455556666.local 50000 typ host generation 0 network-cost 999\r\na=ice-ufrag:abcd\r\na=ice-pwd:0123456789abcdefghijklmn\r\na=fingerprint:sha-256 33:EC:75:CD:C4:F1:6D:14:CA:A7:E5:C4:57:EE:11:9E:6E:E2:CB:16:B6:FF:DC:DE:C3:00:DA:35:E4:52:82:90\r\na=setup:actpass\r\na=mid:0\r\na=sctp-port:5000\r\na=max-message-size:262144\r\n';
  const t = trimSdp(sdp);
  assert.ok(!/extmap-allow-mixed|msid-semantic|generation|network-cost/.test(t) && /a=fingerprint/.test(t) && t.endsWith('\r\n'));
  const offer = await packCode('offer', { world: 'barari', name: 'مزون' }, sdp);
  assert.match(offer, /^BWO1\.barari\./);
  assert.ok(offer.length < 700, 'صغير يكفي لصورة QR تنقرا من شاشة جوال: ' + offer.length);
  const back = await unpackCode(offer);
  assert.deepEqual([back.kind, back.world, back.name, back.sdp], ['offer', 'barari', 'مزون', t]);
  const ans = await unpackCode(await packCode('answer', { id: 'l3' }, sdp));
  assert.deepEqual([ans.kind, ans.id], ['answer', 'l3']);
  for (const bad of ['', 'hello', 'BWO1.barari.x', 'BWA1.l1.zAAAA', 'BWO1.barari.' + 'eA.' + 'r' + Buffer.from('not sdp').toString('base64')]) assert.equal(await unpackCode(bad), null, bad);
  const net = read('shared/net.js');
  assert.match(net, /const RTC_LOCAL = \{ iceServers: \[\] \}/, 'بدون نت: ما يدوّر خادم STUN');
  assert.match(net, /if \(local\) p\.reply = await packCode\('answer'/, 'صاحب الغرفة يرد بكود يتصوّر، مو من الموقع');
  assert.match(net, /if \(!local\) call\(\{ op: 'close'/, 'سكّر الغرفة بدون نت ما يكلّم الموقع');
  assert.match(net, /if \(local\) askVoice\(\);/, 'الصوت: الضيف يطلب خط الصوت أول ما يدخل');
  assert.match(net, /m\.t === 'rtc' && m\.type === 'offer' && typeof m\.sdp === 'string' && local\) addVoice/, 'وصاحب الغرفة يرد عليه من نفس الخط، بدون كود ثاني');
  assert.ok(!/الصوت ما يشتغل في الغرفة بدون نت/.test(net), 'أزرار المايك موجودة في الغرفة بدون نت');
});

test('عناصر العوالم الخمسة كما طلبها المالك: الفانوس، الطوطم الخشبي، الجاذبية، القافلة، تدفئة العش', () => {
  const kit = read('shared/kit.js'), craft = read('shared/craft.js');
  assert.match(kit, /\['lantern', 'فانوس مضيء', '#ffcf6a'\]\]/, 'الفانوس المضيء ليت (130+4=134)، فيضوّي جسور الظلام في اليد');
  assert.match(craft, /\{ out: 134, n: 1, needs: \[\[K\.TORCH, 1\], \[K\.GLASS, 1\]\] \}/, 'يتصنع من مشعل وزجاج');
  assert.match(craft, /\{ out: 55, n: 1, needs: \[\['wood', 3\]\], world: 'barari' \}/, 'الطوطم الخشبي يتصنع في البراري');
  assert.ok(craft.indexOf('out: 134') > craft.indexOf('K.CAR_SPORT'), 'الوصفات الجديدة في آخر القائمة (الفحص يصنع الصندوق برقمه)');
  assert.match(craft, /const outItem = \(r\) => \{ const it = kitItem\(r\.out, r\.n\) \|\| \(play\.itemOf \? play\.itemOf\(r\.out\) : null\)/, 'وصفة تطلع مكعب من مكعبات العالم نفسه (مو من الكت) ما تكسر صفحة التصنيع');
  assert.equal((craft.match(/RECIPES\.filter/g) || []).length, 1, 'القائمة والصنع من نفس الفلتر، فالأرقام ما تختلف');
  assert.match(read('styles/barari/blocks.js'), /\[B\.TOTEM_TOP\]: 'طوطم خشبي'/);
  assert.match(read('styles/barari/ideas.js'), /if \(id === B\.TOTEM_TOP\) addTotem\(x, y, z\);/, 'وضعه وحده يكفي: الحيوانات تتجمّع حوله');
  assert.match(read('styles/dhalam/mysteries.js'), /KIT_BLOCKS\[q\.id\]\.light/, 'أي ليت في اليد (ومنها الفانوس) يضوّي الجسر');
  assert.match(read('styles/kawkab/wonders.js'), /under === B\.GRAV && st\.onGround/, 'مكعب الجاذبية البنفسجي يرمي اللاعب فوق');
  const waha = read('styles/waha/wonders.js');
  assert.match(waha, /const trail = \[0, 1\]\.map/, 'قافلة: جملين ورا الأول');
  assert.match(waha, /new THREE\.BoxGeometry\(e, e, e\)/, 'الجمال مكعبات');
  assert.match(waha, /for \(const k of \['x', 'y', 'z', 'yaw'\]\)/, 'اللي توصله يتبدّل مكان الأول ويصير هو اللي يصاحبك');
  const dino = read('styles/dino/ideas.js');
  assert.match(dino, /const WARM = new Set\(\[B\.LAVA, B\.BASALT, B\.ASH, K\.FIRE, K\.FURNACE, K\.TORCH\]\);/);
  assert.match(dino, /if \(WARM\.has\(id\)\) \{/, 'مكعب دافي جنب العش يدفّيه');
  assert.match(read('styles/dino/gen.js'), /id === B\.ASH && r > 0\.995\) put = B\.NEST/, 'أعشاش قرب البراكين بعد');
});

test('تخصيص أماكن الأزرار من الإعدادات: تحريك وحجم وشفافية لكل زر ولوحة، ينحفظ لكل عالم وجهاز', () => {
  const lay = read('shared/layout.js'), play = read('shared/play.js');
  for (const t of ['تخصيص أماكن الأزرار', 'الحجم', 'الشفافية', 'حفظ واستخدام', 'خروج', 'إعادة ضبط']) assert.ok(lay.includes(t), t);
  assert.match(play, /btn\('layout', 'تخصيص أماكن الأزرار'\)/, 'الزر في الإعدادات');
  assert.match(play, /import\('\.\/layout\.js'\)\.then/, 'ينركّب في كل العوالم');
  assert.ok(!/أزرار اللمس ثابتة في مكانها/.test(play), 'الملاحظة القديمة راحت');
  assert.match(lay, /el\.style\.translate = /, 'يتحرك بـtranslate (ما يخرب تمركز العناصر)');
  assert.match(lay, /el\.style\.scale = /);
  assert.match(lay, /const KEY = 'bw-layout:' \+ String\(name \|\| 'world'\) \+ ':' \+ \(touch \? 't' : 'd'\);/, 'لكل عالم ولكل نوع شاشة');
  for (const a of ['stick', 'jump', 'dig', 'place', 'bag', 'pause', 'down']) assert.ok(lay.includes(`'${a}'`), a);
  assert.match(read('shared/switcher.js'), /const editing = !!\(window\.__GAME_LAYOUT && window\.__GAME_LAYOUT\.shown\)/, 'زرّا الزاوية يبانون وقت التخصيص عشان يتحركون بعد');
});

test('سفينة الجزر: سفينة على رصيف عند بداية كل عالم، وخريطة الجزر الخمس، وتبحر للجزيرة اللي تختارها', async () => {
  const v = read('shared/voyage.js');      // (it imports three, so it is read as text, not run)
  const keys = [...v.slice(v.indexOf('export const ISLANDS'), v.indexOf('];', v.indexOf('export const ISLANDS'))).matchAll(/key: '([a-z]+)'/g)].map((m) => m[1]);
  const ready = JSON.parse(/const READY = (\[[^\]]*\])/.exec(read('index.html'))[1]);
  assert.deepEqual(keys.sort(), [...ready].sort(), 'الجزر الخمس نفس العوالم');
  for (const t of ['خريطة الجزر الخمس', 'سفينة الجزر', 'أبحر إلى ', 'نبحر إلى ', 'أنت هني']) assert.ok(v.includes(t), t);
  assert.match(v, /const r = sw\.goTo\(pick\)/, 'تبحر بنفس طريق «تبديل العالم» (يحفظ عالمك قبل)');
  assert.match(v, /if \(net && net\.role\)/, 'في غرفة مع الربع: يطلع منها أول');
  assert.match(v, /if \(bad <= 8 && score < best\)/, 'تلقى مكان حتى في قاعدة مزحومة');
  assert.match(read('shared/adventure.js'), /import\('\.\/voyage\.js'\)\.then\(\(m\) => m\.createVoyage\(\{ play, kit, spawn, groundAt, avoid: tPos \}\)\)/, 'في كل العوالم، جنب التاجر');
  assert.match(read('shared/switcher.js'), /const api = \{ open, close, goTo,/);
});

test('شاشة النوم: قمر و«جاري النوم… حتى الصباح» وعدّاد ثواني و«استيقظ الآن»', () => {
  const a = read('shared/adventure.js');
  for (const t of ['جاري النوم… حتى الصباح', 'جاري الراحة… حتى الليل', 'استيقظ الآن', ' ثانية']) assert.ok(a.includes(t), t);
  assert.match(a, /const SLEEP_S = 10;/);
  assert.match(a, /return rest\(false\);/, 'السرير في الليل');
  assert.match(a, /return rest\(true\);/, 'السرير في النهار');
  assert.match(a, /play\.setModal\(true\);/, 'اللعبة ما تاخذ أزرار وقت النوم');
  assert.match(a, /#bwSleep \{ position: fixed; inset: 0; z-index: 62;/, 'فوق كل شي');
  assert.match(a, /let letGo = !!document\.pointerLockElement;/, 'القيام ينتظر المتصفح يفكّ الماوس (وإلا تنفتح قائمة الإيقاف بالغلط)');
});

test('كهف اليوم ما يطيح تحت بحيرة: مكانه يُفحص عند القاعة نفسها (الخطوة 22) مو الخطوة 14', () => {
  const c = read('shared/cave.js');
  assert.match(c, /const hx = x \+ dx \* 22, hz = z \+ dz \* 22, hy = y - 8 \+ 2;/, 'مكان القاعة الحقيقي');
  assert.match(c, /if \(wet\(hx \+ ox, hy \+ oy, hz \+ oz\)\) ok = false;/, 'ما في ماي في القاعة ولا حولها');
  assert.ok(!/solid\(x \+ dx \* 14, yy, z \+ dz \* 14\)/.test(c), 'الفحص القديم عند الخطوة 14 راح');
});

test('الصفحة الأولى بشكل صورة المالك: خريطة الجزر الخمس، الملف الشخصي، «العب كـ:»، طريقتا اللعب، الإعدادات، «العب الآن»', () => {
  const html = read('index.html');
  for (const t of ['عالم المكعبات', 'الملف الشخصي', 'العب كـ:', 'طريقة الإبداع', 'طريقة البقاء', 'الإعدادات', 'العب الآن']) assert.ok(html.includes(t), t);
  for (const k of ['kawkab', 'waha', 'barari', 'dhalam', 'dino']) assert.match(html, new RegExp(`<article class="card ${k}"><button type="button" data-world="${k}"[^>]*><img src="\\./previews/${k}\\.webp"`), 'جزيرة ' + k + ' من صورة العالم نفسه، وتفتحه');
  assert.match(html, /\.bar \[data-mode\]'\)\) b\.addEventListener\('click', \(\) => \{ rules\.mode = b\.dataset\.mode;/, 'طريقة الإبداع/البقاء تغيّر وضع اللعب');
  assert.match(html, /else if \(go === 'play'\) launch\(last\);/, '«العب الآن» يفتح آخر عالم');
  assert.match(html, /localStorage\.setItem\('bw-last', key\)/);
  const sheet = /<div class="sheet"[\s\S]*?<\/section>\s*<p class="foot">/.exec(html);
  assert.ok(sheet && /data-rule="diff"/.test(sheet[0]) && /<div class="join">/.test(sheet[0]) && /class="guide"/.test(sheet[0]), 'الإعدادات فيها الصعوبة والانضمام لغرفة و«عالمك اللانهائي المتجدد»');
  assert.match(html, /\.who \{ box-sizing: border-box;/, 'عرض «العب كـ:» محسوب عشان ما يغطي وسط جزيرة الظلام');
});

test('من تطبيق عمران: «مدينتك الحقيقيّة» و«مختبر السيّارات» في اللعبة، والخادم يعطي المفتاح والطرق والسيّارات المصنوعة بس', async () => {
  const sys = require('../api/system.js');
  const call = async (query, method = 'GET', deps) => { const out = { code: 0, body: null, headers: {} }; const res = { setHeader: (k, v) => { out.headers[k] = v; }, status: (c) => { out.code = c; return res; }, json: (b) => { out.body = b; return res; } }; await sys({ method, query }, res, deps); return out; };
  const was = process.env.GOOGLE_MAPS_KEY;
  delete process.env.GOOGLE_MAPS_KEY;
  assert.equal((await call({ action: 'maps-key' })).code, 503, 'بدون مفتاح: «no-key»');
  process.env.GOOGLE_MAPS_KEY = 'test-key';
  assert.deepEqual((await call({ action: 'maps-key' })).body, { key: 'test-key' });
  if (was === undefined) delete process.env.GOOGLE_MAPS_KEY; else process.env.GOOGLE_MAPS_KEY = was;
  const fakeFetch = async () => ({ ok: true, json: async () => ({ elements: [{ type: 'way', tags: { highway: 'residential' }, nodes: [1, 2], geometry: [{ lat: 25.1, lon: 55.2 }, { lat: 25.10001, lon: 55.20002 }] }] }) });
  const roads = await call({ action: 'osm', lat: '25.1', lon: '55.2' }, 'GET', { fetch: fakeFetch });
  assert.equal(roads.code, 200); assert.equal(roads.body.ways[0].t, 'residential');
  assert.equal((await call({ action: 'osm', lat: 'x', lon: '1' })).code, 400);
  const kv = { kvGetRaw: async () => JSON.stringify([{ id: 'a', glb: 'https://x/a.glb', image: 'https://x/a.jpg', desc: 'جيب' }, { id: 'bad', glb: 'javascript:alert(1)' }]) };
  const list = await call({ action: 'car3d', list: '1' }, 'GET', { kv });
  assert.deepEqual(list.body.cars.map((c) => c.id), ['a'], 'السيّارات المصنوعة، وما فيه رابط https ينشال');
  const make = await call({ action: 'car3d' }, 'POST', { kv });
  assert.equal(make.code, 403, 'صنع سيّارة (مدفوع) يبقى في تطبيق عمران');
  for (const f of ['extras/real3d.html', 'extras/real3d-life.js', 'extras/real3d-modes.js', 'extras/car-lab.html']) assert.ok(read(f).length > 1000, f);
  assert.match(read('extras/real3d.html'), /#aiBtn,#aiShare\{display:none!important\}/, 'التصوير بالذكاء الاصطناعي (مدفوع، دخول المالك) مخفي');
  assert.match(read('extras/car-lab.html'), /#presets,#desc,#go,#login\{display:none!important\}/, 'صنع سيّارة جديدة مخفي');
  const html = read('index.html');
  assert.match(html, /href="\.\/extras\/real3d\.html"[^>]*>.*مدينتك الحقيقيّة/);
  assert.match(html, /href="\.\/extras\/car-lab\.html"[^>]*>.*مختبر السيّارات/);
  const fns = JSON.parse(read('vercel.json')).functions;
  assert.deepEqual(Object.keys(fns), ['api/*.js'], 'نمط واحد: نمطين يمسكون نفس الملف كسروا النشر (30 نوفمبر)');
  assert.ok(fns['api/*.js'].maxDuration >= 30, 'الطرق من Overpass تاخذ لين 28 ثانية');
});

test('الصالة بشكل صورة المالك الثانية: الشخصية والديناصور والسيارة، الرتبة والربع، المكافآت والتحديات، العوالم صور تحت و«بدء»', () => {
  const html = read('index.html');
  assert.match(html, /<main id="menu" class="lobby">\s*<section id="lobby"/, 'اللعبة تفتح على الصالة');
  for (const t of ['اختر عالمك', 'غرفة خاصة (كود)', 'ادعُ صاحبك', 'استلم المكافآت', 'تحديات العوالم', 'العتاد', 'إنجازاتك', 'بدء', 'مدينتك الحقيقيّة', 'مختبر السيّارات', 'بدون نت']) assert.ok(html.includes(t), t);
  for (const k of ['friends', 'dino', 'kawkab', 'friday', 'barari', 'waha', 'dhalam']) assert.match(html, new RegExp(`data-pick="${k}"`), 'بطاقة ' + k);
  assert.match(html, /<button type="button" class="lb-panel lb-pickmode" data-go="map"/, '«اختر عالمك» فوق يفتح خريطة الجزر (والأدوات تدخل منه)');
  assert.match(html, /if \(go === 'start'\) \{ const to = lobby\.start\(\); if \(to !== 'friends'\) \{ launch\(to\); return; \} go = 'friends'; \}/, '«بدء» يفتح العالم المختار، أو غرفة الربع');
  assert.match(html, /lobby\.start = \(\) => \(pick === 'friends' \? 'friends' : worldOf\(pick\)\)/, 'جزيرة الجمعة في كل العوالم: تفتح آخر عالم');
  assert.match(html, /else if \(go === 'map'\) \{ menuEl\.classList\.remove\('lobby', 'picking'\);/);
  assert.match(html, /data-go="lobby"[^>]*>.*الصالة/, '«الصالة» من الخريطة ترجّع');
  assert.match(html, /lobby\.hero\.dispose\(\); lobby\.hero = null;/, 'قبل ما يفتح العالم، رسم الصالة ينفكّ كله');
  // كل رقم من شي حقيقي في اللعبة: الخبرة من حفظ العوالم، المهام (bw-quests)، الإنجازات (bw-feats)، تحديات اليوم، الصوت (bw-mute)
  for (const k of ["'bw-save-' + w", "json('bw-quests', [])", "json('bw-feats', [])", "'bw-daily-' + w + '-' + today", "get('bw-mute')"]) assert.ok(html.includes(k), k);
  assert.match(html, /const QUESTS_ALL = 11/);
  const adv = read('shared/adventure.js'), quests = adv.slice(adv.indexOf('const QUESTS = ['), adv.indexOf('];', adv.indexOf('const QUESTS = [')));
  assert.equal((quests.match(/^\s*\['/gm) || []).length, 11, 'عدد مهام المغامرة نفسه اللي في الصالة');
  // ما فيه شي من اللعبة اللي انرسمت عليها الصورة الأولى: لا عملة شراء ولا أسماء أطوارها ولا سلاح
  const visible = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
  for (const bad of ['CP', 'DMZ', 'باتل رويال', 'مصنف', 'تصنيف', 'رشاش', 'بندقية']) assert.ok(!new RegExp('>[^<]*' + bad).test(visible), 'ما فيه ' + bad);
  const lb = read('shared/lobby.js');
  assert.match(lb, /export function createHero\(canvas\)/);
  assert.match(lb, /import \{ fangKing \} from '\.\/dinos\.js';/, 'الديناصور من نماذج اللعبة');
  assert.match(lb, /import \{ makeCar \} from '\.\/cars\.js';/, 'السيارة من نماذج اللعبة');
  assert.match(lb, /side\.visible = !tall;/, 'الجوال الطولي: الشخصية بس');
  assert.match(lb, /forceContextLoss\(\)/, 'سياق WebGL ينفكّ');
  assert.match(lb, /av\.place\(0, 0, 0, Math\.PI \+ yaw/, 'وجهه للاعب');
  assert.ok(read('sw.js').includes('shared/lobby.js'), 'الصالة تشتغل بدون نت');
});

test('القائمة السريعة (الخطوط الثلاثة): لوحة الصدارة، البريد، الإعدادات، نمط التدريب، خاص، مساعدة، بدون نت — وكلها تشتغل', () => {
  const html = read('index.html');
  assert.match(html, /<button type="button" class="lb-menu" aria-label="القائمة السريعة"/, 'الخطوط الثلاثة تفتح القائمة السريعة');
  for (const [k, t] of [['board', 'لوحة الصدارة'], ['mail', 'البريد'], ['gear', 'الإعدادات'], ['train', 'نمط التدريب'], ['private', 'خاص'], ['help', 'مساعدة'], ['offline', 'بدون نت']]) assert.match(html, new RegExp(`data-q="${k}">[\\s\\S]{0,1400}?<span>${t}</span>`), t);
  assert.ok(!html.includes('شاهد الإعلانات'), 'الإعلانات فلوس: باب مقفل، ما انحطّت');
  assert.match(html, /else if \(k === 'train'\) \{ rules\.mode = rules\.mode === 'creative' \? 'survival' : 'creative';/, 'نمط التدريب = طريقة الإبداع نفسها اللي في الإعدادات');
  assert.match(html, /else if \(k === 'gear'\) \{ setQuick\(false\); sheet\.hidden = false; \}/);
  assert.match(html, /const rows = WORLDS\.map\(\(w\) => \{ const m = json\('bw-save-' \+ w, null\)/, 'لوحة الصدارة من حفظ العوالم في الجهاز');
  assert.ok(/class="lb-panel lb-pop" data-panel="/.test(html) && !/class="lb-panel lb-pop" data-for="/.test(html), 'data-for محجوز للإعدادات (showRules تكتب فوقه)');
});

test('الأسلحة البلّورية (قائمة المالك): الأزرار، الإصابة للمخلوقات بس، التعبئة، القنبلة، والهدية', async () => {
  const R = await esm('shared/blaster-rules.js');
  // the rules
  assert.ok(R.GUNS.pistol.auto === false && R.GUNS.rifle.auto === true, 'المسدس طلقة لكل ضغطة، والرشّاش يستمر وأنت ضاغط');
  assert.ok(R.GUNS.rifle.mag > R.GUNS.pistol.mag && R.GUNS.pistol.dmg > R.GUNS.rifle.dmg);
  assert.equal(R.blastAt(0), R.NADE.dmg); assert.equal(R.blastAt(R.NADE.radius), 0); assert.ok(R.blastAt(2) > 0 && R.blastAt(2) < R.NADE.dmg, 'القنبلة أقوى في الوسط وتخفّ للأطراف');
  assert.ok(R.spreadOf(R.GUNS.rifle, 1, false, false) < R.spreadOf(R.GUNS.rifle, 0, false, false), 'التصويب بالزر الأيمن يقلّل الانحراف');
  assert.ok(R.spreadOf(R.GUNS.rifle, 0, true, false) < R.spreadOf(R.GUNS.rifle, 0, false, true), 'الانحناء أدق من الحركة');
  // who may be struck: never a befriended, ridden or owned creature (and players are never in the list)
  const cow = { x: 0, y: 0, z: -5, hp: 10, k: { radius: 0.6, height: 1.4 } };
  assert.ok(R.canHit(cow) && !R.canHit({ ...cow, tamed: true }) && !R.canHit({ ...cow, ridden: true }) && !R.canHit({ ...cow, dead: true }) && !R.canHit({ ...cow, owner: 'x' }));
  const eye = { x: 0, y: 0.7, z: 0 }, ahead = { x: 0, y: 0, z: -1 };
  assert.equal(R.rayHit(eye, ahead, [cow], 50).e, cow, 'الطلقة تصيب اللي قدّامك');
  assert.equal(R.rayHit(eye, ahead, [cow], 3), null, 'والجدار قبله يوقفها');
  assert.equal(R.rayHit(eye, { x: 1, y: 0, z: 0 }, [cow], 50), null, 'وما تصيب اللي مو قدّامك');
  assert.equal(R.rayHit(eye, ahead, [{ ...cow, tamed: true }], 50), null, 'ولا حيوانك');
  // ammunition comes out of the piles
  const slots = [{ id: 306, n: 10 }, null], pack = [{ id: 306, n: 40 }];
  assert.equal(R.countIn([slots, pack], 306), 50);
  assert.equal(R.takeFrom([slots, pack], 306, 18), 18); assert.equal(slots[0], null, 'الكومة اللي خلصت تفضى'); assert.equal(pack[0].n, 32);
  // the keys: the owner's list exactly
  const play = read('shared/play.js');
  assert.match(play, /const KEYS0 = \{ fwd: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', run: 'ShiftLeft', crouch: 'KeyC', use: 'KeyF', reload: 'KeyR', throw: 'KeyG', melee: 'KeyV', bag: 'Tab', menu: 'KeyQ', view: 'KeyH', mute: 'KeyM' \};/);
  assert.match(play, /const ALT_KEYS = \{ KeyE: 'throw', ControlLeft: 'crouch', ControlRight: 'crouch' \};/, 'E للقنبلة وCtrl للانحناء بعد');
  assert.match(play, /if \(e\.button === 3 \|\| e\.button === 4\) for \(const f of actions\) f\('melee'\);/, 'زر الفأرة الجانبي = ضربة قريبة');
  assert.match(play, /k\.v === KEYS_V/, 'الأزرار القديمة المحفوظة (E الحقيبة، V الكاميرا) تفسح لقائمة المالك مرة وحدة');
  assert.match(play, /if \(st\.noDig \|\| st\.armed\)/, 'بالسلاح الزر الأيسر يطلق، ما يحفر');
  assert.match(play, /if \(cars && cars\.driving\) \{ cars\.leave\('نزلت من السيارة\.'\); return true; \}/, 'F ينزّلك من السيارة');
  assert.match(play, /if \(gear && gear\.riding\) \{ gear\.dismount\(\);/, 'ومن الحيوان (الديناصور أبو رقبة يُركب)');
  assert.match(play, /if \(onlyUse\) return false;/, 'F ما يحط مكعب');
  assert.match(play, /st\.slide = 0\.75/, 'C وأنت تركض: انزلاق');
  assert.match(read('shared/life.js'), /atkCool <= 0 && !st\.armed\)/, 'بالسلاح الضغطة تطلق، ما تضرب باليد');
  // the module, the items, the hand, the recipes, the gift
  const bl = read('shared/blaster.js');
  for (const k of ["a === 'melee'", "a === 'throw'", "a === 'reload'", 'l.hurtEntity(hit1.e, g.dmg)', "how === 'use'", 'GIFT.cells']) assert.ok(bl.includes(k), k);
  assert.ok(!/hurtPlayer|share\.players/.test(bl), 'ما تصيب لاعب ثاني أبد');
  const kit = read('shared/kit.js');
  for (const [k, n] of [['PISTOL: 304', 'مسدس الضوء'], ['BLASTER: 305', 'رشّاش بلّوري'], ['CELLS: 306', 'خلايا طاقة'], ['GRENADE: 307', 'قنبلة بلّورية']]) assert.ok(kit.includes(k) && kit.includes(n), n);
  assert.match(read('shared/held.js'), /pose\(aim, kick, swing\)/);
  assert.match(read('shared/craft.js'), /out: K\.BLASTER/);
  assert.match(read('shared/bag.js'), /createBlaster\(\{ play, kit, world: o\.world \}\)/);
  assert.ok(read('sw.js').includes('shared/blaster.js') && read('sw.js').includes('shared/blaster-rules.js'), 'تشتغل بدون نت');
});

test('الصالة تتبع العالم المختار: الخلفية والمخلوق والجزر الطايرة والسيارة', () => {
  const lb = read('shared/lobby.js');
  for (const [w, m, isles] of [['kawkab', 'fox', "'crystal', 'crystal'"], ['waha', 'camel', "'palm', 'dune'"], ['barari', '\\(\\) => horse\\(\\)', "'tree', 'palm'"], ['dhalam', 'wolf', "'rock', 'rock'"], ['dino', 'fangKing', "'volcano', 'palm'"]]) assert.match(lb, new RegExp(`${w}: \\{ make: ${m}, h: [\\d.]+, isles: \\[${isles}\\] \\}`), w);
  assert.match(lb, /import \{ fox, camel, horse, wolf \} from '\.\/beasts\.js';/, 'مخلوقات اللعبة نفسها');
  const html = read('index.html');
  assert.match(html, /lobby\.hero\.ride\(sports \? 'sport' : CAR\[worldOf\(p\)\]\); lobby\.hero\.world\(worldOf\(p\)\);/, 'اختيار البطاقة يغيّر كل شي');
  assert.match(html, /\$\('\[data-bg\]'\)\.src = '\.\/previews\/' \+ worldOf\(p\) \+ '\.webp';/, 'والخلفية صورة العالم');
});

test('«مدينتك الحقيقيّة»: صور الأرض تنرسم بترشيح الزوايا (anisotropy) عشان ما تتغبّش من كاميرا المطاردة، بلا طلبات زيادة', () => {
  const h = read('extras/real3d.html');
  assert.match(h, /tiles\.addEventListener\('load-model'[\s\S]{0,400}m\.map\.anisotropy = aniso/);
  assert.match(h, /renderer\.capabilities\.getMaxAnisotropy\(\)/);
  // Google يحاسب على فتحة الخريطة لا على عدد القطع: أدقّ قطعه وقت القيادة بلا كلفة زيادة (v-blockworld-map-detail)
  assert.match(h, /const FINE = matchMedia\('\(pointer: coarse\)'\)\.matches \? 2 : 1, WIDE = 8;/);
  assert.match(h, /if \(tiles\) tiles\.errorTarget = FINE;/);
  assert.match(h, /camGoal\.set\(p\.x - fx \* 12\.5, p\.y \+ 6, p\.z - fz \* 12\.5\);/, 'الكاميرا أعلى شوي');
});

test('«مدينتك الحقيقيّة»: ضغطة بعيدة عن وسط المدينة تنزّل السيّارة على أقرب شارع للوسط، بين المباني', () => {
  const h = read('extras/real3d.html');
  assert.match(h, /if \(Math\.hypot\(h\.point\.x, h\.point\.z\) > 1500\) \{/, 'أبعد من ١٥٠٠ م عن الوسط');
  assert.match(h, /for \(const ln of \(life\.state\.lanes \|\| \[\]\)\)/, 'من شوارع الزحمة نفسها');
  assert.match(h, /DRV\.heading = laneHeading != null \? laneHeading : Math\.atan2\(f\.x, f\.z\);/, 'ووجهها مع الشارع');
  assert.match(h, /say\(snapped \? T\('نزّلنا سيّارتك في وسط المدينة بين المباني'/, 'ويقول للاعب');
});

test('«مدينتك الحقيقيّة»: مدن العالم — ٣٠ مدينة وأكثر، كلها تنبني كاملة (الخليج من مربّعاتها المحفوظة والباقي من خارطة العالم)', () => {
  const h = read('extras/real3d.html');
  for (const c of ['نيويورك — مانهاتن', 'لندن — وسط المدينة', 'طوكيو — شينجوكو', 'سان فرانسيسكو', 'دبي — المارينا', 'الرياض — العليا']) assert.ok(h.includes(c), c);
  const places = h.slice(h.indexOf('const PLACES = ['), h.indexOf('];', h.indexOf('const PLACES = [')));
  for (const m of places.matchAll(/lat: (-?[\d.]+), lon: (-?[\d.]+), h: (\d+), d: (\d+), az: (\d+)/g)) assert.ok(Math.abs(+m[1]) <= 85 && Math.abs(+m[2]) <= 180 && +m[3] > 100 && +m[4] > 300, 'إحداثيات معقولة');
  assert.ok([...places.matchAll(/\blat: /g)].length >= 30, 'على الأقلّ ٣٠ مدينة (المالك ٢ ديسمبر)');
  for (const c of ['باريس — برج إيفل', 'القاهرة — وسط البلد', 'سيدني — دار الأوبرا', 'جدّة — الكورنيش', 'كوالالمبور — البرجان']) assert.ok(h.includes(c), c);
  for (const line of places.split('\n').filter((l) => /\blat: /.test(l))) assert.ok(/flat: true|world: true/.test(line), 'كل مدينة مبنيّة من الصفر: ' + line.slice(0, 60));
  assert.ok(h.includes('if (selfBuilt(p)) { buildFlat(p); return; }'));
});

test('v-blockworld-sky-high: الطيران بلا سقف ولا يوقف بروحه، وفوق العالم الهواء يخفّ شوي شوي وأسرع كل ما ارتفعت', () => {
  const play = read('shared/play.js');
  assert.ok(!/sy \+ 40/.test(play), 'ما في سقف للطيران');
  const k = read('styles/kawkab/main.js');
  assert.ok(!/s\.flying \? 2\.2/.test(k) && !/onEmpty: \(s\) => \{ if \(s\.flying\) play\.setFlying\(false\)/.test(k), 'طاقة البدلة ما توقّف الطيران');
  assert.match(k, /key: 'o2', thin: true/, 'في «كوكب» الهواء الخفيف ياخذ من أكسجين البدلة');
  const v = read('shared/vitals.js');
  const from = Number(/export const THIN_FROM = (\d+);/.exec(v)[1]);
  const rate = new Function('return ' + /export const thinRate = (\(h\) => [^;]+);/.exec(v)[1])();
  assert.equal(from, 6);
  assert.equal(rate(0), 0, 'تحت الخط ما يخفّ');
  assert.ok(rate(1) > 0 && rate(1) < 0.5, 'أوّله شوي: ' + rate(1));
  assert.ok(rate(100) > rate(20) && rate(20) > rate(1), 'كل ما ارتفعت أسرع');
  assert.ok(100 / rate(20) > 60, 'عشرين فوق: أكثر من دقيقة هواء (' + Math.round(100 / rate(20)) + ' ث)');
  assert.match(v, /if \(n\.thin && high > 0\) d = -\(n\.drain \+ rate\);/, 'فوق، القاعدة ما تعبّي الأكسجين');
  assert.match(v, /airNow \+ \(high > 0 \? -rate : 10\) \* dt/, 'تحت يرجع يتعبّى');
  assert.match(v, /if \(airNow <= 0\) \{ starving = true;/, 'الهواء صفر = الصحة تنزل');
  assert.match(v, /airNum\.textContent = n \+ '%'/, 'العدّاد نصّ لا HTML');
});

test('v-blockworld-caves: ثلاث كهوف في اليوم متباعدة، وصندوق كنز في آخر كل ممرّ، واللي انفتح يبقى فاضي لين بكرة', () => {
  const cave = read('shared/cave.js');
  assert.match(cave, /avoid\.some\(\(m\) => Math\.hypot\(m\.x - x, m\.z - z\) < 36\)/, 'كل كهف بعيد عن الثاني');
  assert.match(cave, /pockets\.push\(/);
  const adv = read('shared/adventure.js');
  assert.match(adv, /for \(let i = 1; i <= 2; i\+\+\)/, 'كهفين زيادة على كهف اليوم');
  assert.match(adv, /'cave\|' \+ worldKey \+ '\|' \+ today \+ '\|' \+ i/, 'نفس الكهوف للكل في نفس اليوم');
  assert.match(adv, /caveBoxKey = 'bw-cavebox-' \+ worldKey \+ '-' \+ today/);
  assert.match(adv, /if \(caveOpened\.has\(k\)\) continue;/, 'اللي انفتح ما يرجع يتعبّى');
  assert.match(adv, /لقيت كنز الكهف!/);
  assert.match(adv, /for \(const cv of caves\)/, 'كل الكهوف على الخريطة');
  assert.match(read('shared/gadgets.js'), /for \(const cv of adv\.caves/, 'وعلى خريطة اليد');
});

test('«مدينتك الحقيقيّة»: مباني مدن الخليج مجسّمة من OpenStreetMap — نفس الخارطة: المكان والقاعدة والارتفاع من البيانات', async () => {
  const O = await esm('extras/real3d-osm.js');
  // الارتفاع: المسجّل أوّلًا، ثمّ الأدوار، ثمّ تقدير من النوع (ثابت لنفس المبنى)
  assert.deepEqual(O.heightOf({ building: 'yes', height: '828' }), { h: 828, real: true });
  assert.deepEqual(O.heightOf({ building: 'yes', height: '45,5 m' }), { h: 45.5, real: true });
  assert.equal(O.heightOf({ building: 'apartments', 'building:levels': '10' }).h, 10 * O.FLOOR_M + 1);
  const est = O.heightOf({ building: 'house' }, 77); assert.ok(est.real === false && est.h >= 5 && est.h <= 10 && est.h === O.heightOf({ building: 'house' }, 77).h);
  // ردّ Overpass: طريق وعلاقة، بلا تكرار آخر نقطة، وبلا اللي تحت الأرض
  const sq = [{ lat: 25, lon: 55 }, { lat: 25, lon: 55.001 }, { lat: 25.001, lon: 55.001 }, { lat: 25.001, lon: 55 }, { lat: 25, lon: 55 }];
  const got = O.compactBuildings({ elements: [
    { type: 'way', id: 1, tags: { building: 'yes', height: '30' }, geometry: sq },
    { type: 'way', id: 2, tags: { building: 'yes', location: 'underground' }, geometry: sq },
    { type: 'way', id: 3, tags: { highway: 'residential' }, geometry: sq },
    { type: 'relation', id: 4, tags: { building: 'office', type: 'multipolygon' }, members: [{ type: 'way', role: 'outer', geometry: sq }, { type: 'way', role: 'inner', geometry: sq }] },
  ] });
  assert.deepEqual(got.b.map((x) => x.id), [1, 4]); assert.equal(got.b[0].p.length, 4); assert.equal(got.b[0].h, 30);
  assert.equal(O.compactRoads({ elements: [{ type: 'way', tags: { highway: 'primary', oneway: 'yes' }, nodes: [1, 2], geometry: sq.slice(0, 2) }] }).ways[0].o, 1);
  // الهندسة: مربّع ١٠×١٠ بارتفاع ٢٠ = ٤ جدران وسطح، والجدران لبرّا، والسطح لفوق
  const g = O.prism([[0, 0], [10, 0], [10, 10], [0, 10]], 5, 20);
  assert.equal(g.wall.pos.length, 4 * 4 * 3); assert.equal(g.wall.idx.length, 4 * 6); assert.equal(g.roof.idx.length, 2 * 3);
  assert.deepEqual(g.wall.nor.slice(0, 3), [0, 0, -1], 'أول جدار (على z=0) وجهه لبرّا');
  assert.ok(g.roof.pos.every((v, i) => i % 3 !== 1 || v === 25), 'السطح على ارتفاع المبنى فوق أرضه');
  assert.deepEqual(O.prism([[0, 10], [10, 10], [10, 0], [0, 0]], 5, 20).wall.nor.slice(0, 3), g.wall.nor.slice(0, 3).map((v) => v || 0).length ? [0, 0, -1] : [], 'واتجاه الرسم المعكوس يتصلّح');
  assert.equal(O.triangulate([[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]]).length, 4 * 3, 'شكل L = ٤ مثلّثات');
  assert.ok(O.prism([[0, 0], [40, 0], [40, 40], [0, 40]], 0, 828).wall.pos.length === 4 * 4 * 4 * 3, 'فوق ٢٥٠ م يضيق لفوق على أربع درجات');
  // الجلب: الخادم أوّلًا للشوارع، وإن رفضوه (٤٢٩) فالمتصفّح نفسه؛ والمباني من المتصفّح
  const calls = [];
  const f = async (url) => { calls.push(String(url)); if (String(url).includes('api/system')) return { ok: false, status: 502, json: async () => ({ error: 'overpass_unavailable' }) }; return { ok: true, json: async () => ({ elements: [{ type: 'way', tags: { highway: 'primary' }, nodes: [], geometry: sq.slice(0, 2) }] }) }; };
  O.forgetKept();          // مكان مو من مدن القائمة المحفوظة (v-blockworld-city-data): الخادم ثمّ المتصفّح
  const roads = await O.roadsNear(25.5, 55.5, 700, f);
  assert.equal(roads.ways.length, 1); assert.ok(calls[0] === './data/city/cities.json' && calls[1] === './data/index.json' && calls[2].includes('api/system?action=osm') && calls[3] === O.MIRRORS[0], 'المدن الكاملة، ثمّ المحفوظ، ثمّ الخادم، ثمّ المتصفّح مباشرة');
  O.forgetKept();
  assert.equal((await O.buildingsNear(25, 55, 900, async () => ({ ok: true, json: async () => ({ elements: [{ type: 'way', id: 9, tags: { building: 'yes' }, geometry: sq }] }) }))).b.length, 1);
  assert.equal(await O.overpass('x', async () => ({ ok: false })), null, 'كل الخوادم رفضت: null بلا خطأ');
  // الوصل في الصفحة
  const h = read('extras/real3d.html'), bl = read('extras/real3d-build.js'), life = read('extras/real3d-life.js');
  assert.equal((h.match(/flat: true/g) || []).length, 5, 'مدن الخليج الخمس تنبني مبانيها');
  assert.match(h, /const build = initBuildings\(\{ THREE, scene, groundAt, toLocal: life\.toLocal, say, T \}\);/);
  assert.match(h, /if \(typeof build !== 'undefined'\) build\.onPlace\(p\);/);
  assert.match(h, /ray\.intersectObjects\(\[\.\.\.visibleMeshes\(\), build\.group\], true\)\[0\]/, 'السيّارة تصدم في المباني المبنيّة');
  assert.match(bl, /if \(!p \|\| !p\.flat \|\| S\.stream\) return;/, 'المدن اللي عند Google مبانيها ما ينبني فوقها شي (والمدينة الكاملة تجي مبانيها مع مربّعاتها)');
  assert.match(bl, /groundAt\(b\.cx, b\.cz, 1500\)/, 'كل مبنى على الأرض المصوّرة تحته');
  assert.match(life, /roadsNear\(p\.lat, p\.lon, radius \|\| 700\)/, 'الزحمة والمشاة: الشوارع بنفس الطريق');
  assert.match(life, /ctx\.roads \? await Promise\.resolve\(ctx\.roads\(p\.lat, p\.lon, radius \|\| 700\)\)/, 'وفي المدن المبنيّة من نفس مربّعاتها');
  assert.ok(!read('sw.js').includes('extras/'), 'صفحات extras تحتاج النت أصلًا (الخرائط): ما تنحفظ للعب بدون نت، فكل تحديث لها يوصل على طول');
});

test('قاعة الشخصيات وأبطال الواحة: خمسة عشر شخصية جديدة بأسماء عربية، تنعرض حول الواحة، و«اختيار الشخصية» يلبسها', async () => {
  const { OUTFITS, PACKS, cleanLook } = await esm('shared/outfits.js');
  const oasis = OUTFITS.filter((o) => o.pack === 'oasis');
  assert.equal(oasis.length, 15);
  assert.ok(PACKS.some(([k, n]) => k === 'oasis' && n === 'أبطال الواحة'));
  for (const o of oasis) {
    assert.ok(o.free, o.key + ' متاحة من البداية');
    assert.ok(/^[؀-ۿ\s]+$/.test(o.name), o.name + ': الاسم عربي');
    const c = cleanLook(o.c);
    assert.ok(c && c.shirt === o.c.shirt, o.key + ' يوصل شكلها للربع في الغرف');
    for (const k of ['hatShape', 'tail', 'crest', 'holds', 'face']) if (o.c[k]) assert.equal(c[k], o.c[k], o.key + '.' + k + ' ما ينحذف في الطريق');
  }
  assert.equal(new Set(OUTFITS.map((o) => o.key)).size, OUTFITS.length, 'ما في مفتاح مكرّر');
  for (const n of ['محارب الكريستال', 'رحّالة الواحة', 'جندي الديناصور', 'كشّاف الجليد', 'نينجا الضوء', 'المغامر', 'جندي الدرع', 'نينجا الظل', 'ساحرة الواحة', 'ميكانيكي الجليد', 'فارسة السايبر', 'بدوي الرمال']) assert.ok(oasis.some((o) => o.name === n), n);
  // the new parts of the figure
  const av = read('shared/avatar.js');
  for (const h of ['ghutra', 'turban', 'dino', 'cowboy', 'spikes']) assert.match(av, new RegExp(`HG\\('${h}'\\)`), h);
  assert.match(av, /tail\.visible = !!c\.tail;/);
  // the hall
  const lb = read('shared/lobby.js'), html = read('index.html');
  const { HALL_SLOTS } = { HALL_SLOTS: JSON.parse('[' + /export const HALL_SLOTS = \[([\s\S]*?)\];/.exec(lb)[1] + ']') };
  assert.equal(HALL_SLOTS.length, 15, 'خمسة عشر منصّة');
  assert.match(lb, /export function createHall\(canvas, \{ onPick \} = \{\}\)/);
  assert.match(html, /<div class="hl" hidden role="dialog" aria-label="قاعة الشخصيات">/);
  for (const t of ['اختيار الشخصية', 'كل الشخصيات']) assert.ok(html.includes(t), t);
  assert.match(html, /\$\('\.hl-pick'\)\.addEventListener\('click', \(\) => \{ window\.__bwLooks\.set\(hallKey\); closeHall\(\); \}\);/, '«اختيار الشخصية» يلبسها ويرجع للصالة');
  assert.match(html, /return \[\.\.\.L\.filter\(\(o\) => o\.pack === 'oasis'\), \.\.\.L\.filter\(\(o\) => o\.pack !== 'oasis'\)\];/, 'أبطال الواحة أول صفحة');
  assert.match(html, /if \(!window\.__bwLooks \|\| matchMedia\('\(orientation: portrait\)'\)\.matches\) return false;/, 'الجوال بالطول: القائمة بدل القاعة');
  assert.match(html, /lobby\.hall\.dispose\(\); lobby\.hall = null;/, 'القاعة تفكّ الرسم قبل ما يفتح العالم');
  const visible = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
  for (const bad of ['CP', 'Rank', 'باتل رويال', 'مصنف', 'ربط الحساب']) assert.ok(!new RegExp('>[^<]*' + bad).test(visible), 'ما فيه ' + bad);
});

test('الترسانة: خمسة عشر سلاح بأسماء عربية، كل واحد له غرض ومجسّم، و«تجهيز السلاح» يعطيه في كل عالم', async () => {
  const R = await esm('shared/blaster-rules.js');
  const keys = Object.keys(R.GUNS);
  assert.equal(keys.length, 15);
  assert.equal(new Set(keys.map((k) => R.GUNS[k].id)).size, 15, 'لكل سلاح غرض في الحقيبة');
  const kit = read('shared/kit.js'), craft = read('shared/craft.js'), models = read('shared/gunmodels.js');
  for (const k of keys) {
    const g = R.GUNS[k];
    assert.ok(/^[؀-ۿ\s]+$/.test(g.name) && g.kind, g.name + ': الاسم عربي');
    assert.ok(kit.includes(`gun: '${k}', model: '${k}'`), k + ' في الحقيبة ومجسّمه في اليد');
    assert.ok(new RegExp(`^  ${k}: \\{ body:`, 'm').test(models), k + ' له مجسّم');
    assert.ok(g.mag >= 1 && g.dmg > 0 && g.rate > 0 && g.range >= 10);
  }
  for (const n of ['GUN_SMG', 'GUN_SNIPER', 'GUN_LAVA', 'GUN_LMG', 'GUN_GRAVITY', 'GUN_LBOW', 'GUN_SCATTER', 'GUN_ROCKET', 'GUN_BREAKER', 'GUN_HAWK', 'GUN_FROST', 'GUN_MIRAGE', 'GUN_RAILGUN']) assert.ok(craft.includes('out: K.' + n), n + ' ينصنع عند الطاولة');
  // each has its own way
  assert.ok(R.GUNS.scatter.pellets === 10 && R.GUNS.lava.pellets === 7, 'بنادق الرشّ: كذا شعاع في الطلقة');
  assert.ok(R.GUNS.sniper.zoom > R.AIM.zoom && R.GUNS.hawk.zoom > R.AIM.zoom, 'القنّاصات تقرّب أكثر');
  assert.ok(R.GUNS.rocket.proj === 'rocket' && R.GUNS.mirage.proj === 'nade' && R.GUNS.rocket.blast > 0);
  assert.ok(R.GUNS.railgun.pierce && R.GUNS.breaker.breaks > 0 && R.GUNS.gravity.push > 0);
  assert.equal(R.reloadOf(R.GUNS.pistol), R.RELOAD_S); assert.equal(R.reloadOf(R.GUNS.lmg), 3);
  // a shot that goes through: every creature in its line, nearest first, never a befriended one
  const cow = (z, extra) => ({ x: 0, y: 0, z, hp: 10, k: { radius: 0.6, height: 1.4 }, ...extra });
  const line = [cow(-9), cow(-5), cow(-7, { tamed: true }), cow(-30)];
  const all = R.rayHitAll({ x: 0, y: 0.7, z: 0 }, { x: 0, y: 0, z: -1 }, line, 20);
  assert.deepEqual(all.map((h) => h.e.z), [-5, -9], 'يخترق الاثنين، والجدار يوقفه قبل الثالث، وحيوانك ما ينصاب');
  // the wiring
  const bl = read('shared/blaster.js'), play = read('shared/play.js'), html = read('index.html');
  for (const k of ['g.proj', 'g.pierce ? rayHitAll', 'g.pellets || 1', 'g.breaks && play.breakHit', 'LOADOUT_KEY', "reloadOf(g)"]) assert.ok(bl.includes(k), k);
  assert.ok(!/hurtPlayer|share\.players/.test(bl), 'ولا سلاح يصيب لاعب');
  assert.match(play, /breakHit\(h\) \{ if \(!h \|\| h\.y <= 0 \|\| !world\.inb\(h\.x, h\.y, h\.z\) \|\| world\.get\(h\.x, h\.y, h\.z\) !== h\.id \|\| \(o\.canBreak && o\.canBreak\(h\.id, h\.x, h\.y, h\.z\) === false\)\) return false;/, 'كاسر المكعبات يحترم اللي ما ينكسر');
  assert.match(read('shared/held.js'), /gunOn = !!\(tool && tool\.gun\);/);
  assert.match(html, /<div class="ar" hidden role="dialog" aria-label="الترسانة">/);
  for (const t of ['الترسانة - 15 سلاحًا', 'تجهيز السلاح']) assert.ok(html.includes(t), t);
  assert.match(html, /\$\('\.ar-pick'\)\.addEventListener\('click', \(\) => \{ try \{ localStorage\.setItem\(LOAD, armKey\); \}/, '«تجهيز السلاح» يحفظ الاختيار');
  assert.match(html, /data-go="armory"/); assert.match(html, /lobby\.arm\.dispose\(\); lobby\.arm = null;/);
  assert.ok(read('sw.js').includes('shared/gunmodels.js') && read('sw.js').includes('shared/armory.js'), 'تشتغل بدون نت');
});

test('«مدينتك الحقيقيّة»: شوارع ومباني كل مدينة محفوظة في اللعبة، وتنقرأ منها أول شي بدون أي خادم', async () => {
  const O = await esm('extras/real3d-osm.js');
  const html = read('extras/real3d.html');
  const places = [...html.matchAll(/ar: '([^']+)', en: '[^']+', flat: true, lat: (-?[\d.]+), lon: (-?[\d.]+)/g)].map((m) => ({ ar: m[1], flat: true, lat: +m[2], lon: +m[3] }));
  assert.equal(places.length, 5, 'مدن الخليج الخمس لها بياناتها المحفوظة (والباقي من خارطة العالم)');
  const index = JSON.parse(read('extras/data/index.json'));
  for (const p of places) {
    const key = O.keptKey(p.lat, p.lon);
    assert.ok(index.includes(key), p.ar + ' في الفهرس');
    const d = JSON.parse(read('extras/data/osm-' + key + '.json'));
    assert.ok(d.ways.length > 100, p.ar + ': شوارعها محفوظة (' + d.ways.length + ')');
    assert.match(d.source, /OpenStreetMap/);
    if (p.flat) {
      assert.ok(d.b.length > 100, p.ar + ': مبانيها محفوظة (' + d.b.length + ')');
      for (const b of d.b.slice(0, 50)) { assert.ok(b.h > 1 && b.h < 1200 && b.p.length >= 3); assert.ok(Math.abs(b.p[0][0] - p.lat) < 0.03 && Math.abs(b.p[0][1] - p.lon) < 0.03, 'المبنى في مدينته (٢٫٢ كم حول الوسط)'); }
    } else assert.equal(d.b.length, 0, p.ar + ': مبانيها عند Google، ما ننبني فوقها');
  }
  // the page reads what is kept first: no server and no Overpass for a city of the list
  const asked = [];
  const f = async (url) => { asked.push(String(url)); if (String(url).endsWith('data/index.json')) return { ok: true, json: async () => index }; if (/data\/osm-/.test(String(url))) return { ok: true, json: async () => ({ ways: [{ t: 'primary', o: 0, n: [], p: [[25.079, 55.139], [25.0795, 55.139]] }, { t: 'primary', o: 0, n: [], p: [[25.09, 55.15], [25.0905, 55.15]] }], b: [{ id: 1, h: 30, real: true, t: 'yes', name: '', p: [[25.079, 55.139], [25.079, 55.1391], [25.0791, 55.1391]] }, { id: 2, h: 40, real: true, t: 'yes', name: '', p: [[25.09, 55.15], [25.09, 55.1501], [25.0901, 55.1501]] }] }) }; return { ok: false, status: 502, json: async () => ({}) }; };
  O.forgetKept();
  assert.equal((await O.roadsNear(25.079, 55.139, 700, f)).ways.length, 1, 'الشوارع اللي في دائرة النقطة بس');
  assert.equal((await O.buildingsNear(25.079, 55.139, 500, f)).b.length, 1, 'والمباني كذا');
  // driving on a highway far from the middle (the owner's shot, 1 December: Sheikh Zayed Road, no building round the car): still inside the city, still kept
  assert.deepEqual((await O.buildingsNear(25.09, 55.15, 500, f)).b.map((x) => x.id), [2], 'حول السيّارة على الشارع البعيد مباني');
  assert.equal((await O.roadsNear(25.09, 55.15, 500, f)).ways.length, 1);
  assert.ok(asked.every((u) => u.startsWith('./data/')), 'ولا طلب لخادم: ' + asked.join(' '));
  assert.equal(asked.filter((u) => /osm-/.test(u)).length, 1, 'ملف المدينة ينقرأ مرة وحدة للشوارع والمباني');
  // away from the list's cities (driving far): the old way, the server then the browser
  asked.length = 0;
  assert.equal(await O.roadsNear(25.5, 55.5, 700, f), null);
  assert.ok(asked.some((u) => u.includes('api/system?action=osm')) && asked.some((u) => u === O.MIRRORS[0]));
  O.forgetKept();
  assert.match(html, /' · © OpenStreetMap'/, 'نسبة البيانات لأصحابها ظاهرة');
  assert.match(read('tools/citydata.cjs'), /api\.openstreetmap\.org\/api\/0\.6\/map\?bbox=/);
});

test('«مدينتك الحقيقيّة»: أجزاء المبنى وألوانه وأسقفه من الخارطة — برج خليفة درجات مو عمود', async () => {
  const O = await esm('extras/real3d-osm.js');
  assert.equal(O.colourOf('#AABBCC'), '#aabbcc'); assert.equal(O.colourOf('#abc'), '#aabbcc'); assert.equal(O.colourOf('Beige'), '#e0d2b4'); assert.equal(O.colourOf('javascript:1'), '', 'لون غريب ينرفض');
  assert.equal(O.minHeightOf({ min_height: '120' }), 120); assert.equal(O.minHeightOf({ 'building:min_level': '10' }), 10 * O.FLOOR_M); assert.equal(O.minHeightOf({}), 0);
  const sq = (lat, lon, d) => [{ lat, lon }, { lat, lon: lon + d }, { lat: lat + d, lon: lon + d }, { lat: lat + d, lon }, { lat, lon }];
  const got = O.compactBuildings({ elements: [
    { type: 'way', id: 1, tags: { building: 'yes', height: '828' }, geometry: sq(25, 55, 0.001) },                                                // الحدود: تنشال لأن لها أجزاء
    { type: 'way', id: 2, tags: { 'building:part': 'yes', height: '300', 'building:colour': '#c0c8d0' }, geometry: sq(25.0002, 55.0002, 0.0004) },
    { type: 'way', id: 3, tags: { 'building:part': 'yes', height: '828', min_height: '300', 'roof:shape': 'cone' }, geometry: sq(25.0003, 55.0003, 0.0002) },
    { type: 'way', id: 4, tags: { building: 'yes', height: '20' }, geometry: sq(25.01, 55.01, 0.0005) },                                          // مبنى عادي بعيد: يبقى
  ] });
  assert.deepEqual(got.b.map((x) => x.id), [2, 3, 4], 'حدود المبنى اللي له أجزاء تنشال');
  assert.equal(got.b[0].c, '#c0c8d0'); assert.equal(got.b[1].mh, 300); assert.equal(got.b[1].rs, 'cone'); assert.equal(got.b[1].part, true); assert.equal(got.b[2].mh, 0);
  assert.equal(O.compactBuildings({ elements: [{ type: 'way', id: 5, tags: { 'building:part': 'yes', height: '10', min_height: '50' }, geometry: sq(25, 55, 0.0005) }] }).b[0].mh, 0, 'بداية أعلى من القمة تنهمل');
  // a roof that rises to a point: every face looks up, and its top is above the walls
  const g = O.prism([[0, 0], [10, 0], [10, 10], [0, 10]], 100, 20, 3.2, O.FLOOR_M, 6);
  assert.equal(g.roof.idx.length, 4 * 3, 'سقف هرمي: أربع مثلّثات');
  for (let i = 1; i < g.roof.nor.length; i += 3) assert.ok(g.roof.nor[i] > 0, 'وجه السقف لفوق');
  assert.equal(Math.max(...g.roof.pos.filter((v, i) => i % 3 === 1)), 126, 'القمّة فوق الجدار بالارتفاع المطلوب');
  assert.equal(O.roofPeak('dome'), 0.5); assert.equal(O.roofPeak('flat'), 0);
  // the kept data carries them: Burj Khalifa's tiers, and the parts that start high
  const dt = JSON.parse(read('extras/data/osm-25.197-55.274.json'));
  assert.ok(dt.b.filter((x) => x.part).length > 50, 'أجزاء برج خليفة والأبراج حوله');
  assert.ok(dt.b.some((x) => x.h > 800), 'برج خليفة بارتفاعه (828)'); assert.ok(dt.b.filter((x) => x.mh > 0).length > 5);
  const bl = read('extras/real3d-build.js');
  assert.match(bl, /prism\(b\.pts, y \+ mh - sink, b\.h - mh \+ sink, tower \? BAY \* 0\.6 : BAY, FLOOR_M, peak\)/, 'الجزء العالي يبدأ من ارتفاعه');
  assert.match(bl, /b\.c \|\| \(tower \? GLASS : WALLS\)\[k % 7\]/, 'لون الخارطة إن انكتب');
});

test('«مدينتك الحقيقيّة»: المباني تنبني بسرعة وما تعلّق — الشعاع على القطع المرئيّة بس، شعاع واحد في الإطار، والأرض تنحفظ', () => {
  const h = read('extras/real3d.html'), bl = read('extras/real3d-build.js');
  assert.match(h, /tiles\.group\.traverseVisible\(\(o\) => \{ if \(o\.isMesh\) visMeshes\.push\(o\); \}\);/, 'القطع المرئيّة بس (المخفيّة تتفحّص بالشعاع بدون فايدة)');
  assert.match(h, /ray\.intersectObjects\(visibleMeshes\(\), false\)\[0\]/);
  assert.ok(!/ray\.intersectObject\(tiles\.group, true\)\[0\];\s*\n\s*return h \? h\.point\.y : null;\s*\n\}\nasync function openGarage/.test(h), 'groundAt ما عاد يفحص كل المجموعة');
  assert.match(bl, /const CELL = 100, RING = /, 'الأرض تنحفظ لكل ١٠٠ م، وجار المكان يعطي ارتفاعه');
  assert.match(bl, /rayLeft--; y = groundAt\(b\.cx, b\.cz, 1500\);/, 'شعاع واحد في الإطار');
  assert.match(bl, /miss\.set\(key, clock \+ 1\.5\)/, 'مكان ما نزلت أرضه ما نعيد عليه الشعاع كل إطار');
  assert.match(bl, /for \(let i = S\.queue\.length - 1; i >= 0 && looked < 200 && performance\.now\(\) - t0 < budget;/, 'الوقت المحدّد للإطار');
  assert.match(bl, /ground\.clear\(\); miss\.clear\(\);/, 'مدينة جديدة: الأرض تنمسح');
});

test('«مدينتك الحقيقيّة»: اللعبة ما تعلّق — أشعة الأرض خفيفة (المرئيّ بس، شعاعان للزحمة، شعاع للمباني) والمباني تتمهّل لو الإطار بطيء', () => {
  const h = read('extras/real3d.html'), bl = read('extras/real3d-build.js'), life = read('extras/real3d-life.js');
  assert.match(h, /function visibleMeshes\(\) \{/);
  assert.match(h, /ray\.intersectObjects\(\[\.\.\.visibleMeshes\(\), build\.group\], true\)\[0\]/, 'تصادم السيّارة على المرئيّ بس كل إطار');
  assert.match(h, /ground: \(x, z, y\) => groundAt\(x, z, y\), roads:/, 'الزحمة تستعمل نفس الدالّة الخفيفة');
  assert.match(life, /const groundAt = ctx\.ground \|\|/);
  assert.match(life, /for \(let k = 0; k < 2 && all; k\+\+\) \{/, 'شعاعان للأرض في الإطار للزحمة والمشاة (كانت ثمانية)');
  assert.match(bl, /const nowT = performance\.now\(\), slow = lastTick && nowT - lastTick > 45; lastTick = nowT;/, 'إطار بطيء: ما نزيد عليه');
  assert.match(bl, /rayLeft = slow \? 0 : 1;/); assert.match(bl, /budget = slow \? 2 : 6/);
});


test('«مدينتك الحقيقيّة»: مدن الخليج تنبني من الصفر — بحر بالتصويت، شوارع بحاراتها، نخل على الأرصفة، وبلا صور Google', async () => {
  const G = await esm('extras/real3d-ground.js');
  // نقطة داخل حلقة
  const sq = [[0, 0], [100, 0], [100, 100], [0, 100]];
  assert.ok(G.pointInRing(50, 50, sq) && !G.pointInRing(150, 50, sq));
  // البحر على يمين خطّ الساحل (البرّ على يساره): خطّ شمال-جنوب عند x = 0 يتّجه شمالًا (dz > 0): يمينه (-dz, dx) = x سالب → البحر غرب الخطّ؟ لا: يمينه x = -1 أي شرق… نفحصها بالقياس
  const N = 256, cell = 8, half = (N * cell) / 2, at = (x, z, m) => m.sea[Math.floor((z + half) / cell) * N + Math.floor((x + half) / cell)];
  const north = [[[0, -half - 50], [0, half + 50]]], m1 = G.seaMask(north, N, cell);
  assert.equal(at(-200, 0, m1), 1, 'يمين الخطّ الشمالي (x سالب في إحداثيّات المشهد) بحر'); assert.equal(at(200, 0, m1), 0, 'يساره برّ');
  // بذرة غلط على البرّ (خطّ قصير معكوس) ما تغرق الخريطة: التصويت يرفض منطقة البرّ
  const wrong = [[[0, -half - 50], [0, half + 50]], [[300, 0], [300, 40]], [[300, 40], [300, 80]]];
  const m2 = G.seaMask(wrong.concat(Array.from({ length: 6 }, (_, i) => [[0, -half + i * 300], [0, -half + i * 300 + 150]])), N, cell);
  assert.equal(at(-200, 0, m2), 1); assert.ok(!m2.leaked && m2.pct < 0.75, 'البرّ ما انسكب: ' + m2.pct);
  // شكل الشارع من نوعه وحاراته
  assert.equal(G.roadStyle('motorway', 0, true).lanes, 3); assert.equal(G.roadStyle('primary', 5, false).lanes, 5);
  assert.ok(G.roadStyle('footway').walk && !G.roadStyle('residential', 0, false).walk && G.roadStyle('service').marked === false);
  assert.ok(G.roadStyle('motorway', 4, true).width >= 4 * 3.4, 'العرض من الحارّات');
  // الشريط: عرضه المطلوب، وجهه لفوق، وv يتراكم بالمسافة
  const rb = G.ribbon([[0, 0], [0, 24]], 10, 0.5, 12);
  assert.equal(rb.pos.length, 12); assert.ok(Math.abs(Math.abs(rb.pos[0] - rb.pos[3]) - 10) < 1e-6 && rb.pos[1] === 0.5);
  assert.ok(Math.abs(rb.uv[5] - 2) < 1e-6, 'v = ٢٤ م / ١٢');
  const P = (i) => [rb.pos[i * 3], rb.pos[i * 3 + 2]], [p0, p1, p2] = [P(rb.idx[0]), P(rb.idx[1]), P(rb.idx[2])];
  assert.ok((p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]) > 0, 'الوجه لفوق (طبيعيّ المثلّث +y)');
  // نخل على جانبي الشارع بعيد عن محوره بالمسافة المطلوبة وثابت لنفس البذرة
  const tr = G.alongRoad([[0, 0], [0, 240]], 9, 24, 1, G.rngOf(5));
  assert.ok(tr.length >= 18 && tr.every(([x]) => Math.abs(Math.abs(x) - 9) < 1e-6), 'على جانبين، ٩ م من المحور');
  assert.deepEqual(G.alongRoad([[0, 0], [0, 240]], 9, 24, 0.5, G.rngOf(5)), G.alongRoad([[0, 0], [0, 240]], 9, 24, 0.5, G.rngOf(5)));
  // بيانات المدن الخمس فيها المساحات والساحل (والرياض بلا بحر) والشوارع فيها الحارّات
  const fs = require('fs'), idx = JSON.parse(fs.readFileSync('extras/data/index.json', 'utf8'));
  const d = (k) => JSON.parse(fs.readFileSync('extras/data/osm-' + k + '.json', 'utf8'));
  for (const k of ['25.079-55.139', '25.197-55.274', '24.470-54.340', '24.711-46.674', '25.322-51.531']) { assert.ok(idx.includes(k)); const c = d(k); assert.ok(c.areas.length > 50 && Array.isArray(c.trees) && c.ways.some((w) => w.ln), k); }
  assert.ok(d('25.079-55.139').coast.length > 5 && d('25.322-51.531').coast.length > 5 && d('24.711-46.674').coast.length === 0);
  // الصفحة: مدن الخليج ما تحمّل Google ولا تطلب مفتاحًا، وتستعمل الأرض المبنيّة
  const h = fs.readFileSync('extras/real3d.html', 'utf8');
  assert.ok(h.includes('if (selfBuilt(p)) { buildFlat(p); return; }'), 'مبنيّة → بناء ذاتيّ قبل TilesRenderer');
  assert.ok(h.indexOf('if (selfBuilt(p)) { buildFlat(p)') < h.indexOf('tiles = new TilesRenderer()'));
  assert.ok(/!key && !selfBuilt\(PLACES\[i\]\)/.test(h), 'بلا مفتاح تشتغل المدن المبنيّة');
  assert.ok(h.includes("tiles.selfBuilt ? '© OpenStreetMap'"), 'الاعتماد بلا Google');
  for (const m of ['real3d-ground.js?v=2', 'initGround', 'makeCollider']) assert.ok(h.includes(m), m);
});

test('«مدينتك الحقيقيّة»: المدينة الكاملة بالمربّعات — تنبني حولك وتنشال اللي وراك، بحرها بعمقه، وأبراجها من بعيد', async () => {
  const fs = require('fs'), O = await esm('extras/real3d-osm.js');
  const list = JSON.parse(fs.readFileSync('extras/data/city/cities.json', 'utf8'));
  for (const n of ['dubai', 'abudhabi', 'riyadh', 'doha']) assert.ok(list.some((c) => c.name === n), n);
  const idx = JSON.parse(fs.readFileSync('extras/data/city/dubai/index.json', 'utf8')), city = { ...idx, tiles: new Set(idx.tiles) };
  // المربّعات حول المارينا: الأقرب أوّلًا، وكلها داخل الدائرة
  const near = O.tilesNear(city, 25.079, 55.139, 1500);
  assert.ok(near.length >= 4 && near[0].d === 0 && near.every((t, i) => !i || t.d >= near[i - 1].d), 'الأقرب أوّلًا');
  const t = JSON.parse(fs.readFileSync('extras/data/city/dubai/t_' + near[0].key + '.json', 'utf8'));
  assert.ok(t.b.length && t.ways.length, 'مربّع المارينا فيه مبانٍ وشوارع');
  // البحر بعمقه: مربّع على البحر فيه خلايا ضحلة وعميقة، وفكّ الضغط يعطي w×h خليّة
  const S = await esm('extras/real3d-stream.js');
  const seaTile = idx.tiles.map((k) => JSON.parse(fs.readFileSync('extras/data/city/dubai/t_' + k + '.json', 'utf8'))).find((x) => x.sea);
  const d = S.unRle(seaTile.sea); assert.equal(d.length, seaTile.sea.w * seaTile.sea.h); assert.ok(d.some((v) => v === 1) && d.some((v) => v >= 3), 'ضحل قرب الشاطئ وعميق بعيد');
  assert.deepEqual([...S.unRle({ w: 3, h: 2, r: '0,13,22' })], [0, 1, 1, 1, 2, 2], '«قيمة+عدد»');
  // الأبراج من بعيد: برج خليفة (أطول من ٨٠٠ م) في أبراج دبي
  const sky = JSON.parse(fs.readFileSync('extras/data/city/dubai/skyline.json', 'utf8'));
  assert.ok(sky.some((x) => x.h > 800) && sky.every((x) => x.k && x.h >= 40), 'برج خليفة من بعيد');
  // الصفحة: المدينة الكاملة أوّلًا، والمباني تجي مع مربّعاتها
  const h = fs.readFileSync('extras/real3d.html', 'utf8'), bl = fs.readFileSync('extras/real3d-build.js', 'utf8');
  assert.ok(h.includes('const streaming = await stream.start(p);') && h.includes('if (streaming) {') && h.includes("build.onPlace(p, { stream: true })") && h.includes('stream.update(viewFocus(f))'));
  assert.ok(/function addTile\(tile, list\)/.test(bl) && /function dropTile\(tile\)/.test(bl), 'مباني المربّع تنبني معه وتنشال معه');
});

test('«مدينتك الحقيقيّة» عالميّة: أيّ مدينة كاملة من خارطة العالم (قارئ المربّعات، التحويل، القصّ على حدود المربّع)', async () => {
  const M = await esm('extras/mvt.js'), Wd = await esm('extras/real3d-world.js');
  // أوامر الرسم: MoveTo(1) ثمّ LineTo(2) نقطتين ثمّ ClosePath
  const zz = (n) => (n << 1) ^ (n >> 31);
  const g = M.geometry([9, zz(10), zz(10), 18, zz(100), zz(0), zz(0), zz(100), 15]);
  assert.deepEqual(g, [[[10, 10], [110, 10], [110, 110], [10, 10]]]);
  // رقم المربّع ورجوعه
  const [x, y] = M.tileXY(48.8584, 2.2945, 14), [la, lo] = M.tileToLatLon(14, x, y, 2048, 2048, 4096);
  assert.ok(Math.abs(la - 48.8584) < 0.02 && Math.abs(lo - 2.2945) < 0.02, 'وسط المربّع قرب برج إيفل');
  // مبنى على حدّ المربّع ينقصّ (ما يطلع مرّتين)، وخطّ يطلع منه ينقصّ
  const c = Wd.clipToTile([[-50, 10], [50, 10], [50, 60], [-50, 60], [-50, 10]], 4096);
  assert.ok(c.every((q) => q[0] >= 0) && c.length === 4);
  assert.equal(Wd.clipLineToTile([[-100, 5], [-50, 5]], 4096).length, 0);
  // مربّع مصنوع: مبنى (ارتفاعه من الخارطة)، شارع رئيسيّ منحدر، حديقة، بحر
  const sq = (x0, y0, d) => [[x0, y0], [x0 + d, y0], [x0 + d, y0 + d], [x0, y0 + d], [x0, y0]];
  const layers = { building: { extent: 4096, features: [{ type: 3, props: { render_height: 120, render_min_height: 10 }, geom: [sq(100, 100, 200)] }] },
    transportation: { extent: 4096, features: [{ type: 2, props: { class: 'primary', ramp: 1, oneway: 1 }, geom: [[[0, 2000], [4096, 2000]]] }, { type: 2, props: { class: 'rail' }, geom: [[[0, 0], [10, 10]]] }] },
    park: { extent: 4096, features: [{ type: 3, props: { class: 'park' }, geom: [sq(1000, 1000, 500)] }] },
    water: { extent: 4096, features: [{ type: 3, props: { class: 'ocean' }, geom: [sq(3000, 3000, 900)] }] },
    poi: { extent: 4096, features: [{ type: 1, props: { class: 'museum', name: 'Louvre', 'name:ar': 'متحف اللوفر', rank: 1 }, geom: [[[500, 500]]] }] } };
  const d = Wd.convert(layers, 14, x, y);
  assert.equal(d.b.length, 1); assert.equal(d.b[0].h, 120); assert.equal(d.b[0].mh, 10);
  assert.equal(d.ways.length, 1, 'سكّة القطار مو شارع'); assert.equal(d.ways[0].t, 'primary_link'); assert.equal(d.ways[0].o, 1);
  assert.equal(d.areas[0].k, 'green'); assert.equal(d.water.length, 1); assert.equal(d.pois[0].n, 'متحف اللوفر');
  assert.equal(Wd.areaOf('landcover', { class: 'wood' }), 'forest'); assert.equal(Wd.areaOf('landuse', { class: 'industrial' }), 'industrial');
  // المصدر: المربّعات حول نقطة الأقرب أوّلًا
  const src = Wd.worldSource(async () => ({ ok: false }));
  const near = src.near(48.8584, 2.2945, 2300); assert.ok(near.length >= 4 && near[0].d === 0 && near.every((t, i) => !i || t.d >= near[i - 1].d));
  const r = src.rect(near[0].key); assert.ok(r.s < 48.8584 && r.n > 48.8584 && r.w < 2.2945 && r.e > 2.2945);
  // الصفحة تقرأ خارطة العالم للمدن اللي ما لها مربّعات محفوظة، والبيئة تسمح بالخارطة المجانيّة بلا مفتاح
  const st = read('extras/real3d-stream.js'); assert.ok(st.includes('worldSource()') && st.includes("const city = full ? citySource(full) : (world || (world = worldSource()));"));
  assert.ok(read('extras/real3d-world.js').includes("'https://tiles.openfreemap.org/planet'"));
});

test('«مدينتك الحقيقيّة» لعبة: سيّارات الكراج، المهمّات وجوائزها، والكلام النظيف مع الربع', async () => {
  const C = await esm('extras/real3d-cars.js'), P = await esm('extras/real3d-play.js'), N = await esm('extras/real3d-net.js');
  assert.ok(C.CARS.length >= 6 && C.CARS.some((c) => c.id === 'taxi'));
  // الجسم ناعم: المنحنى يمرّ بنقاطه، وأعلى نقطة في المقطع فوق خطّ الشبابيك، والعرض يضيق لفوق (الكابينة)
  assert.equal(C.curve([[0, 1], [1, 3]], 0.5), 2); assert.equal(C.curve([[0, 1], [1, 3]], -1), 1);
  const S = { L: 4.7, W: 1.84, top: [[0, 0.6], [0.5, 1.45], [1, 0.9]], bot: 0.3, wid: [[0, 1], [1, 1]], belt: 1.0 };
  const topP = C.bodyPoint(S, 0.5, Math.PI / 2), side = C.bodyPoint(S, 0.5, 0), upper = C.bodyPoint(S, 0.5, Math.PI / 3);
  assert.ok(Math.abs(topP[1] - 1.45) < 1e-6 && Math.abs(topP[0]) < 1e-4 && Math.abs(side[0] - 0.92) < 1e-6 && upper[0] < side[0], 'السقف فوق، والجنب أعرض من الكابينة');
  // الجائزة كاملة لو وصلت بنصّ الوقت، ونصّها لو وصلت آخره، والوقت يكبر مع المسافة
  assert.equal(P.prize(100, 10, 40), 100); assert.equal(P.prize(100, 40, 40), 50); assert.equal(P.prize(100, 30, 40), 75);
  assert.ok(P.allowFor(1000) > P.allowFor(500) && P.allowFor(0) === 20);
  assert.deepEqual(P.MISSIONS.map((m) => m.id), ['taxi', 'delivery', 'race', 'landmark']);
  // الكلام: الكلمات الممنوعة نجوم (كلمة كاملة بس، فـ«رزق» و«عكس» تبقى)، ولا HTML
  assert.equal(N.cleanLine('يا كلب رزق عكس هلا'), 'يا *** رزق عكس هلا');
  assert.ok(!/[<>]/.test(N.cleanLine('<script>x</script>')));
  assert.equal(N.cleanLine('الحمار').replace(/\*/g, ''), '');
  assert.equal(N.cleanName(''), 'لاعب');
  assert.deepEqual(Object.keys(N.TEAMS), ['r', 'b']);
  // وسيط الغرف يقبل عالم المدينة
  assert.match(read('api/play-room.js'), /const WORLDS = new Set\(\[[^\]]*'city'[^\]]*\]\)/);
  const h = read('extras/real3d.html');
  // المجسّمات الحقيقيّة الموجودة بألوان ثانية (بلا أيّ كلفة: المالك «بدون اي تكلفه ابدا»)
  const SR = await esm('extras/real3d-showroom.js'); assert.equal(SR.TINTS.length, 6);
  assert.ok(read('extras/real3d-showroom.js').includes('onPickLab(c, t)') && read('extras/real3d.html').includes('function choose(c, tint) {') && read('extras/real3d.html').includes('o.material.color.lerp(col, 0.6)'));
  for (const m of ["createCityNet({", "createPlay({", "chooseBuilt(c)", "'🎯 ' + T('مهمّات (M)'", "if (!DRV.car || controls.enabled || DRV.walk) return;"]) assert.ok(h.includes(m), m);
});

test('GET 6: الأسود يبدأ بسيّارة، بعدها سيّارتين كل دور، ستّة ورا بعض تفوز، القدرات مرّة، والكمبيوتر يكمّل ويسدّ', async () => {
  const G = await esm('extras/get6.js');
  const g = G.newGame({});
  assert.equal(g.turn, G.BLACK); assert.equal(g.left, 1, 'الأسود يبدأ بحجر واحد');
  G.play(g, 9, 9); assert.equal(g.turn, G.WHITE); assert.equal(g.left, 2, 'بعدها حجرين');
  assert.equal(G.play(g, 9, 9), false, 'خانة مليانة');
  G.play(g, 0, 0); G.play(g, 0, 1); assert.equal(g.turn, G.BLACK);
  for (const [x, y] of [[10, 9], [11, 9]]) G.play(g, x, y); G.play(g, 0, 3); G.play(g, 0, 4);
  for (const [x, y] of [[12, 9], [13, 9]]) G.play(g, x, y); G.play(g, 18, 18); G.play(g, 17, 18);
  assert.equal(g.winner, 0, 'خمسة ما تفوز');
  G.play(g, 14, 9); assert.equal(g.winner, G.BLACK, 'ستّة تفوز'); assert.equal(g.line.length, 6);
  // القمع يقطع الخطّ
  const c = G.newGame({}); c.b[9 * 19 + 12] = G.CONE; c.turn = G.BLACK; c.left = 9;
  for (const x of [7, 8, 9, 10, 11, 13]) G.play(c, x, 9); assert.equal(c.winner, 0, 'القمع بالنصّ: ما في ستّة');
  // السريع: ثلاث في دور مرّة وحدة؛ الحكم: الخصم واحد بس؛ السحّاب يشيل سيّارة للخصم؛ الحارس قمعين
  const s = G.newGame({ chars: ['speed', 'pause'] }); G.play(s, 9, 9);
  assert.equal(s.turn, G.WHITE); assert.ok(G.useAbility(s), 'الحكم'); G.play(s, 1, 1); G.play(s, 1, 2); assert.equal(s.left, 1, 'بعد الحكم الأسود يحطّ واحد بس');
  assert.ok(s.used[G.WHITE]); G.play(s, 2, 2); assert.equal(s.turn, G.WHITE); assert.equal(G.useAbility(s), false, 'مرّة بالمباراة');
  const t = G.newGame({ chars: ['tow', ''] }); G.play(t, 9, 9); G.play(t, 3, 3); G.play(t, 3, 4);
  assert.ok(G.useAbility(t)); assert.ok(G.tow(t, 3, 3)); assert.equal(G.at(t, 3, 3), G.EMPTY);
  const q = G.newGame({ chars: ['guard', ''] }); assert.ok(G.useAbility(q)); G.play(q, 5, 5); G.play(q, 6, 6); assert.equal(G.at(q, 5, 5), G.CONE); assert.equal(G.at(q, 6, 6), G.CONE); assert.equal(q.turn, G.BLACK, 'الأقماع ما تاخذ الدور');
  const sp = G.newGame({ chars: ['speed', ''] }); G.play(sp, 9, 9); sp.chars[G.WHITE] = 'speed'; assert.ok(G.useAbility(sp)); assert.equal(sp.left, 3, 'السريع: ثلاث');
  // التيربو: سيّارة زيادة الدور الجاي
  const tb = G.newGame({}); tb.turbo[9 * 19 + 9] = 1; G.play(tb, 9, 9); G.play(tb, 0, 0); G.play(tb, 0, 1); assert.equal(tb.left, 3);
  // الكمبيوتر: يكمّل الستّة لو يقدر، ويسدّ أربعة للخصم
  const a = G.newGame({}); a.turn = G.WHITE; a.left = 2; for (const x of [3, 4, 5, 6]) a.b[5 * 19 + x] = G.WHITE; a.moves.push({ p: 1, x: 0, y: 0 });
  const m = G.aiMove(a); assert.ok(m[1] === 5 && (m[0] === 7 || m[0] === 2 || m[0] === 8 || m[0] === 1), 'يكمّل خطّه');
  const d = G.newGame({}); d.turn = G.WHITE; d.left = 2; for (const x of [3, 4, 5, 6]) d.b[10 * 19 + x] = G.BLACK; d.moves.push({ p: 1, x: 3, y: 10 });
  const m2 = G.aiMove(d); assert.equal(m2[1], 10, 'يسدّ أربعة للخصم');
  // حدّ الأدوار: يفوز صاحب أطول خطّ
  const L = G.newGame({ maxTurns: 1 }); G.play(L, 9, 9); G.play(L, 0, 0); G.play(L, 5, 5); assert.ok(L.winner === G.BLACK || L.winner === G.WHITE || L.winner === -1); assert.ok(L.byLimit);
  // آلي ضدّ آلي يخلص
  const z = G.newGame({ cones: 8, turbo: 6, maxTurns: 60, seed: 3 }); let n = 0; while (!z.winner && n < 1500) { const mv = G.aiMove(z); if (!mv) break; G.play(z, mv[0], mv[1]); n++; } assert.ok(z.winner !== 0, 'المباراة تخلص');
  assert.match(read('api/play-room.js'), /'get6'/); assert.ok(read('extras/real3d.html').includes('href="get6.html"'));
  for (const k of ['لاعبين على الجهاز', 'ضدّ الكمبيوتر', 'مع ربعك أونلاين']) assert.ok(read('extras/get6.html').includes(k), k);
  assert.ok(read('extras/get6.html').includes('if (S.p[1].piece === S.p[0].piece) S.p[1].piece'), 'كل لاعب بسيّارة مختلفة');
  // رموز الشخصيّات من الرموز القديمة اللي يرسمها ويندوز (🪝 طلع مربّع فاضي عند المالك)
  for (const c of G.CHARS) assert.ok([...c.face].every((ch) => ch.codePointAt(0) < 0x1f900), c.id + ' ' + c.face);
});
