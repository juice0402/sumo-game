// 点検（node tools/test.mjs）。だめなときだけ行を出して、最後に1行。
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { CPU_SHAPES, OTEHON } from '../src/data/cpu-shapes.js';
import { checkShape } from '../src/geom/check.js';
import { strokeToOutline } from '../src/geom/stroke.js';
import { area } from '../src/geom/poly.js';
import { setRapier, runBout, hashText, createBout, toLocal } from '../src/sim/battle.js';
import { randomShape } from '../src/geom/random.js';
import { decideKimarite } from '../src/data/kimarite.js';
import { T } from '../src/data/text.js';
import { BENCH } from '../src/sim/bench.js';
import { SHIKONA, SHIKONA_START, SHIKONA_FOE_SKIP } from '../src/data/shikona.js';
import { TITLES } from '../src/data/titles.js';
import { STAGES, JUNGYO, HONBASHO_STAGE } from '../src/data/stages.js';
import { PHYS } from '../src/data/config.js';
import { existsSync } from 'node:fs';
import { DOHYO } from '../src/data/dohyo.js';
import { BANZUKE } from '../src/data/banzuke.js';
import { randomShikona, validShikona, shikonaText, ownedWords, isWord } from '../src/game/names.js';
import { rankOf, eloDelta } from '../src/game/rating.js';
import { schedule, stagesOf } from '../src/game/jungyo.js';
import { makeRng } from '../src/sim/rng.js';

let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('NG ' + msg); } };

// CPU の形とお手本は点検に通る・分けた形の面積が元と同じ
for (const s of [...CPU_SHAPES, OTEHON]) {
  const r = checkShape(s.pts);
  ok(r.ok, `${s.id} が点検に通らない: ${r.problems.join(',')}`);
  if (r.pieces) {
    const sum = r.pieces.reduce((a, p) => a + area(p), 0);
    ok(Math.abs(sum - area(s.pts)) < 1e-6, `${s.id} を分けた面積がずれる`);
  }
}

// 線 → 輪郭
const circle = (cx, cy, rx, ry, n, turn = 1) => {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2 * turn;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
};
const good = strokeToOutline(circle(150, 230, 110, 185, 160));
ok(good.ok && good.pts.length >= 8, '円の線が輪郭にならない');
if (good.ok) ok(good.pts.every((p) => Number.isInteger(p[0]) && Number.isInteger(p[1])), '輪郭が整数でない');
const open = strokeToOutline(circle(150, 230, 110, 185, 160).slice(0, 110));
ok(!open.ok && open.reason === 'open', '閉じていない線を通してしまう');
// 8の字（自己交差）
const eight = [];
for (let i = 0; i <= 200; i++) {
  const t = (i / 200) * Math.PI * 2;
  eight.push([150 + Math.sin(2 * t) * 120, 210 + Math.sin(t) * 190]);
}
const e = strokeToOutline(eight);
ok(e.ok && checkShape(e.pts).problems.includes('cross'), '8の字の交差を見のがす');

// ランダムな形
ok(!!randomShape(1001), 'ランダムな形が作れない');

// 物理：同じ条件なら同じ結果・指紋
await RAPIER.init();
setRapier(RAPIER);
const kane = CPU_SHAPES[0].pts, kusabi = CPU_SHAPES[2].pts;
const r1 = runBout({ a: kane, b: kusabi, seed: 7 });
const r2 = runBout({ a: kane, b: kusabi, seed: 7 });
ok(r1.hash === r2.hash && r1.steps === r2.steps, '同じ取組の結果がちがう');
const many = new Set();
for (let s = 1; s <= 6; s++) many.add(runBout({ a: kane, b: kusabi, seed: s }).hash);
ok(many.size > 1, 'シードを変えても結果が同じ（ゆれが効いていない）');
const fp = BENCH.map((b) => hashText(runBout(b).hash).slice(0, 4)).join(' ');

