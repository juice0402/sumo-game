// 言語ごとの見た目の点検（12/26・いも工場の同じ名前の道具と同じ考え方）：見えている字の はみ出し・切れ・かさなり・小さすぎる字 を数える
//   node tools/i18n_look.mjs [--langs en,de] [--sizes 360x623,390x844,768x1024] [--states heya,mode] [--jobs 2] [--shots <フォルダ>] [--all] [--tate]
// --tate：縦の送りがない端末のまね（しるし html.tsumi を手でつける・zh と ko だけ・#78）
// index.html と assets/ を Playwright の中でじかに渡す（サーバーは要らない・ネットには出ない・本場所と巡業の相手はにせの返事）。
// 言語 × 大きさごとに、ひととおり画面を開いて（ふつうにタップ）しらべる。ja も同じに回し、ja にもある形（同じ部品・同じ理由）はのぞく（--all で全部出す）
// Playwright：SUMO_PLAYWRIGHT=<playwright-core のフォルダ>（なければ playwright-core・playwright をさがす）。Chrome は CHROME=<パス>（なければ /usr/bin/google-chrome）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CPU_SHAPES } from '../src/data/cpu-shapes.js';
import { FUKU_ITEMS } from '../src/game/fukubako.js';
import { TITLES } from '../src/data/titles.js';
import { TERMS_VER } from '../src/data/net.js';
import { LANGS } from '../src/i18n/index.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
let pw = null;
for (const p of [process.env.SUMO_PLAYWRIGHT, 'playwright-core', 'playwright']) { if (p && !pw) try { pw = req(p); } catch (e) { /* 次 */ } }
if (!pw) { console.error('Playwright が見つからない（SUMO_PLAYWRIGHT=<playwright-core のフォルダ>）'); process.exit(2); }
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const langs = arg('langs', LANGS.filter((l) => l !== 'ja').join(',')).split(',');
const sizes = arg('sizes', '360x623,390x844,768x1024').split(',');
const only = arg('states', '') ? arg('states', '').split(',') : null;
const shots = arg('shots', ''), jobs = Number(arg('jobs', 2)), all = process.argv.includes('--all'), tate = process.argv.includes('--tate');
if (shots) mkdirSync(shots, { recursive: true });

// 保存：力士3人（長い四股名も）・持ち物ぜんぶ・取組記録
const pts = (i) => CPU_SHAPES[i].pts;
const slot = (i, ids, title) => ({ shape: pts(i), shikona: ids, title, rec: { w: 0, l: 0, d: 0 }, paper: 'p_washi', aura: 'a_none' });
const idsOf = (k) => FUKU_ITEMS.filter((it) => k.includes(it.kind)).map((it) => it.id);
const LOGS = ['jungyo', 'honbasho', 'keiko'].map((mode, i) => ({ v: 1, sp: '', t: 1798200000000 - i * 9e6, mode, stage: i ? 'hyojun' : 'oouneri', look: null, venue: -1, up: 0, drive: 'hop', seed: 5, a: { pts: pts(0), name: 'これからの坊ちゃん', sub: '起き上がり小法師', rank: '三段目' }, b: { pts: pts(1), name: i === 2 ? 'タコ' : '給食の係長', sub: '', rank: '' }, pa: [], au: [], w: i === 1 ? 'b' : 'a', k: 'out', km: 'tsukiotoshi' }));
const FULL = {
  slots: [slot(0, ['k_korekara', 't_no', 's_bocchan'], 'ti_okiagari'), slot(1, ['k_yama', 't_none', 's_o'], 'ti_shindeshi'), slot(2, ['k_kitsunebi', 't_no', 's_kakaricho'], 'ti_nikoniko')],
  active: 0, agree: TERMS_VER, koban: 1230, rate: 1996, best: 1996, hon: { w: 12, l: 10, d: 0 }, jun: { w: 23, l: 19, d: 0 }, dohyo: 'kinbyobu', short: true, vol: 0, bgm: 0,
  items: idsOf(['paper', 'aura', 'dohyo']), titles: TITLES.map((t) => t.id).filter((id) => id !== 'ti_shindeshi' && id !== 'ti_itadaki' && id !== 'ti_fudo'), words: idsOf(['word']).slice(3), unlockAll: false, log: LOGS,
};
const NEWBIE = { slots: [null, null, null], short: true, vol: 0, bgm: 0 };

