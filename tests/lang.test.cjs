// The languages (shared/lang.js): every Arabic text of the game has a line in every shared/lang/<key>.js, and the texts
// that are put together while playing come out whole.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const G = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(G, rel), 'utf8');
const LANGS = fs.readdirSync(path.join(G, 'shared/lang')).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3));
const book = (key) => { let d = null; vm.runInNewContext(read('shared/lang/' + key + '.js'), { window: { __BW_LANG: { add: (k, v) => { assert.equal(k, key); d = v; } } } }); return d; };

/** The engine with no page: only the parts that turn a text into a text. */
function engine(key) {
  const el = { style: {}, dataset: {}, getElementById: () => null };
  const document = { currentScript: null, documentElement: el, head: { appendChild() {} }, getElementById: () => null, createElement: () => ({}), createTreeWalker: () => ({ nextNode: () => null }), nodeType: 9, readyState: 'complete' };
  const window = { localStorage: { getItem: () => key, setItem() {} } };
  class MutationObserver { observe() {} disconnect() {} }
  const ctx = { window, document, MutationObserver, URL, CustomEvent: class {} };
  vm.runInNewContext(read('shared/lang.js'), ctx);
  if (key !== 'ar') vm.runInNewContext(read('shared/lang/' + key + '.js'), ctx);
  return window.__BW_LANG;
}

function sources() {
  const out = [];
  const walk = (rel) => { for (const n of fs.readdirSync(path.join(G, rel))) { const r = rel + '/' + n; if (fs.statSync(path.join(G, r)).isDirectory()) { if (r !== 'shared/lang' && r !== 'extras/data') walk(r); } else if (/\.(js|html)$/.test(r)) out.push(r); } };
  for (const d of ['shared', 'styles', 'extras']) walk(d);
  return ['index.html', ...out].filter((r) => r !== 'shared/lang.js');
}
// what goes to the owner with a note, the language's own name, and a text drawn by a style (shared/lang.js has its line)
const NOT_SHOWN = ['[عالم المكعبات ·', 'العربية', '· أنت هني'];

test('كلّ نصّ في اللعبة له ترجمة في كلّ لغة', () => {
  assert.ok(LANGS.includes('en'));
  const seen = new Set();
  for (const rel of sources()) {
    const s = read(rel).replace(/<!--[\s\S]*?-->/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[\s;{}(),])\/\/[^\n]*/g, '$1');
    // pieces of text between quotes, tags and ${…}
    for (const m of s.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`|>([^<>{}'"`]+)</g)) {
      const raw = (m[1] ?? m[2] ?? m[3] ?? m[4]).replace(/\$\{[^}]*\}|\{n\}/g, '\u0001').replace(/<[^<>]*>?/g, '\u0001').replace(/\\n/g, ' ').replace(/\\(.)/g, '$1');
      for (const bit of raw.split(/[\u0001"'`<>]/)) { const w = bit.replace(/\s+/g, ' ').trim(); if (/[\u0621-\u064a]/.test(w) && !/[{};=]\s|\$\{/.test(w)) seen.add(w); }
    }
  }
  assert.ok(seen.size > 1500, 'النصوص المقروءة: ' + seen.size);
  for (const key of LANGS) {
    const all = Object.keys(book(key)).join('\u0002');
    const missing = [...seen].filter((w) => !all.includes(w) && !NOT_SHOWN.some((q) => w === q || q.startsWith(w + ' ')));
    assert.deepEqual(missing, [], 'نصوص بلا ترجمة في shared/lang/' + key + '.js');
  }
});

test('الأجزاء المتغيّرة {} متساوية في النصّ وترجمته، وما في ترجمة فاضية', () => {
  const n = (s) => s.split('{}').length;
  for (const key of LANGS) for (const [k, v] of Object.entries(book(key))) { assert.ok(v.trim(), k); assert.equal(n(v), n(k), k); }
});

test('النصوص المركّبة وقت اللعب تطلع كاملة بالإنجليزيّة', () => {
  const L = engine('en');
  assert.equal(L.cur, 'en');
  const is = (ar, en) => assert.equal(L.t(ar), en);
  is('الإعدادات', 'Settings');
  is('مكعب أحمر', 'Red block');
  is('جاري تجهيز عالم ظلام…', 'Preparing Darkness…');
  is('طوطم صداقة الحيوانات', 'Animal friendship totem');
  is('اكسر 25 مكعب', 'Break 25 blocks');
  is('  رجوع ', ' Back ');
  is('ناقصك 4 خشب، 2 حجر.', 'You still need 4 Wood, 2 Stone.');
  is('مزون دخل الغرفة.', 'مزون joined the room.');      // a player's name is not a text of the game
  is('رسالة اليوم: وتحت الأرض صوب الشرق شي يلمع. وإذا شفت بوابة بنفسجية لا تفوّتها.', "Today's message: And underground to the east something shines. And if you see a purple portal, don't miss it.");
  is('1 رمل (يصفّى منه الذهب) + 1 فحم أو خشب ·', '1 Sand (gold is sifted from it) + 1 Coal or wood ·');
  is('أخذت شظية القمر! عندك 2 من 5. (+30 خبرة وألماستين) الباقي في: البراري، واحة، الديناصورات. سفينة الجزر توديك.', 'You took the Moon shard! You have 2 of 5. (+30 XP and 2 diamonds) Still to find: The Wilds, Oasis, Dinosaurs. The island ship takes you there.');
  is('معبد القمر: 23 مكعب، شمال شرق', 'Moon temple: 23 blocks, North-east');
  is('رحلة الشظايا الخمس 3/5', 'Journey of the five shards 3/5');
  is('النبّاض يدق كل ثانيتين.', 'The ticker ticks every 2 seconds.');
  is('Hello', 'Hello');
});

test('العربيّة تبقى كما هي، وكلّ صفحة تحمّل اللغات قبل رسمها', () => {
  assert.equal(engine('ar').t('الإعدادات'), 'الإعدادات');
  for (const rel of sources().filter((r) => r.endsWith('.html'))) {
    const head = read(rel).split(/<style|<link rel="stylesheet"|<script type/)[0];
    assert.match(head, /<script src="[./]+shared\/lang\.js"><\/script>/, rel);
  }
  const html = read('index.html'), play = read('shared/play.js');
  for (const k of ['ar', ...LANGS]) assert.ok(html.includes('data-lang="' + k + '"'), 'زر اللغة ' + k + ' في إعدادات الصالة');
  assert.match(play, /btn\('lang', NAMES\.lang\(\)\)/);
});