// 決まり手：CPU 5体の総当たり（5×5・シード 1 と 2）
const kcount = {};
for (const sa of CPU_SHAPES) for (const sb of CPU_SHAPES) for (const seed of [1, 2]) {
  const bout = createBout({ a: sa.pts, b: sb.pts, seed, record: true });
  while (!bout.stepOnce()) { /* 進める */ }
  const k = decideKimarite(bout, toLocal(sa.pts, 1, bout.phys), toLocal(sb.pts, -1, bout.phys));
  ok(!!T.kimarite[k], `決まり手が不正: ${k}（${sa.id} 対 ${sb.id} シード ${seed}）`);
  ok(!!bout.result.winner && k !== 'hikiwake' && k !== 'dotai', `引き分けになった: ${sa.id} 対 ${sb.id} シード ${seed}`);
  kcount[k] = (kcount[k] || 0) + 1;
  bout.free();
}
// 引き分けなし（11/29）：同じ形どうし（まったく同じ動きになりやすい）でも勝ち負けがつく。同体は取り直し
{
  for (const sa of CPU_SHAPES) for (const seed of [1, 2, 3]) {
    const r = runBout({ a: sa.pts, b: sa.pts, seed });
    ok(!!r.winner, `同じ形どうしで勝ち負けがつかない: ${sa.id} シード ${seed}`);
  }
  // 同体 → 取り直しになる組（11/29 に探した）：釣鐘どうし シード7・タコ 対 フック シード37
  for (const [x, y, seed] of [[0, 0, 7], [1, 3, 37]]) {
    const r = runBout({ a: CPU_SHAPES[x].pts, b: CPU_SHAPES[y].pts, seed });
    ok(r.retakes.length > 0 && !!r.winner && r.kind !== 'yusei', `取り直しになって勝ち負けがつく組で、そうならない: ${CPU_SHAPES[x].id} 対 ${CPU_SHAPES[y].id} シード ${seed}`);
  }
}
console.log('決まり手：' + Object.entries(kcount).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${T.kimarite[k] || k} ${n}`).join('・'));

// 四股名：id がかぶらない・ランダムな名前が正しい・実在の有名な四股名や、まずい組み合わせにならない（要件 10）
const ids = new Set();
for (const g of ['kami', 'tsunagi', 'shimo']) for (const w of SHIKONA[g]) { ok(!ids.has(w.id), `四股名の id がかぶる: ${w.id}`); ids.add(w.id); }
for (const t of TITLES) { ok(!ids.has(t.id), `称号の id がかぶる: ${t.id}`); ids.add(t.id); }
const nrng = makeRng(7);
for (let i = 0; i < 200; i++) ok(validShikona(randomShikona(nrng)), 'ランダムな四股名が正しくない');
// はじめから持っている語：上の句5・下の句5・つなぎ全部。さずかる名前はその中だけ・相手はかけだしの上の句を使わない
for (const id of SHIKONA_START) ok(isWord(id), `はじめの語がない: ${id}`);
ok(SHIKONA_START.filter((id) => id.startsWith('k_')).length === 5 && SHIKONA_START.filter((id) => id.startsWith('s_')).length === 5, 'はじめの語が上5・下5でない');
{
  const has = ownedWords();
  const foeSkip = new Set(SHIKONA.kami.filter((w) => SHIKONA_FOE_SKIP.includes(w.cat)).map((w) => w.id));
  for (let i = 0; i < 300; i++) {
    const n = randomShikona(nrng, has);
    ok(validShikona(n) && n.every((id) => has.has(id)), `さずかる名前が、はじめの語の外: ${n}`);
    ok(!foeSkip.has(randomShikona(nrng)[0]), '相手の名前に、かけだしの上の句');
  }
}
const NG = ['若乃花', '貴乃花', '千代の富士', '栃錦', '照ノ富士', '霧島', '大鵬', '北の湖', '朝青龍', '白鵬', '鶴竜', '雷電', '双葉山', '大の里', '稀勢の里', '武蔵丸', '曙', '鬼太郎', '猫侍', '死', '殺'];
let names = 0;
for (const k of SHIKONA.kami) for (const t of SHIKONA.tsunagi) for (const s2 of SHIKONA.shimo) {
  const n = shikonaText([k.id, t.id, s2.id]);
  names++;
  for (const w of NG) if (n.includes(w)) ok(false, `四股名がまずい: ${n}（${w}）`);
}
// 土俵：見た目がある・本場所は標準・巡業の予定は同じ時刻なら同じ並び
for (const id in STAGES) ok(!!DOHYO[STAGES[id].look], `土俵の見た目がない: ${id}`);
ok(Object.keys(STAGES[HONBASHO_STAGE].phys).length === 0, '本場所の土俵に物理の上書きがある');
for (const id of JUNGYO.pool) ok(!!STAGES[id], `巡業の土俵がない: ${id}`);
ok(new Set(JUNGYO.pool).size === JUNGYO.pool.length, '巡業の土俵がかぶっている');
// 土俵の大きさ（狭小土俵など）：開始位置 < 俵 < 土俵のはし・絵の名前があれば media/art にある（11/28 夜 #19）
for (const id in STAGES) {
  const P = Object.assign({}, PHYS, STAGES[id].phys);
  ok(P.startX > 0 && P.startX < P.tawara && P.tawara < P.ringHalf, `土俵の大きさがおかしい: ${id}`);
  const d = DOHYO[STAGES[id].look];
  for (const im of [d.top.img, d.side.img]) if (im) ok(existsSync(new URL(`../media/art/${im}.webp`, import.meta.url)), `土俵の絵がない: ${im}`);
}
const sch = schedule(Date.UTC(2026, 10, 25, 7));
ok(sch.length === JUNGYO.ahead && sch.every((x) => x.stages.length === 2 && x.stages[0] !== x.stages[1]), '巡業の予定が2つずつでない');
ok(JSON.stringify(stagesOf(123456)) === JSON.stringify(stagesOf(123456)), '巡業の予定が同じ時刻でちがう');
// 特殊土俵でも取組が最後まで進み、同じ結果になる
for (const id in STAGES) {
  const o = { a: CPU_SHAPES[0].pts, b: CPU_SHAPES[1].pts, seed: 5, phys: STAGES[id].phys };
  const x = runBout(o), y = runBout(o);
  ok(x.hash === y.hash && !!x.kind, `特殊土俵の取組がおかしい: ${id}`);
}
// 番付：はじめは序ノ口・勝つと上がる・同じ強さの引き分けは動かない
ok(rankOf(1500).id === BANZUKE[0].id && rankOf(2400).id === 'yokozuna', '番付の帯がずれている');
ok(eloDelta(1500, 1500, 1) > 0 && eloDelta(1500, 1500, 0) < 0 && eloDelta(1500, 1500, 0.5) === 0, 'レートの増減がおかしい');
console.log(`四股名 ${names}通り・称号 ${TITLES.length}・土俵 ${Object.keys(STAGES).length}`);

// gzip をほどく（古いブラウザ用の unpack.js の gunzip）が Node の zlib と同じになる
{
  const { gzipSync } = await import('node:zlib');
  const { gunzip } = await import('../src/ui/unpack.js');
  const samples = [Buffer.alloc(0), Buffer.from('a'), Buffer.from('紙相撲'.repeat(3000)),
    Buffer.from(Array.from({ length: 50000 }, (_, k) => (k * 2654435761 >>> 24) & 255))];
  for (const lvl of [0, 1, 9]) for (const buf of samples) {
    const out = Buffer.from(gunzip(new Uint8Array(gzipSync(buf, { level: lvl }))));
    if (Buffer.compare(out, buf) !== 0) { fails++; console.log(`NG gunzip（level ${lvl}・${buf.length}バイト）`); }
  }
}
// 福箱（11/26）：確率の合計は100・持っている物は出ない・中身は見た目だけ（小判や箱は入れない）・小判の数
{
  const { FUKU_ITEMS, fukuOdds, drawFuku, addItem, ownedItems, kobanFor, ownedDohyo } = await import('../src/game/fukubako.js');
  const { KOBAN } = await import('../src/data/fukubako.js');
  const { PAPERS } = await import('../src/data/papers.js');
  const { AURAS } = await import('../src/data/auras.js');
  const ids = new Set();
  for (const it of FUKU_ITEMS) {
    ok(!ids.has(it.id), `福箱の中身がかさなっている: ${it.id}`);
    ids.add(it.id);
    ok(['word', 'title', 'paper', 'aura', 'dohyo'].includes(it.kind) && it.name, `福箱の中身の種類か名前がおかしい: ${it.id}`);
    ok(it.kind !== 'paper' || PAPERS[it.id], `紙質がない: ${it.id}`);
    ok(it.kind !== 'aura' || AURAS[it.id], `気がない: ${it.id}`);
    ok(it.kind !== 'dohyo' || DOHYO[it.id.slice(2)], `土俵がない: ${it.id}`);
    ok(it.kind !== 'word' || (isWord(it.id) && !SHIKONA_START.includes(it.id)), `語がおかしい: ${it.id}`);
    ok(!/^(koban|fukubako|ticket)(_|$)/.test(it.id), `福箱から小判・箱・券が出てはいけない: ${it.id}`);
  }
  const st = { words: [], items: [], titles: [], koban: 0, kobanDay: '' };
  const sum = (o) => o.rows.reduce((s, r) => s + r.rate, 0);
  ok(Math.abs(sum(fukuOdds(ownedItems(st))) - 100) < 1e-9, '福箱の確率の合計が100でない');
  const rng = makeRng(7);
  let n = 0;
  for (;;) {
    const owned = ownedItems(st), it = drawFuku(owned, rng);
    if (!it) break;
    ok(!owned.has(it.id), `持っている物が出た: ${it.id}`);
    addItem(st, it);
    n++;
    const o = fukuOdds(ownedItems(st));
    if (o.left) ok(Math.abs(sum(o) - 100) < 1e-9, '割りなおした確率の合計が100でない');
    if (n > FUKU_ITEMS.length) { ok(false, '福箱が終わらない'); break; }
  }
  ok(n === FUKU_ITEMS.length && fukuOdds(ownedItems(st)).left === 0, '福箱をぜんぶ開けても、そろわない');
  ok(ownedDohyo(st)[0] === 'kami' && ownedDohyo(st).length === 1 + FUKU_ITEMS.filter((it) => it.kind === 'dohyo').length, '持っている土俵の数がおかしい');
  const k = { koban: 0, kobanDay: '' };
  const a = kobanFor(k, 'a', 'D1'), b = kobanFor(k, 'a', 'D1'), c = kobanFor(k, 'b', 'D1'), d = kobanFor(k, 'a', 'D2');
  ok(a.n === KOBAN.win + KOBAN.firstWin && a.first && b.n === KOBAN.win && !b.first && c.n === KOBAN.lose && d.first, '小判の数がおかしい');
  ok(k.koban === 2 * (KOBAN.win + KOBAN.firstWin) + KOBAN.win + KOBAN.lose, '小判の合計がおかしい');
  console.log(`福箱 ${FUKU_ITEMS.length}種（ぜんぶ開けるのに ${n}回）`);
  // 称号（11/26「C」）：はじめから・実績・福箱のどれか1つだけ（ぜんぶの称号がどこかで手に入る）
  const { TITLES, TITLE_START, TITLE_ACH } = await import('../src/data/titles.js');
  const { afterBout, ownedTitles } = await import('../src/game/titles.js');
  for (const t of TITLES) {
    const where = (t.id === TITLE_START) + (t.id in TITLE_ACH) + FUKU_ITEMS.filter((it) => it.kind === 'title' && it.id === t.id).length;
    ok(where === 1, `称号の手に入れ方が1つでない: ${t.id}`);
  }
  for (const id in TITLE_ACH) ok(TITLES.some((t) => t.id === id), `実績の称号がない: ${id}`);
  const g = { slots: [1, null, null], rate: 1500, hon: { w: 0, l: 0, d: 0 }, jun: { w: 0, l: 0, d: 0 }, titles: [], streak: 0, keikoWon: [] };
  const got1 = afterBout(g, { mode: 'keiko', winner: 'a', kima: 'oshidashi', foeId: 'x', hour: 12 });
  ok(!got1.length, '稽古の勝ちで、はじめての勝ちの称号が出てはいけない');
  g.jun.w = 1;
  const got2 = afterBout(g, { mode: 'jungyo', winner: 'a', kima: 'oshidashi', hour: 12 });
  ok(got2.includes('ti_shinsei') && got2.includes('ti_oshi') && g.streak === 1, 'はじめての勝ち・押し出しの称号が出ない');
  ok(!afterBout(g, { mode: 'jungyo', winner: 'a', kima: 'oshidashi', hour: 12 }).length && ownedTitles(g).has('ti_oshi'), '同じ称号が2回出た');
  g.rate = 1950;
  ok(afterBout(g, { mode: 'honbasho', winner: 'b', kima: 'oshidashi', hour: 2 }).join() === 'ti_yofukashi,ti_sekitori' && g.streak === 0, '夜中・十両の称号がおかしい');
}
// 帳面の取組記録とリプレイ（#28）：保存した物から作りなおした取組が、保存した結果（勝ち負け・決着・決まり手）と同じか。
// 稽古・本場所・巡業（土俵ぜんぶ）・動かし方2つで、保存（JSON）→ 読みこみ（cleanLog）→ 作りなおし
{
  const { logEntry, addLog, cleanLog, canReplay, replayBoutOpts } = await import('../src/game/log.js');
  const { LOG_MAX } = await import('../src/data/settings.js');
  const { CONFIG_VERSION } = await import('../src/data/config.js');
  const play = (o) => {
    const bout = createBout(Object.assign({ record: true }, o));
    while (!bout.stepOnce()) { /* 進める */ }
    const k = decideKimarite(bout, toLocal(o.a, 1, bout.phys), toLocal(o.b, -1, bout.phys));
    const r = Object.assign({}, bout.result, { steps: bout.step, kima: k });
    bout.free();
    return r;
  };
  const cases = [['keiko', 'hyojun', 'hop'], ['honbasho', 'hyojun', 'push'], ...Object.keys(STAGES).map((id) => ['jungyo', id, 'hop'])];
  const st = { log: [] };
  cases.forEach(([mode, stage, drive], i) => {
    const me = CPU_SHAPES[i % 5].pts, foe = CPU_SHAPES[(i + 2) % 5].pts, seed = 100 + i * 7;
    const r = play({ a: me, b: foe, seed, phys: Object.assign({ drive }, STAGES[stage].phys) });
    addLog(st, logEntry({ mode, stage, drive, seed, me, foe, a: { name: '甲' }, b: { name: '乙' }, papers: ['p_washi'], auras: ['a_none'], winner: r.winner, kind: r.kind, kima: r.kima, venue: mode === 'honbasho' ? 3 : -1, upset: 1 }));
  });
  const back = cleanLog(JSON.parse(JSON.stringify(st.log)));
  ok(back.length === cases.length, `取組記録の読みこみで数が変わった（${back.length}）`);
  for (const e of back) {
    ok(canReplay(e), `取組記録が見られない（${e.mode} ${e.stage}）`);
    const r = play(replayBoutOpts(e));
    ok(r.winner === e.w && r.kind === e.k && r.kima === e.km, `リプレイの結果がちがう（${e.mode} ${e.stage} ${e.drive}：${e.w}${e.k}${e.km} → ${r.winner}${r.kind}${r.kima}）`);
  }
  ok(!canReplay(Object.assign({}, back[0], { v: CONFIG_VERSION - 1 })), '前の版の取組を見られることにしている');
  ok(!canReplay(Object.assign({}, back[0], { sp: 'x' })), '土俵の物理が変わった取組を見られることにしている');
  ok(!canReplay(Object.assign({}, back[0], { stage: 'nai' })), '知らない土俵の取組を見られることにしている');
  for (let i = 0; i < LOG_MAX + 5; i++) addLog(st, Object.assign({}, back[0], { t: i }));
  ok(st.log.length === LOG_MAX && st.log[0].t === LOG_MAX + 4, '取組記録が古いものから消えない');
  ok(cleanLog([{ mode: 'keiko' }, null, 5, { mode: 'x', t: 1, seed: 1, a: back[0].a, b: back[0].b, stage: 'hyojun' }]).length === 0 && cleanLog('x').length === 0, 'こわれた取組記録を読みこんだ');
  ok(JSON.stringify(cleanLog(back)) === JSON.stringify(back), '取組記録を読みなおすと中身が変わる');
  ok(JSON.stringify(st.log).length < 60000, `取組記録が重い（${JSON.stringify(st.log).length}字）`);
}

// 設定（11/28・issue #27）：音の大きさの保存（前の mute:true は「消す」）・字の点検・index.html に道具とネットの字がない
{
  const mem = {};
  globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  const { loadState, saveState, wipeSave } = await import('../src/game/save.js');
  const { VOL, VOL_DEFAULT } = await import('../src/data/settings.js');
  const volOf = (d) => { mem['sumo-proto-v1'] = JSON.stringify(d); return loadState().vol; };
  ok(volOf({}) === VOL_DEFAULT && volOf({ mute: true }) === 0 && volOf({ mute: false }) === VOL_DEFAULT && volOf({ vol: 1, mute: true }) === 1 && volOf({ vol: 9 }) === VOL_DEFAULT, '音の大きさの読みこみがおかしい');
  ok(VOL.length === T.vol.length && VOL[0] === 0, '音の大きさの段の数と字がそろっていない');
  mem['sumo-proto-v1'] = JSON.stringify({ rate: 1600, koban: 5 });
  ok(Array.isArray(loadState().log) && loadState().log.length === 0 && loadState().rate === 1600, '前の形の保存（log なし）が読めない');
  const st = loadState(); st.vol = 0; saveState(st);
  const saved = JSON.parse(mem['sumo-proto-v1']);
  ok(saved.vol === 0 && saved.mute === true, '音を消したとき mute も書く（前の版でも消したまま）');
  mem['sumo-proto-v1-bak'] = '{}';
  wipeSave();
  ok(!('sumo-proto-v1' in mem) && !('sumo-proto-v1-bak' in mem), 'データを消すで保存が残った');
  delete globalThis.localStorage;
  const { missingGlyphs } = await import('./fontcheck.mjs');
  const miss = missingGlyphs();
  for (const n in miss) ok(false, `字 ${n} に足りない字「${miss[n]}」（python3 -I tools/fonts.py）`);
  const { readFileSync: rf, existsSync: ex } = await import('node:fs');
  const html = rf(new URL('../index.html', import.meta.url), 'utf8');
  ok(!/id="(b-tools|s-tools)"/.test(html), 'index.html に道具がある');
  ok(!/fonts\.googleapis|fonts\.gstatic/.test(html), 'index.html がネットの字を読む');
  const fontRefs = [...html.matchAll(/url\("?(assets\/[^")]+\.woff2)"?\)/g)].map((m) => m[1]);
  ok(fontRefs.length === 3 && fontRefs.every((f) => ex(new URL('../' + f, import.meta.url))), 'index.html の字（assets/ の woff2）がない');
}

// サーバー（#33）：Worker にたよらない所。サーバーとゲームで同じ取組になるか（ゲームは記録つきの createBout、サーバーは runBout）
{
  const S = await import('../server/src/logic.js');
  const { createBout, runBout: rb } = await import('../src/sim/battle.js');
  const { STAGES: ST, JUNGYO: JG, HONBASHO_STAGE: HB } = await import('../src/data/stages.js');
  const { replayBoutOpts } = await import('../src/game/log.js');
  const { stagesOf: so, slotIndex: si } = await import('../src/game/jungyo.js');
  const kane = CPU_SHAPES[0].pts, tako = CPU_SHAPES[1].pts;
  ok(JSON.stringify(S.unpackPts(S.packPts(kane))) === JSON.stringify(kane), 'サーバー：形のバイト列が元にもどらない');
  ok(S.packPts(kane).byteLength === kane.length * 4, 'サーバー：形は1点4バイト（Int16 ×2）');
  // サーバーにわたす物は、帳面のリプレイと同じ形（動かし方は「ぴょこぴょこ」）
  const so1 = S.fightOpts(kane, tako, 12345, 'kori' in ST ? 'kori' : JG.pool[1]);
  const ro1 = replayBoutOpts({ a: { pts: kane }, b: { pts: tako }, seed: 12345, drive: 'hop', stage: 'kori' in ST ? 'kori' : JG.pool[1] });
  ok(JSON.stringify(so1) === JSON.stringify(ro1), 'サーバー：取組の物が帳面のリプレイとちがう');
  for (const [i, st] of [HB, ...JG.pool.slice(0, 4)].entries()) {
    const o = S.fightOpts(CPU_SHAPES[i % 5].pts, CPU_SHAPES[(i + 2) % 5].pts, 777 + i, st);
    const b = createBout(Object.assign({ record: true }, o));
    while (!b.stepOnce()) { /* 進める */ }
    const r1 = b.result, r2 = rb(o);
    ok(r1.winner === r2.winner && r1.hash === r2.hash, `サーバー：記録つきとサーバーの取組がちがう（${st}）`);
    b.free();
  }
  // CPU の相手：同じシードなら同じ・形は点検を通る・人と同じ形（CPU の印なし）
  const c1 = S.cpuFoe(99, 1500), c2 = S.cpuFoe(99, 1500);
  ok(JSON.stringify(c1) === JSON.stringify(c2) && checkShape(c1.pts).ok && !('id' in c1) && !('str' in c1), 'サーバー：CPU の相手（同じシードで同じ・CPU の印なし）');
  // CPU の見た目は番付で育つ（data/foelook.js）：序ノ口ははじめの語・新弟子・ふつうの紙が多い／横綱は手に入れた物ばかり。番付より上の称号はつけない・自分と同じ名前にしない
  {
    const { PAPER_DEFAULT: PD } = await import('../src/data/papers.js');
    const { shikonaText: sht } = await import('../src/game/names.js');
    const look = (rate) => { const o = { st: 0, sd: 0, pl: 0, bad: 0, n: 300 }; for (let k = 1; k <= o.n; k++) { const f = S.cpuFoe(k * 104729, rate); if (SHIKONA_START.includes(f.name[0])) o.st++; if (f.title === 'ti_shindeshi') o.sd++; if (f.paper === PD) o.pl++; if (!validShikona(f.name) || (rate < 1850 && ['ti_sekitori', 'ti_sanyaku', 'ti_itadaki'].includes(f.title))) o.bad++; } return o; };
    const lo = look(1500), hi = look(2400);
    ok(lo.bad === 0 && hi.bad === 0, 'サーバー：CPU の四股名が正しくない・番付より上の称号');
    ok(lo.st > lo.n * 0.6 && lo.sd > lo.n * 0.6 && lo.pl > lo.n * 0.7, `サーバー：序ノ口の CPU にはじめの語・新弟子・ふつうの紙が少ない（${lo.st}・${lo.sd}・${lo.pl}/${lo.n}）`);
    ok(hi.st === 0 && hi.sd === 0 && hi.pl < hi.n * 0.3, `サーバー：横綱の CPU にはじめの物が多い（${hi.st}・${hi.sd}・${hi.pl}/${hi.n}）`);
    const me = ['k_korekara', 't_no', 's_yama'];
    let same = 0; for (let k = 1; k <= 300; k++) if (sht(S.cpuFoe(k * 7, 1500, me).name) === sht(me)) same++;
    ok(same === 0, 'サーバー：CPU が自分と同じ四股名');
  }
  // CPU の顔ぶれ（tools/cpu-pool.mjs が作る）：いまの物理の版で測った・形は点検を通る・弱い順・番付が上がるほど強い形
  const { CPU_POOL, CPU_POOL_VER } = await import('../server/src/cpu-pool.js');
  const { CONFIG_VERSION: CV } = await import('../src/data/config.js');
  ok(CPU_POOL_VER === CV, `サーバー：CPU の顔ぶれが古い物理で測ってある（node tools/cpu-pool.mjs --write）`);
  ok(CPU_POOL.length >= 15 && CPU_POOL.every((c, k) => checkShape(c.pts).ok && c.str >= 0.25 && (k === 0 || CPU_POOL[k - 1].str <= c.str)), 'サーバー：CPU の顔ぶれ（点検・強さ0.25以上・弱い順）');
  const strOf = (f) => CPU_POOL.find((c) => JSON.stringify(c.pts) === JSON.stringify(f.pts)).str;
  const avgStr = (rate) => { let t = 0; for (let k = 1; k <= 60; k++) t += strOf(S.cpuFoe(k * 7919, rate)); return t / 60; };
  const lo = avgStr(1500), hi = avgStr(2400);
  ok(lo < 0.5 && hi > 0.7 && hi > lo, `サーバー：番付が上がるほど CPU が強い（序ノ口 ${lo.toFixed(2)}・横綱 ${hi.toFixed(2)}）`);
  ok(S.checkRikishi({ pts: kane, name: c1.name, title: c1.title, paper: c1.paper, aura: c1.aura }) === null, 'サーバー：正しい力士を断った');
  ok(S.checkRikishi({ pts: [[0, 0], [300, 420], [300, 0], [0, 420]], name: c1.name, title: c1.title, paper: c1.paper, aura: c1.aura }) === 'shape', 'サーバー：自己交差の形を通した');
  ok(S.checkRikishi({ pts: kane, name: ['x', 'y', 'z'], title: c1.title, paper: c1.paper, aura: c1.aura }) === 'name', 'サーバー：ない語の四股名を通した');
  // 土俵：本場所は標準だけ・巡業は開催中（枠が変わってすぐは前の枠も）
  const t0 = 1_800_000_000, idx = si(t0 * 1000);
  ok(S.stageOk('honbasho', HB, t0) && !S.stageOk('honbasho', JG.pool.find((x) => x !== HB), t0), 'サーバー：本場所の土俵');
  ok(so(idx).every((x) => S.stageOk('jungyo', x, t0)), 'サーバー：開催中の巡業の土俵を断った');
  const slotStart = Math.ceil(t0 / 7200) * 7200;   // 次の枠のはじめ（2時間）
  const prev = so(si((slotStart - 1) * 1000)).find((x) => !so(si(slotStart * 1000)).includes(x));
  if (prev) ok(S.stageOk('jungyo', prev, slotStart + 60) && !S.stageOk('jungyo', prev, slotStart + 11 * 60), 'サーバー：枠が変わってすぐの10分');
  // 引き継ぎコード（#34）
  const cd = S.makeCode();
  ok(cd.length === 12 && [...cd].every((ch) => S.CODE_CHARS.includes(ch)) && S.normCode(' ' + S.showCode(cd).toLowerCase() + ' ') === cd && S.normCode('ABCD-EFGH-JKM') === null, 'サーバー：引き継ぎコード');
  // 利用規約とプライバシーポリシー（docs/kobo/online.json → ios-kobo のページ）：形・ja と en・文字だけ・版はゲームの TERMS_VER と同じ
  const { readFileSync: rf2 } = await import('node:fs');
  const { TERMS_VER } = await import('../src/data/net.js');
  const raw = rf2(new URL('../docs/kobo/online.json', import.meta.url), 'utf8');
  const doc = JSON.parse(raw);
  const okDoc = (d) => d && typeof d.intro === 'string' && Array.isArray(d.sections) && d.sections.length > 0 &&
    d.sections.every((x) => typeof x.h === 'string' && (Array.isArray(x.p) || Array.isArray(x.li)) && [...(x.p || []), ...(x.li || [])].every((t) => typeof t === 'string' && t));
  ok(doc.date === TERMS_VER && !/[<>]/.test(raw) && ['privacy', 'terms'].every((k) => okDoc(doc[k].ja) && okDoc(doc[k].en)), 'docs/kobo/online.json の形（ja と en・< > なし・date ＝ TERMS_VER）');
}
// 力水（12/26・game/mizu.js）：ない保存はいっぱいから・負けで1つ減る・待てば回復・こえない・時計がもどってもふえない・動画でいっぱい
{
  const { MIZU } = await import('../src/data/mizu.js');
  const M = await import('../src/game/mizu.js');
  const C = MIZU.chargeMs, t0 = 1e12;
  const st = {};
  ok(M.mizuNow(st, t0).n === MIZU.max && M.mizuCan(st, t0), '力水：保存にない人はいっぱいから');
  ok(M.mizuLose(st, t0) === MIZU.max - 1 && M.mizuNow(st, t0 + C - 1).n === MIZU.max - 1 && M.mizuNow(st, t0 + C - 1).next === 1, '力水：負けで1つ減る・回復の前はそのまま');
  ok(M.mizuNow(st, t0 + C).n === MIZU.max && M.mizuNow(st, t0 + C).next === 0, '力水：待てば1つ回復');
  for (let i = 0; i < MIZU.max + 3; i++) M.mizuLose(st, t0 + 2 * C);
  ok(st.mizu.n === 0 && !M.mizuCan(st, t0 + 2 * C) && M.mizuNow(st, t0 + 2 * C).full === MIZU.max * C, '力水：0 より減らない・0 では出られない');
  ok(M.mizuNow(st, t0 + 2 * C + 3 * C + 5).n === 3 && M.mizuNow(st, t0 + 5 * C + 5).next === C - 5, '力水：3つ分待てば3つ・はんぱは次へ持ちこす');
  ok(M.mizuNow(st, t0 - 9 * C).n === 3 && M.mizuNow(st, t0 - 9 * C + C - 1).n === 3 && M.mizuNow(st, t0 - 8 * C).n === 4, '力水：時計がもどってもふえない（そこから数えなおす）');
  ok(M.mizuNow(st, t0 + 999 * C).n === MIZU.max && st.mizu.at === 0, '力水：いっぱいより多くならない');
  M.mizuLose(st, t0); M.mizuFill(st);
  ok(M.mizuNow(st, t0).n === MIZU.max, '力水：動画でいっぱい');
  ok(M.cleanMizu({ n: 99, at: 5 }).n === MIZU.max && M.cleanMizu({ n: -4, at: -5 }).n === 0 && M.cleanMizu({ n: 'x' }).n === MIZU.max && M.cleanMizu({ n: 2.9, at: 7.5 }).n === 2, '力水：こわれた保存をととのえる');
}
// 言葉の表（12/26・src/i18n/）：キーの過不足・コードにじかに書いた日本語・もどり（en → ja）・ためしの言語 xx
{
  const { readFileSync, readdirSync } = await import('node:fs');
  const { stripComments } = await import('./fontcheck.mjs');
  const I = await import('../src/i18n/index.js');
  const src = new URL('../src/', import.meta.url);
  const read = (p) => readFileSync(new URL(p, src), 'utf8');
  const ja = JSON.parse(read('i18n/ja.json'));
  const html = read('ui/page.html').replace(/<!--TOOLS-->[\s\S]*?<!--\/TOOLS-->/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const JP = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/;
  const files = ['ui', 'game'].flatMap((d) => readdirSync(new URL(d + '/', src)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`));
  // 使っているキー：page.html の data-t*・コードの t('…')・t(条件 ? '…' : '…')
  const used = new Set();
  for (const m of html.matchAll(/ data-t(?:-aria|-ph)?="([^"]*)"/g)) { used.add(m[1]); ok(m[1] in ja, `page.html のキーが ja.json にない: ${m[1]}`); }
  for (const f of ['data/text.js', ...files]) for (const m of stripComments(read(f)).matchAll(/(?<![\w.$])t\((?:[^'()]*\?\s*)?'([^']+)'(?:\s*:\s*'([^']+)')?/g)) {
    for (const k of [m[1], m[2]]) if (k) { used.add(k); ok(k in ja, `${f} のキーが ja.json にない: ${k}`); }
  }
  // 名前のデータ（data/*.js の id → 名前のキー）：id の全部にあって、余りがない
  const [Dt, Ds, Dp, Da, Db, Dc, Df, Dw] = await Promise.all(['titles', 'stages', 'papers', 'auras', 'banzuke', 'cpu-shapes', 'fukubako', 'shikona'].map((f) => import(`../src/data/${f}.js`)));
  const { DOHYO: Dd, DOHYO_DEFAULT, dohyoShort } = await import('../src/data/dohyo.js');
  const { FUKU_ITEMS } = await import('../src/game/fukubako.js');
  const pick = [DOHYO_DEFAULT, ...FUKU_ITEMS.filter((it) => it.kind === 'dohyo').map((it) => it.id.slice(2))];   // 本場所でえらべる土俵
  const NAMES = [
    ...Dt.TITLES.map((x) => ['title.' + x.id, x.t]), ...Object.entries(Dt.TITLE_ACH).map(([id, s]) => ['titleHow.' + id, s]),
    ...Object.entries(Ds.STAGES).flatMap(([id, S]) => [[`stage.${id}.name`, S.name], [`stage.${id}.note`, S.note]]),
    ...Object.entries(Dd).map(([id, d]) => ['dohyo.' + id, d.name]), ...pick.map((id) => [`dohyo.${id}.short`, dohyoShort(id)]),
    ...Object.entries(Dp.PAPERS).map(([id, p]) => ['paper.' + id, p.name]), ...Object.entries(Da.AURAS).map(([id, a]) => ['aura.' + id, a.name]),
    ...Db.BANZUKE.map((b) => ['rank.' + b.id, b.name]), ...[...Dc.CPU_SHAPES, Dc.OTEHON].map((s) => ['cpu.' + s.id, s.name]),
    ...Df.RARITY.map((r) => ['tier.' + r.id, r.name]), ...Object.entries(Df.KINDS).map(([k, s]) => ['kind.' + k, s]),
    ...Object.entries(Dw.SHIKONA_CATS).map(([k, s]) => ['wordGroup.' + k, s]),
  ];
  for (const [k, s] of NAMES) { used.add(k); ok(k in ja && s === ja[k] && s, `名前が言葉の表とちがう: ${k}`); }
  ok(Object.keys(Dt.TITLE_ACH).length === 12 && pick.length === 8, '名前：実績の称号と、えらべる土俵の数');
  for (const w of [...Dw.SHIKONA.kami, ...Dw.SHIKONA.shimo]) ok(w.cat in Dw.SHIKONA_CATS, `四股名の分類がない: ${w.id}`);
  for (const f of ['titles', 'stages', 'dohyo', 'papers', 'auras', 'banzuke', 'cpu-shapes', 'fukubako', 'shikona-yomi']) ok(!JP.test(stripComments(read(`data/${f}.js`))), `data/${f}.js に日本語がじかにある（ja.json へ）`);
  // 日本語のまま大きく出す言葉：表にある・見出し（h1）は全部入っている・tj
  for (const k of I.KEEP_JA) ok(k in ja, `KEEP_JA のキーが ja.json にない: ${k}`);
  for (const m of html.matchAll(/<h1[^<>]* data-t="([^"]*)"/g)) ok(I.KEEP_JA.has(m[1]), `見出しのキーが KEEP_JA にない: ${m[1]}`);
  ok(['kima.oshidashi', 'title.ti_oshi', 'rank.yokozuna', 'win', 'mode.honbasho'].every((k) => I.KEEP_JA.has(k)) && !I.KEEP_JA.has('html.title') && !I.KEEP_JA.has('titleHow.ti_oshi'), 'KEEP_JA の中身');
  ok(I.tj('kima.oshidashi') === '押し出し' && I.tj('mizu.label', { n: 2 }) === '力水 2', 'tj はいつも日本語');
  // 四股名のローマ字の読み：語の全部にある・余りがない・ASCII の小文字だけ
  const { SHIKONA_YOMI } = await import('../src/data/shikona-yomi.js');
  const { shikonaRomaji } = await import('../src/game/names.js');
  const words = [...Dw.SHIKONA.kami, ...Dw.SHIKONA.tsunagi, ...Dw.SHIKONA.shimo];
  for (const w of words) ok(w.id === 't_none' ? SHIKONA_YOMI[w.id] === '' : /^[a-z]+$/.test(SHIKONA_YOMI[w.id] || ''), `四股名の読みがない・形がちがう: ${w.id}`);
  ok(Object.keys(SHIKONA_YOMI).length === words.length, '四股名の読みに余りがある');
  ok(shikonaRomaji(['k_korekara', 't_no', 's_bocchan']) === 'Korekara no Botchan' && shikonaRomaji(['k_ookami', 't_none', 's_fuji']) === 'Okami Fuji' && shikonaRomaji(['k_yama', 't_ga', 's_o']) === 'Yama ga O' && shikonaRomaji(null) === '', '四股名のローマ字');
  const spare = Object.keys(ja).filter((k) => !used.has(k));
  ok(!spare.length, `ja.json の使っていないキー: ${spare.join(' ')}`);
  // page.html の字と表が同じ（日本語は HTML の字をそのまま出すので、表だけ直すとずれる）
  for (const m of html.matchAll(/ data-t="([^"]*)"[^<>]*>(?:<svg(?:(?!<\/svg>)[\s\S])*<\/svg>)?([^<>]*)/g)) ok([].concat(ja[m[1]])[0] === m[2], `page.html の字と ja.json がちがう: ${m[1]}`);
  for (const m of html.matchAll(/ aria-label="([^"]*)" data-t-aria="([^"]*)"/g)) ok(ja[m[2]] === m[1], `page.html の aria-label と ja.json がちがう: ${m[2]}`);
  // page.html の日本語にはキーがある（筆の絵の字は、どの言語でも日本語のまま）
  const ART = ['紙一重', '入', '門', '東', '西', 'ひがぁしぃ', 'にぃしぃ', '対', '勝負', '福'];
  const bare = html.replace(/<script>[\s\S]*?<\/script>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '');
  for (const m of bare.matchAll(/<(\w+)([^<>]*)>([^<>]*)/g)) {
    if (JP.test(m[3]) && !/ data-t="/.test(m[2])) ok(ART.includes(m[3].trim()), `page.html の日本語にキーがない: ${m[3].trim()}`);
    if (JP.test((m[2].match(/ (?:aria-label|placeholder|title|alt)="[^"]*"/g) || []).join(''))) ok(/ data-t-(aria|ph)="/.test(m[2]), `page.html の属性の日本語にキーがない: ${m[2].trim()}`);
  }
  // コードにじかに書いた日本語（画面に出る字は表へ）。のこしてよい物だけ、ここに
  const ALLOW = [
    ['ui/roster.js', '＋'],                  // 空きの枠の印（絵のかわり）
    ['ui/settei.js', '/[\\s\\-ー－]/g'],       // 引き継ぎコードに打たれた線を外す
    ['ui/shots.js', "'　'"], ['ui/shots.js', "'・'"],   // スクショの場面だけ
  ];
  for (const f of files) {
    if (/^ui\/tools(heet)?\.js$/.test(f)) continue;   // 試しのページだけの道具
    let s = stripComments(read(f)).replace(/console\.\w+\([^\n]*/g, '').replace(/new Error\(`[^`]*`\)/g, '');   // console と、画面に出ない失敗の理由
    for (const [af, a] of ALLOW) if (af === f) { ok(s.includes(a), `許しリストの物がもうない: ${f} ${a}`); s = s.split(a).join(''); }
    for (const line of s.split('\n')) if (JP.test(line)) ok(false, `${f} に日本語がじかにある（ja.json へ）: ${line.trim().slice(0, 80)}`);
  }
  // 入れかえ・もどり
  const quiet = console.warn; let warns = 0;
  console.warn = () => { warns++; };
  ok(I.lookup([{ a: '{0}と{n}と{x}' }], 'a', { 0: 'い', n: 0 }) === 'いと0と{x}', '言葉：入れかえ');
  ok(I.lookup([undefined, { a: 'en' }, { a: 'ja', b: 'ja' }], 'a') === 'en' && I.lookup([{}, { a: 'en' }, { a: 'ja', b: 'ja' }], 'b') === 'ja', '言葉：ないときは en → ja');
  ok(I.lookup([ja], 'zz.nai') === 'zz.nai' && I.lookup([ja], 'zz.nai') === 'zz.nai' && warns === 1, '言葉：ないキーは名前を返して1回だけ知らせる');
  console.warn = quiet;
  ok(I.curLang() === 'ja' && I.t('mizu.label', { n: 3 }) === '力水 3' && T.rec({ w: 2, l: 1 }) === '2勝1敗' && T.rec(null) === '0勝0敗', '言葉：日本語の字');
  // えらび方
  const all = I.LANGS, pk = (o, has = all) => I.pickLang(o, has);
  ok([['zh-TW', 'zh-Hant'], ['zh-HK', 'zh-Hant'], ['zh-Hant-JP', 'zh-Hant'], ['zh-CN', 'zh-Hans'], ['zh', 'zh-Hans'], ['pt-PT', 'pt-BR'], ['es-MX', 'es'], ['en-GB', 'en'], ['ko-KR', 'ko'], ['it-IT', null], ['', null]].every(([a, b]) => I.matchLang(a) === b), '言葉：端末の言語の寄せ方');
  ok(pk({ q: 'de', saved: 'fr', device: ['ko'] }) === 'de' && pk({ q: null, saved: 'fr', device: ['ko'] }) === 'fr' && pk({ device: ['it', 'ko-KR'] }) === 'ko' && pk({ device: ['it'] }) === 'en', '言葉：えらぶ順（URL → 保存 → 端末 → en）');
  ok(pk({ q: 'en', saved: 'en', device: ['en-US'] }, ['ja']) === 'ja' && pk({ q: 'xx' }, ['ja']) === 'xx' && Object.keys(I.TABLES).every((l) => all.includes(l)), '言葉：表のない言語はえらばない・xx');
  // xx：日本語の字の数の3倍・入れかえと改行と数字はのこる・日本語はのこらない
  ok(I.pseudo('力水') === 'Xxxxxx' && I.pseudo('あと{h}時間{m}分').match(/\{\w\}/g).join('') === '{h}{m}' && I.pseudo('あ\n1つ').startsWith('Xxx\n1'), '言葉：xx の作り方');
  for (const [k, v] of Object.entries(ja)) for (const s of [].concat(v)) {
    const p = I.pseudo(s), n = [...s].filter((c) => /[\u3005\u3041-\u309f\u30a1-\u30fa\u30fc-\u30ff\u3400-\u9fff]/.test(c)).length;
    ok(!JP.test(p) && p.length >= n * 3 && p.length <= n * 3 + (s.length - n) * 3 && (s.match(/\{\w+\}|\n|\d/g) || []).join() === (p.match(/\{\w+\}|\n|\d/g) || []).join(), `言葉：xx がおかしい: ${k}「${p}」`);
  }
  // どの言語の表も ja と同じ形：キー・入れかえの印・改行の数・配列の長さ。向きを変える見えない字などがまざっていない
  for (const [l, tb] of Object.entries(I.TABLES)) {
    for (const k of Object.keys(ja)) if (!(k in tb)) ok(false, `言葉：${l} にキーがない: ${k}`);
    for (const [k, v] of Object.entries(tb)) {
      if (!(k in ja)) { ok(false, `言葉：${l} に余りのキー: ${k}`); continue; }
      const A = [].concat(ja[k]), B = [].concat(v), marks = (x) => (x.match(/\{\w+\}/g) || []).sort().join();
      ok(Array.isArray(v) === Array.isArray(ja[k]) && A.length === B.length, `言葉：${l} の配列の長さがちがう: ${k}`);
      B.forEach((x, i) => {
        ok(typeof x === 'string' && x.trim() !== '' || A[i].trim() === '', `言葉：${l} がからっぽ: ${k}`);
        ok(marks(x) === marks(A[i] || ''), `言葉：${l} の入れかえの印がちがう: ${k}`);
        ok((x.match(/\n/g) || []).length === ((A[i] || '').match(/\n/g) || []).length, `言葉：${l} の改行の数がちがう: ${k}`);
        ok(!/[\u200b-\u200f\u202a-\u202e\ufeff]/.test(x), `言葉：${l} に見えない字: ${k}`);
      });
    }
    // 字から名前をさがす（keyOf）ので、同じ種類の名前はかさならない
    for (const pre of ['title.', 'rank.', 'cpu.']) { const vs = Object.keys(tb).filter((k) => k.startsWith(pre)).map((k) => tb[k]); ok(new Set(vs).size === vs.length, `言葉：${l} の ${pre} に同じ名前がある`); }
    ok(I.LANG_NAMES[l], `言語の名前がない: ${l}`);
  }
  // アプリの言語（window.APP_LANGS）があれば、それだけを見る（navigator は見ない）・配列でも字でも・空ならブラウザの言語
  ok(I.deviceLangs({ APP_LANGS: ['de-DE'] }, { languages: ['ja'] }).join() === 'de-DE' && I.deviceLangs({ APP_LANGS: 'ko-KR, en' }, { language: 'ja' }).join() === 'ko-KR,en' && I.deviceLangs({ APP_LANGS: [] }, { languages: ['ja'] }).join() === 'ja' && I.deviceLangs({}, { languages: [], language: 'fr' }).join() === 'fr' && I.deviceLangs(null, null).length === 0, '言葉：APP_LANGS');
  // iOS の形（言語-地域・言語-文字-地域）を頭から合わせる・1番目から順に・どれにも当たらなければ en
  ok(['zh-Hans-CN', 'zh-Hans-JP', 'zh-CN'].every((x) => pk({ device: [x] }) === 'zh-Hans') && ['zh-Hant-TW', 'zh-Hant-HK', 'zh-TW', 'zh-HK'].every((x) => pk({ device: [x] }) === 'zh-Hant') &&
    pk({ device: ['pt-PT'] }) === 'pt-BR' && pk({ device: ['es-ES'] }) === 'es' && pk({ device: ['es-MX'] }) === 'es' && pk({ device: ['ko-KR'] }) === 'ko' && pk({ device: ['ja-JP'] }) === 'ja' &&
    pk({ device: ['it-IT', 'de-DE', 'en-US'] }) === 'de' && pk({ device: ['it-IT', 'nl-NL'] }) === 'en', '言葉：iOS の言語の形');
  // 帳面の取組記録：id で残し、前の記録（字だけ・どの言語の字でも）も読める
  {
    const { logEntry, cleanLog, logWho } = await import('../src/game/log.js');
    const { nameParts, textLen } = await import('../src/ui/sub.js');
    const o = { mode: 'keiko', stage: 'hyojun', seed: 1, me: Dc.CPU_SHAPES[0].pts, foe: Dc.CPU_SHAPES[1].pts, winner: 'a', kind: 'out', a: { name: 'x', sub: 'Rookie', ids: ['k_yama', 't_no', 's_o'], ti: 'ti_oshi', rank: 'Juryo', ri: 4 }, b: { name: 'Octopus', cpu: 'tako' } };
    const e = cleanLog(JSON.parse(JSON.stringify([logEntry(o)])))[0];
    ok(e.a.ids.join() === 'k_yama,t_no,s_o' && e.a.ti === 'ti_oshi' && e.a.ri === 4 && e.b.cpu === 'tako', '取組記録：id で残っていない');
    const wa = logWho(e.a), wb = logWho(e.b);
    ok(wa.name === '山の王' && wa.sub === '押しの一手' && wa.rank === '十両' && wb.name === 'タコ', `取組記録：id から字（${wa.name} ${wa.sub} ${wa.rank} ${wb.name}）`);
    const old = logWho({ pts: [], name: '山の王', sub: 'Rookie', rank: '横綱' }), odd = logWho({ pts: [], name: 'なぞ', sub: 'なぞ', rank: '' });
    ok(old.name === '山の王' && old.sub === '新弟子' && old.rank === '横綱' && odd.name === 'なぞ' && odd.sub === 'なぞ' && odd.rank === '', '取組記録：前の記録（字だけ）');
    const bad = cleanLog([Object.assign({}, e, { a: Object.assign({}, e.a, { ids: ['x'], ti: 'x', ri: 99, cpu: 'x' }) })])[0].a;
    ok(!('ids' in bad) && !('ti' in bad) && !('ri' in bad) && !('cpu' in bad), '取組記録：知らない id を残している');
    ok(nameParts('山の王').sub === '' && nameParts('山の王').big === '山の王' && textLen('Ab王') === 3, '日本語のときは小さい訳を出さない');
  }
  // 縦の送りがない端末（#78）：2字の上のはしの差が字の半分より小さいときだけ、しるしをつける
  {
    const { noAdvance, tateParts } = await import('../src/ui/tate.js');
    const at = (top, width = 52) => ({ top, width });
    ok(noAdvance(at(0), at(0), 40) && noAdvance(at(287.13), at(287.34), 11) && noAdvance(at(0), at(19), 40), '縦の送り：送りが0のふりで、しるしがつかない');
    ok(!noAdvance(at(0), at(40), 40) && !noAdvance(at(0), at(20), 40) && !noAdvance(at(100.5), at(111.5), 11), '縦の送り：送りが正しいのに、しるしがつく');
    ok(!noAdvance(at(0, 0), at(0, 0), 40) && !noAdvance(at(0), at(0), 0) && !noAdvance(at(NaN), at(0), 40) && !noAdvance(null, at(0), 40), '縦の送り：はかれないときは、ふつうの端末');
    ok(JSON.stringify(tateParts('对阵Kyu no·侧5')) === JSON.stringify([['对', true], ['阵', true], ['Kyu no·', false], ['侧', true], ['5', false]]), '縦の送り：積む字の分け方');
  }
  // 保存：lang（表の決まりの言語だけ・ほかは null）
  const { loadState, saveData } = await import('../src/game/save.js');
  const had = globalThis.localStorage;
  const load = (d) => { Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => JSON.stringify(d) }, configurable: true, writable: true }); return loadState(); };
  ok(load({}).lang === null && load({ lang: 'ko' }).lang === 'ko' && load({ lang: 'qq' }).lang === null && saveData(load({ lang: 'ko' })).lang === 'ko' && saveData(load({})).lang === null, '言葉：保存の lang');
  Object.defineProperty(globalThis, 'localStorage', { value: had, configurable: true, writable: true });
}
console.log(fails ? `NG ${fails}件` : `OK（指紋 ${fp}）`);
process.exit(fails ? 1 : 0);