// 画面のならび：[名前, すること]。c＝{ tap, press, back, home, wait, page, ev }
const STATES = [
  ['title', async () => {}],
  ['heya', async (c) => { await c.tap('#b-start'); }],
  ['mizu', async (c) => { await c.tap('#home-mizu'); }, (c) => c.tap('#mz-close')],
  ['mode', async (c) => { await c.tap('#m-shobu'); }],
  ['jungyo', async (c) => { await c.tap('#mc-jungyo'); }],
  ['jgselect', async (c) => { await c.tap('#jg-go'); }],
  ['jgbout', async (c) => { await c.tap('#sel-slots > *'); await c.page.waitForSelector('#stagename.in', { timeout: 60000 }); await c.wait(500); }],
  ['jgresult', async (c) => { await c.result(); }],
  ['report', async (c) => { await c.tap('#b-report'); }, async (c) => { await c.tap('#rp-close'); await c.tap('#b-home'); }],
  ['banzuke', async (c) => { await c.tap('#m-shobu'); await c.tap('#mc-honbasho'); }],
  ['dohyo', async (c) => { await c.tap('#bz-dohyo'); }, (c) => c.back()],
  ['select', async (c) => { await c.tap('#bz-go'); }],
  ['cutin', async (c) => { await c.tap('#sel-slots > *', 0); await c.page.waitForSelector('#vs.in', { timeout: 60000 }); await c.wait(60); }],
  ['honresult', async (c) => { await c.result(); }, (c) => c.tap('#b-home')],
  ['keiko', async (c) => { await c.tap('#m-shobu'); await c.tap('#mc-keiko'); }],
  ['bout', async (c) => { await c.tap('#foes .foe'); await c.page.waitForSelector('#names.in', { timeout: 60000 }); await c.wait(500); }],
  ['result', async (c) => { await c.result(); }, (c) => c.tap('#b-home')],
  ['roster', async (c) => { await c.tap('#m-rikishi'); }],
  ['edname', async (c) => { await c.tap('#roster-slots > *'); }],
  ['edtitle', async (c) => { await c.press('#ed-tabs button', 1); }],
  ['titles', async (c) => { await c.tap('#ed-titles'); }, (c) => c.tap('#ti-close')],
  ['edmise', async (c) => { await c.press('#ed-tabs button', 2); }],
  ['retire', async (c) => { await c.tap('#ed-retire'); }],
  ['cut', async (c) => { await c.tap('#ed-recut'); }, (c) => c.home()],
  ['fuku', async (c) => { await c.tap('#m-fuku'); }],
  ['odds', async (c) => { await c.tap('#fk-odds'); }, (c) => c.tap('#od-close')],
  ['reveal', async (c) => { await c.tap('#fk-open'); await c.page.waitForSelector('#fk-reveal.in', { timeout: 30000 }); await c.wait(1800); }, (c) => c.home()],
  ['log', async (c) => { await c.tap('#m-chomen'); }],
  ['ach', async (c) => { await c.press('#ch-tabs button', 1); }],
  ...['paper', 'aura', 'dohyo', 'title', 'word'].map((k, i) => ['zk-' + k, async (c) => { if (!i) await c.press('#ch-tabs button', 2); else await c.press('#ch-kinds button', i); }, i === 4 ? (c) => c.home() : null]),
  ['settei', async (c) => { await c.tap('#m-settei'); }],
  ['lang', async (c) => { await c.tap('#st-lang'); }, (c) => c.tap('#lg-close')],
  ['rights', async (c) => { await c.tap('#st-rights'); }, (c) => c.tap('#rt-close')],
  ['hiki', async (c) => { await c.tap('#st-hiki'); }],
  ['hiki2', async (c) => { await c.page.fill('#hk-input', 'ABCD2345EFGH'); await c.tap('#hk-go', 700); }, (c) => c.tap('#hk-close')],
  ['wipe', async (c) => { await c.tap('#st-wipe', 1300); }],
  ['wipe2', async (c) => { await c.tap('#st-wipe', 500); }],
  // まっさらな部屋：はじめての流れ・同意・力水なし
  ['fresh', async (c) => { await c.open({ ...NEWBIE }); await c.tap('#b-start'); }],
  ['cutdemo', async (c) => { await c.tap('#m-rikishi'); }],
  ['agree', async (c) => { await c.open({ ...FULL, agree: null, slots: [FULL.slots[1], null, null] }); await c.tap('#b-start'); await c.tap('#m-shobu'); await c.tap('#mc-honbasho'); await c.tap('#bz-go'); }],
  ['roster1', async (c) => { await c.tap('#ag-close'); await c.home(); await c.tap('#m-rikishi'); }],
  ['mizu0', async (c) => { await c.open({ ...FULL, mizu: { n: 0, at: Date.now() } }, true); await c.tap('#b-start'); await c.tap('#home-mizu'); }],
  ['offline', async (c) => { await c.open({ ...FULL, koban: 0 }, false, true); await c.tap('#b-start'); await c.tap('#m-shobu'); await c.tap('#mc-honbasho'); await c.tap('#bz-go', 2500); }],
];

// ページの中で：見えている字をしらべる
const SCAN = async () => {
  const bad = new Map(), VW = innerWidth, VH = innerHeight, u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 1;
  const vis = (e) => { if (!e.getClientRects().length) return false; for (let p = e; p && p.nodeType === 1; p = p.parentElement) { const s = getComputedStyle(p); if (s.visibility === 'hidden' || +s.opacity < 0.1 || /inset\(0(px)? 0(px)? 100%/.test(s.clipPath)) return false; } return true; };
  const nm = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).filter((c) => !/^(brush|fit|fold|enter)$/.test(c)).slice(0, 2).join('.') : ''));
  const path = (e) => nm(e) + ' < ' + nm(e.parentElement) + ((e.closest('[id]') || e).id !== e.id ? ' < #' + (e.parentElement.closest('[id]') || {}).id : '');
  const tops = [...document.querySelectorAll('.sheet:not([hidden])')], top = tops[tops.length - 1] || document.querySelector('.screen:not([hidden])');
  if (!top) return [['画面がない', { sel: 'x', why: ['画面がない'] }]];
  const add = (e, why, txt) => { const k = path(e) + ' 「' + txt.replace(/\s+/g, ' ').slice(0, 46) + '」 ' + why; if (!bad.has(k)) bad.set(k, { sel: path(e), why: why.replace(/\(.*$/, '') }); };
  const scan = () => {
    const list = [];
    for (const e of top.querySelectorAll('*')) {
      const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
      if (!own.length || !vis(e) || e.closest('.tbl,.lic,.fkcback,.vs.out')) continue;
      const cs = getComputedStyle(e), fs = parseFloat(cs.fontSize), vert = cs.writingMode.startsWith('vertical'), rects = [];
      const rg = document.createRange();
      for (const n of own) { rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width > 1 && q.height > 1) {
        // 字の箱は、字の大きさより上下に広いので、行の向きに字の大きさまでちぢめる
        const t = vert ? Math.max(0, (q.width - fs) / 2) : Math.max(0, (q.height - fs) / 2);
        rects.push(vert ? { l: q.left + t, r: q.right - t, t: q.top, b: q.bottom } : { l: q.left, r: q.right, t: q.top + t, b: q.bottom - t });
      } }
      if (!rects.length) continue;
      const all = { l: Math.min(...rects.map((q) => q.l)), r: Math.max(...rects.map((q) => q.r)), t: Math.min(...rects.map((q) => q.t)), b: Math.max(...rects.map((q) => q.b)) };
      const txt = own.map((n) => n.data.trim()).join(' ');
      const sc = e.closest('.rl-list,.chlist,.sheet .body');
      if (sc) { const s = sc.getBoundingClientRect(); if (all.b < s.top + 1 || all.t > s.bottom - 1 || all.r < s.left + 1 || all.l > s.right - 1) continue; if (sc.matches('.rl-list') && !e.closest('.sel')) continue; }
      const cutX = sc && sc.matches('.chlist') && (all.l < sc.getBoundingClientRect().left || all.r > sc.getBoundingClientRect().right);
      if (!cutX && (all.l < -1 || all.r > VW + 1)) add(e, `画面の横の外(${Math.round(all.l)}〜${Math.round(all.r)})`, txt);
      if (!(sc && sc.matches('.body')) && (all.t < -1 || all.b > VH + 1)) add(e, `画面の縦の外(${Math.round(all.t)}〜${Math.round(all.b)})`, txt);
      if (fs < 10 * u - 0.3) add(e, `字が小さい(${fs.toFixed(1)}px)`, txt);
      // 入れ物
      const box = e.closest('.cols>*,.stagecard,.hero,.screen.v>.bar h1,.seal,.ghost,.rl-item,.rl-tabs button,.seg button,.fkface,.srow,.nowhead,.names>span,.sheet .body,.bar');
      if (box) {
        const b = box.getBoundingClientRect(), pad = 1.5, scr = box.matches('.body');
        if (!cutX && (all.l < b.left - pad || all.r > b.right + pad)) add(e, `入れ物の横から出る(${nm(box)} ${Math.round(Math.max(b.left - all.l, all.r - b.right))}px)`, txt);
        if (!scr && !box.matches('.bar') && (all.t < b.top - pad || all.b > b.bottom + pad)) add(e, `入れ物の縦から出る(${nm(box)} ${Math.round(Math.max(b.top - all.t, all.b - b.bottom))}px)`, txt);
      }
      if (/hidden|clip/.test(cs.overflowX) && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 3) && !e.matches('.cols>*')) add(e, '切れる', txt);
      list.push({ e, rects, txt });
      // 絵（力士の札・見本）にかかる
      const col = e.closest('.slot,.foe,.dylist>*,.stagecard,.chlist>*');
      if (col) for (const cv of col.querySelectorAll('canvas:not(.aura-cv)')) { const c = cv.getBoundingClientRect(); if (c.width) for (const q of rects) if (Math.min(q.r, c.right) - Math.max(q.l, c.left) > 3 && Math.min(q.b, c.bottom) - Math.max(q.t, c.top) > 4) { add(e, `絵にかかる(${Math.round(Math.min(q.b, c.bottom) - Math.max(q.t, c.top))}px)`, txt); break; } }
    }
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const A = list[i], B = list[j];
      let hit = null;
      for (const p of A.rects) for (const q of B.rects) { const x = Math.min(p.r, q.r) - Math.max(p.l, q.l), y = Math.min(p.b, q.b) - Math.max(p.t, q.t); if (x > 2 && y > 2) hit = [x, y]; }
      if (hit) add(B.e, `ほかの字とかさなる(${nm(A.e)}「${A.txt.slice(0, 14)}」 ${Math.round(hit[0])}×${Math.round(hit[1])}px)`, B.txt);
    }
  };
  scan();
  for (const sc of top.querySelectorAll('.body,.chlist')) {
    const x = sc.matches('.chlist'), max = x ? sc.scrollWidth - sc.clientWidth : sc.scrollHeight - sc.clientHeight, step = (x ? sc.clientWidth : sc.clientHeight) * 0.8;
    if (max < 3) continue;
    for (let p = step; p < max + step; p += step) { if (x) sc.scrollLeft = -Math.min(p, max); else sc.scrollTop = Math.min(p, max); await new Promise((r) => setTimeout(r, 30)); scan(); }
    if (x) sc.scrollLeft = 0; else sc.scrollTop = 0;
  }
  return [...bad.entries()];
};

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.txt': 'text/plain', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4' };
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-proxy-server', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });

async function session(lang, size) {
  const [w, h] = size.split('x').map(Number), out = {}, errs = [];
  let ctx = null, page = null;
  const wait = (ms) => page.waitForTimeout(ms);
  const c = {
    wait,
    async open(save, app = false, offline = false) {
      if (ctx) await ctx.close();
      ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', reducedMotion: 'reduce' });
      page = c.page = await ctx.newPage();
      page.on('pageerror', (e) => errs.push('エラー ' + e.message));
      page.on('console', (m) => { if (/^i18n/.test(m.text())) errs.push(m.text()); });
      await page.route('**/*', (r) => {
        const q = new URL(r.request().url());
        if (q.host === 'sumo.test') {
          const f = join(root, decodeURIComponent(q.pathname));
          return f.startsWith(root) && existsSync(f) ? r.fulfill({ contentType: TYPES[extname(f)] || 'application/octet-stream', body: readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
        }
        if (offline || !q.pathname.startsWith('/v1/')) return r.abort();
        const now = Math.floor(Date.now() / 1000), room = { id: 1, rate: 1996, hon: FULL.hon, jun: FULL.jun }, json = (o) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify({ now, ...o }) });
        if (r.request().method() === 'OPTIONS') return json({});
        if (q.pathname === '/v1/room') return json({ id: 1, key: 'k'.repeat(32), ...room });
        if (q.pathname === '/v1/me') return json(room);
        if (q.pathname === '/v1/bout') { const hon = JSON.parse(r.request().postData()).mode === 'honbasho'; return json({ id: 7, seed: 11, win: hon ? 'a' : 'b', foe: { pts: pts(1), name: ['k_kyushoku', 't_no', 's_kakaricho'], title: 'ti_nikoniko', rate: 1990, paper: 'p_washi', aura: 'a_none' }, rate: { before: 1996, after: hon ? 2012 : 1996 }, room: { ...room, rate: hon ? 2012 : 1996 } }); }
        return json({});
      });
      await page.addInitScript(({ save: s, app: a }) => {
        Object.defineProperty(navigator, 'webdriver', { get: () => false });
        let x = 12345; Math.random = () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
        if (a) { window.APP_AD_REWARD = () => new Promise(() => {}); window.APP_AD_READY = true; }
        if (!localStorage.getItem('sumo-proto-v1')) localStorage.setItem('sumo-proto-v1', JSON.stringify(s));
      }, { save, app });
      await page.goto(`http://sumo.test/index.html?lang=${lang}`);
      await page.waitForSelector('#b-start', { state: 'visible', timeout: 60000 });
      await page.evaluate(() => document.fonts.ready);
      if (tate && /^(ko|zh)/.test(lang)) await page.evaluate(() => { document.documentElement.classList.add('tsumi'); dispatchEvent(new Event('resize')); });
      await wait(900);
    },
    async tap(sel, ms = 780) { await page.locator(sel).first().click({ timeout: 15000 }); await wait(ms); },
    async press(sel, i) { await page.locator(sel).nth(i).click({ timeout: 15000 }); await wait(450); },
    async back() { await page.locator('.screen:not([hidden]) .bar .round').first().click(); await wait(780); },
    async home() { for (let i = 0; i < 6 && !(await page.evaluate(() => !document.getElementById('s-home').hidden)); i++) await c.back(); },
    async result() { await page.waitForSelector('#result', { state: 'visible', timeout: 180000 }); await wait(1700); },
  };
  await c.open(FULL);
  for (const [name, act, after] of STATES) {
    if (process.argv.includes('--trace')) console.error(lang, size, name);
    try {
      await act(c);
      if (!only || only.includes(name)) {
        if (shots) await page.screenshot({ path: join(shots, `${lang}-${size}-${name}.png`) });
        out[name] = await page.evaluate(SCAN);
      }
      if (after) await after(c);
    } catch (e) { errs.push(`${name} で止まった：${e.message.split('\n')[0].slice(0, 160)}`); break; }
    if (only && only.every((n) => n in out)) break;
  }
  await ctx.close();
  return { out, errs };
}

const tasks = ['ja', ...langs].flatMap((l) => sizes.map((s) => [l, s])), res = {};
let next = 0;
await Promise.all(Array.from({ length: jobs }, async () => { while (next < tasks.length) { const [l, s] = tasks[next++]; res[l + ' ' + s] = await session(l, s); } }));
await browser.close();
let total = 0;
const per = {};
for (const l of all ? ['ja', ...langs] : langs) for (const s of sizes) {
  const r = res[l + ' ' + s], ja = res['ja ' + s];
  for (const e of new Set(r.errs)) { console.log(`[${l} ${s}] ${e}`); total++; per[l] = (per[l] || 0) + 1; }
  for (const [name, list] of Object.entries(r.out)) {
    const base = new Set((l === 'ja' ? [] : (ja.out[name] || [])).map(([, v]) => v.sel + '|' + v.why));
    const left = list.filter(([, v]) => all || !base.has(v.sel + '|' + v.why));
    if (!left.length) continue;
    total += left.length; per[l] = (per[l] || 0) + left.length;
    console.log(`[${l} ${s} ${name}]`);
    for (const [k] of left) console.log('  ' + k);
  }
}
console.log('---\n言語ごと：' + langs.map((l) => `${l} ${per[l] || 0}`).join('・'));
console.log(`見つけた数：${total}（${langs.length}言語 × ${sizes.length}つの大きさ × ${only ? only.length : STATES.length}場面）`);
process.exit(total ? 1 : 0);
