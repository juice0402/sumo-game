// はじまり：物理を用意して、画面をつなぐ
//   タイトル → 相撲部屋 →「勝負」→ 巡業（土俵巡業の抽選）／本場所（番付）／稽古（CPU）→ 力士選出 → 取組
//   相撲部屋 → 力士（3枠）→ 力士の編集（四股名・称号・切り直す・引退）
import { T } from '../data/text.js';
import { applyText, onSetLang } from '../i18n/index.js';
import { addSub, nameParts, TL, SEP } from './sub.js';
import { STAGES, HONBASHO_STAGE } from '../data/stages.js';
import { setRapier } from '../sim/battle.js';
import { loadState, saveState, saveData, newRikishi, addRec, wipeSave } from '../game/save.js';
import { shikonaText, titleText, randomShikona, ownedWords } from '../game/names.js';
import { CPU_SHAPES } from '../data/cpu-shapes.js';
import { rankOf, rankIdx } from '../game/rating.js';
import { BANZUKE } from '../data/banzuke.js';
import { drawStage, stagesOf, slotIndex } from '../game/jungyo.js';
import { initCut } from './cut.js';
import { unpackLib } from './unpack.js';
import { initPick, drawShapeThumb } from './pick.js';
import { initBout } from './bout.js';
import { initToolSheet } from './toolsheet.js';
import { initSettei } from './settei.js';
import { initHeya } from './heya.js';
import { reset as resetChoose } from './choose.js';
import { renderSlots, initEdit, fitText, headText, setN } from './roster.js';
import { choose, DON_VOL } from './choose.js';
import { kobanFor, todayKey, ownedPapers, ownedAuras, ownedDohyo, shownItems } from '../game/fukubako.js';
import { afterBout } from '../game/titles.js';
import { initGameCenter, gcTitles, gcHonbasho } from '../game/gamecenter.js';
import { logEntry, addLog, logWho } from '../game/log.js';
import { serverNow, refresh, syncRikishi, startBout, reportMismatch, pushSave, issueCode, transfer, deleteRoom } from '../net/api.js';
import { LINKS, TERMS_VER } from '../data/net.js';
import { initReport } from './report.js';
import { initChomen } from './chomen.js';
import { initTapGuard } from './tapguard.js';
import { initMizu } from './mizu.js';
import { DOHYO, DOHYO_DEFAULT, dohyoShort } from '../data/dohyo.js';
import { PAPERS, PAPER_DEFAULT } from '../data/papers.js';
import { AURAS, AURA_DEFAULT } from '../data/auras.js';
import { initFuku } from './fuku.js';
import { loadPaperTextures, loadDohyoTextures } from './papertex.js';
import { loadVenueArt } from './venue.js';
import { initTitleList } from './titlelist.js';
import { initJungyo, initBanzuke, initSelect, initDohyoPick } from './match.js';
import { unlockAudio, playSfx, sfxReady } from './sound.js';
import { forScreen as bgmFor } from './bgm.js';
import { applyButtonArt } from './btnart.js';
import { applyObi } from './obi.js';
import { initFit } from './fit.js';
import { initShots } from './shots.js';

applyText(document);   // 日本語のときは何もしない。ほかのつなぎより先に（見出しなどは字を読んで大きさを決める）
applyButtonArt();
applyObi();
// 字は同梱（assets/ の woff2・ビルドが @font-face を入れる）。canvas に書く字（切る画面・会場）のために先に読んでおく
try { if (document.fonts) for (const f of ['16px "Yuji Syuku"', '500 16px "Zen Kaku Gothic New"']) document.fonts.load(f).catch(() => {}); } catch (e) { /* 端末の字で続ける */ }

const state = loadState();
state.seed = (Date.now() % 9973) + 1;
const save = () => saveState(state);
onSetLang((lang) => { state.lang = lang; save(); });
initGameCenter(state);   // 開いたときに、持っている実績と最高記録を Game Center へ送りなおす（アプリだけ）
const activeSlot = () => state.slots[state.active];
const hasRikishi = () => state.slots.some(Boolean);
// 名前・称号は字と、帳面に残す id（ids・ti。番付は rk で ri も）。帳面は id から、見るときの言語の字で出す（game/log.js の logWho）
const who = (s) => ({ name: shikonaText(s.shikona), sub: titleText(s.title), ids: s.shikona, ti: s.title });
const rk = (rate) => ({ rank: rankOf(rate).name, ri: rankIdx(rate) });
// 取組のあと：実績の称号（11/26 しょーくん「C」）。新しく手に入れた称号の字を返す
function titlesAfter(mode, r, kima, foeId) {
  const got = afterBout(state, { mode, winner: r.winner, kima, foeId, hour: new Date().getHours() });
  gcTitles(got);   // Game Center の実績（アプリだけ・11/30 #64）
  return got.map(titleText);
}

// 帳面の取組記録（#28）：終わった取組を、リプレイに要る物といっしょに残す。opt は bout.start にわたした物・info は { seed, drive }
function logBout(mode, me, foe, opt, r, kima, info, sid) {
  addLog(state, logEntry({ sid,
    mode, stage: opt.stage, look: opt.look, venue: opt.venue, upset: opt.cheer && opt.cheer.upset, drive: info && info.drive, seed: info && info.seed,
    me: me.shape, foe: foe.pts, a: opt.a, b: opt.b, papers: opt.papers, auras: opt.auras, winner: r.winner, kind: r.kind, kima,
  }));
}

// 画面の行き来（もどるボタンは1つ前へ）
let cur = null;
const nav = [];
const onShow = {};
// 画面を開くと、ボタンやカードが右から順にシュッと入る（紙のシュッを重ねる・少しずつ大きく高く＝「しししシュッ」・11/26 しょーくん「カードがシュって出る音がメイン」）
const ENTER = '.hero, .cols > *, .stagecards > *, .sched > *, .rl-col, .actions > *, .note, .drive';
function enter(el) {
  resetChoose(el);   // メニューでえらんだ動き（朱の帯・すべって消えた列）をもとへ
  el.classList.remove('enter');
  void el.offsetWidth;   // 動きを最初から
  const items = [...el.querySelectorAll(ENTER)].filter((c) => !c.matches('.chlist > :nth-child(n+8)'));   // 帳面の長い一覧は、見えるはじめの列だけ
  items.forEach((c, i) => c.style.setProperty('--i', i));
  el.classList.add('enter');
  const n = Math.min(items.length, 6);
  for (let i = 0; i < n; i++) setTimeout(() => playSfx('shu', { vol: 0.3 + i * 0.06, rate: 1 + i * 0.05 }), 40 + i * 58);
}
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  cur = id;
  bgmFor(id);   // 画面ごとの曲（11/30 BGM・data/bgm.js の SCENE_OF）
  if (onShow[id]) onShow[id]();
  const el = document.getElementById(id);
  if (id !== 's-bout' && id !== 's-cut') enter(el);
}
function go(id) { if (cur && cur !== id && cur !== 's-title' && cur !== 's-bout') nav.push(cur); show(id); }
function back() { show(nav.pop() || 's-home'); }
function home() { nav.length = 0; show('s-home'); }

// 重いもの（物理 3.4MB・3D 0.7MB・効果音）は、はじめの画面を出してから動かす（はじめの画面を早く出すため）。
// ビルドが <script type="text/plain" id="lib-…"> に入れておいたものを、1つずつ動かす（あいだに画面を描けるように少し待つ）
let ready = null;
function loadLibs() {
  if (ready) return ready;
  // 重いものは gzip して入れてある（unpack.js）。1つずつ、画面に息つぎさせながら（30ms あけて）ほどく
  const pause = () => new Promise((ok) => setTimeout(ok, 30));
  const run = (id) => pause().then(() => unpackLib(id)).then((bytes) => {
    if (!bytes) return;
    const s = document.createElement('script');
    s.text = new TextDecoder().decode(bytes);
    document.head.appendChild(s);
  });
  const domReady = new Promise((ok) => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ok, { once: true }); else ok();
  });
  ready = domReady
    .then(() => {
      try {
        const A = window.SUMO_ASSETS;
        if (A && A.sfx) { window.SUMO_SFX = { ...A.sfx }; sfxReady(); }   // assets/ の効果音（11/28〜・D）
        if (A && A.bgm) window.SUMO_BGM = { ...A.bgm };   // 曲（11/30・使うときに1曲ずつ読む）
      } catch (e) { /* 音なしで続ける */ }
      loadPaperTextures();   // 紙質のテクスチャ（Codex の絵・タイトルの間に読む。読む前はコードのもよう）
    })
    .then(() => run('lib-rapier'))
    // 物理の wasm は assets/ のファイル：fetch → arrayBuffer（instantiateStreaming は使わない＝App Store のアプリは wasm の種類を伝えない）
    .then(() => fetch(window.SUMO_ASSETS.wasm).then((r) => { if (!r.ok && r.status !== 0) throw new Error('wasm ' + r.status); return r.arrayBuffer(); }))
    .then((buf) => { window.__SUMO_WASM = buf; return window.RAPIER.init(); })
    .then(() => { delete window.__SUMO_WASM; setRapier(window.RAPIER); return run('lib-three'); });
  ready.catch(() => {
    const el = document.getElementById('err');
    el.textContent = T.noWasm;
    el.hidden = false;
  });
  return ready;
}

function boot() {
  // 縦の見出し・メニューの字・勝負の説明は、どの画面の高さでも1列に収まる大きさに（CSS が 100cqh と --n から決める）
  // 小さい訳（日本語のほかの言語だけ・i18n の applyText が data-sub に入れておく）：見出しと札のそばに
  for (const h of document.querySelectorAll('.screen.v > .bar h1')) headText(h, h.textContent, h.dataset.sub);
  for (const h of document.querySelectorAll('.sheet > .bar h1, #s-cut > .bar h1')) {
    const ruby = TL && h.querySelector('small');   // 力水：読み・訳
    if (ruby) { ruby.className = 'tr'; const big = h.firstChild.textContent.trim(); ruby.textContent = [...new Set([ruby.textContent, h.dataset.sub])].filter((x) => x !== big).join(T.dot); } else addSub(h, h.dataset.sub, 'in');
  }
  if (TL) {   // 四股名をさずかる：「入門」の印を力士の見本といっしょに（名前にかけない・style.css の .mmside）
    const side = document.createElement('div'), mc = document.getElementById('mm-cv');
    side.className = 'mmside';
    mc.before(side);
    side.append(mc, document.querySelector('.meihan'));
  }
  for (const el of document.querySelectorAll('.modecard b, .modecard span')) { setN(el); if (el.dataset.sub) addSub(el, el.dataset.sub, el.closest('.setcols') ? 'in' : 'after'); }
  // 部屋のメニューは、どの項目も同じ字の大きさ（いちばん長い字の数に合わせる・11/26 しょーくん「勝負と力士をつくるの大きさが違う」）
  const lbls = [...document.querySelectorAll('.menu .lbl')];
  const nMax = Math.max(...lbls.map((el) => Array.from(el.textContent).length));
  for (const el of lbls) { el.style.setProperty('--n', String(nMax)); addSub(el, el.dataset.sub, 'after', true); }
  // 道具（試しのページだけ・index.html では toolsheet-off.js＝なし）。試しだけの切りかえを先に決めるので、はじめに
  const tools = initToolSheet({ state, save, activeSlot, loadLibs, home, repaintHome: () => heya.home(state), demo: (id) => demoBout(id), mizu: () => mizu });
  let editSlot = 0, bzTitle = 'bzTitle', stamping = false;
  const venueLv = () => (state.venueView != null ? state.venueView : rankIdx(state.rate));   // 本場所の会場の番付（道具で見る番付をかえられる）
  // 切る：どの枠を切るか・切ったあとどこへ行くか
  let cutSlot = 0, afterCut = null, deciding = false;
  function cutFor(i, then, opt) {
    cutSlot = i;
    afterCut = then;
    deciding = false;
    go('s-cut');
    const old = state.slots[i] ? state.slots[i].shape : null;
    cut.show(old, Object.assign({ again: !!old }, opt));   // 切り直しは、描きなおすまで決定を押せない
  }
  const cut = initCut({
    onDecide(pts) {
      // 決定は1回だけ（11/30 連打のデバッグ）：物理を読みこみ中に連打すると、次へ進む（初土俵・もどる）が何回も走っていた
      if (deciding) return;
      deciding = true;
      playSfx('kami', { vol: 0.8 });
      const s = state.slots[cutSlot];
      const isNew = !s;
      if (s) s.shape = pts; else state.slots[cutSlot] = newRikishi(pts, ownedWords(state.words));
      state.active = cutSlot;
      save();
      // 読みこみを待つあいだに「もどる」で出ていたら、次へは進まない（形は保存ずみ）
      loadLibs().then(() => { deciding = false; if (cur === 's-cut') afterCut(isNew); }, () => { deciding = false; });
    },
  });
  document.getElementById('b-cutback').addEventListener('click', back);

  // 稽古（CPU 5体）
  const pick = initPick({
    getShape: () => (activeSlot() ? activeSlot().shape : null),
    getDrive: () => state.drive,
    setDrive(d) { state.drive = d; save(); },
    onFight(foe) {
      show('s-bout');
      const me = activeSlot();
      bout.start(me.shape, foe, state.seed++, {
        mode: 'keiko', a: who(me), b: { name: foe.name, cpu: foe.id }, papers: [me.paper], auras: [me.aura],
        // 稽古は戦績・小判なし。称号（研究熱心など）だけ
        onResult(r, kima, info) { const t = titlesAfter('keiko', r, kima, foe.id); logBout('keiko', me, foe, this, r, kima, info); save(); return { text: '', titles: t }; },
      });
    },
    onBack: back,
  });
  onShow['s-pick'] = () => {
    pick.show();
    const s = activeSlot(), me = document.getElementById('me-text'), nm = nameParts(s ? shikonaText(s.shikona) : T.yourShape);
    fitText(me, nm.big);
    addSub(me, nm.sub);
  };

  const bout = initBout({
    getDrive: () => state.drive,
    getShort: () => state.short,
    onFoe() { show('s-pick'); },
    onRecut() { cutFor(state.active, () => { pick.resetMarks(); show('s-pick'); }); },
    onNext(mode) { if (mode === 'shodohyo') show('s-meimei'); else openSelect(mode); },
    onHome: home,
    onReport(id) { reportUi.open(id); },   // 通報（#34・オンラインの取組と、その帳面のリプレイ）
  });
  const reportUi = initReport({ state, save });
  // 利用規約・プライバシーポリシー・お問い合わせ（ios-kobo のページ）
  for (const a of document.querySelectorAll('a.lnk')) a.href = LINKS[a.dataset.link] || '#';

  // 巡業・本場所：選出 → 取組。相手と勝敗はサーバーが決める（#33・本物の相手＋足りなければ CPU）。稽古は今までどおり手元の CPU
  const select = initSelect();
  let match = null;
  // はじめて本場所・巡業に入るとき（#34）：「同意して始める」まではサーバーに何も送らない。利用規約の版が上がったらもう一度
  const agreeSheet = document.getElementById('s-agree');
  document.getElementById('ag-text').textContent = T.agree;
  let agreeThen = null;
  const closeAgree = () => { agreeSheet.hidden = true; agreeThen = null; };
  document.getElementById('ag-ok').addEventListener('click', () => { const f = agreeThen; state.agree = TERMS_VER; save(); closeAgree(); playSfx('don', { vol: DON_VOL }); if (f) f(); });   // ドンは決定のボタンと同じ大きさ（11/29 夜・前は 0.8 で、いちばん大きい音だった）
  document.getElementById('ag-no').addEventListener('click', closeAgree);
  document.getElementById('ag-close').addEventListener('click', closeAgree);
  // 力水（12/26）：本場所と巡業で負けると1つ減り、待てば回復する。なくなったら取組に出られない（稽古はいつでも）→ シートで知らせる
  const mizu = initMizu({ state, save });
  function openSelect(mode, fresh) {
    if (state.agree !== TERMS_VER) { agreeThen = () => openSelect(mode, fresh); agreeSheet.hidden = false; return; }
    if (!mizu.can()) { mizu.open(); return; }
    // 巡業の土俵は、端末の時計でなくサーバーの時刻で抽選（サーバーも開催中か見る）
    const stage = mode === 'jungyo' ? drawStage(serverNow(), Math.random) : HONBASHO_STAGE;
    match = { mode, stage };
    if (fresh) go('s-select'); else show('s-select');
  }
  const recLine = (mode) => (mode === 'honbasho' ? `${T.rateLine(rankOf(state.rate).name, state.rate)}${SEP}${T.rec(state.hon)}` : T.rec(state.jun));
  onShow['s-select'] = () => {
    // 巡業は抽選ずみの土俵の箱（絵と大きさ）を、えらんでいるあいだに先に作っておく（11/28 夜 #19）
    if (match.mode === 'jungyo') loadLibs().then(() => bout.warm(-1, match.stage), () => {});
    showSelect();
    mizu.paint();
    // サーバーの番付・勝敗に書きかえ、登録の3体を送っておく（ほかの人の相手に出る）。つながらなければ下のひとことで知らせる
    const m = match;
    refresh(state, save).then(() => syncRikishi(state, save)).then(() => { if (match === m && cur === 's-select') select.rec(recLine(m.mode)); },
      (e) => { if (match === m && cur === 's-select' && !stamping) select.note(T.net[e.code] || T.net.offline, true); });
  };
  const showSelect = () => select.show({
    mode: match.mode, stage: match.stage, drawn: match.mode === 'jungyo', slots: state.slots, active: state.active,
    // 勝敗とレートは部屋（ユーザー）のもの：本場所は番付・レート・本場所の勝敗、巡業は巡業の勝敗（11/26 しょーくん）
    rec: recLine(match.mode),
    // 選んだ列に朱の帯をベタッと＋太鼓ドドン、朱の判子「出」をポン → ほかは下へ抜けて取組へ。サーバーへの問い合わせは動きと同時に
    onPick(i, btn) {
      if (stamping || !state.slots[i]) return;
      if (!mizu.can()) { mizu.open(); return; }
      stamping = true;
      btn.classList.add('oshi');   // 朱の判子「出」（.stamp は結果の勝・負の判子と名前がかぶるので oshi）
      const m = match;
      const ask = startBout(state, save, { mode: m.mode, slot: i, stage: m.stage });
      ask.catch(() => {});
      choose(btn, () => Promise.all([loadLibs(), ask]).then(([, res]) => { stamping = false; fight(i, res); }, (e) => { stamping = false; netFail(m, e); }), state.short);
    },
  });
  // つながらない・版がちがう・待って など：力士選出にもどって、下のひとことで知らせる
  function netFail(m, e) {
    const code = (e && e.code) || 'offline';
    if (code === 'stage' && m.mode === 'jungyo') m.stage = drawStage(serverNow(), Math.random);   // 枠が変わった → 抽選しなおす
    show('s-select');
    select.note(T.net[code] || T.net.offline, true);
  }
  function fight(i, res) {
    const me = state.slots[i];
    if (!me) return;
    state.active = i;
    // 力水：負けはサーバーがもう決めているので、ここで減らす（取組のとちゅうでアプリを閉じても同じ）。知らせるのは結果のひとこと
    const mizuLost = res.win === 'b' && mizu.lose();
    save();
    // サーバーから届いた相手（人の力士か CPU・どちらも同じ形）
    const foe = { id: 'online', pts: res.foe.pts, shikona: res.foe.name, title: res.foe.title, rate: res.foe.rate, paper: res.foe.paper, aura: res.foe.aura };
    const m = match;
    const before = rankOf(res.rate.before);
    show('s-bout');
    bout.start(me.shape, foe, res.seed, {
      mode: m.mode, stage: m.stage, drive: 'hop',   // オンラインはいつも「ぴょこぴょこ」（サーバーと同じ）
      reportId: res.id,   // 結果に「通報」（#34）
      // 本場所はカットインに番付も
      a: Object.assign(who(me), rk(res.rate.before)), b: Object.assign(who(foe), rk(foe.rate)),
      papers: [me.paper, foe.paper], auras: [me.aura, foe.aura],
      look: m.mode === 'honbasho' ? state.dohyo : null,   // 本場所は、えらんだ土俵スキン（見た目だけ）
      // 本場所の会場の飾り（番付が上がるほど賑やかに・11/27 しょーくん）。道具の「本場所の会場」で見る番付をかえられる
      venue: m.mode === 'honbasho' ? venueLv() : -1,
      // 決着の演出（11/27）：番付が上の相手に勝てば座布団が舞う（upset＝番付の差）。道具の「いつも見る」では勝ち負けによらず
      cheer: { upset: rankIdx(foe.rate) - rankIdx(res.rate.before), test: !!state.cheerTest },
      onResult(r, kima, info) {
        // 勝敗はサーバーが正。手元の取組とちがったら（ふつうは起きない）サーバーの勝敗で数えて、ずれを知らせる
        if (r.winner !== res.win) reportMismatch(state, res.id, r);
        const rr = r.winner === res.win ? r : Object.assign({}, r, { winner: res.win });
        logBout(m.mode, me, foe, this, rr, kima, info, res.id);
        addRec(me.rec, rr.winner);
        // 小判（巡業・本場所）：勝ち30・負け10・その日の初勝利+100（data/fukubako.js）
        const kb = kobanFor(state, rr.winner, todayKey());
        const kbText = T.dot + T.kobanGain(kb.n, kb.first) + (mizuLost ? T.dot + T.mizu.lose : '');
        const titles = titlesAfter(m.mode, rr, kima);
        if (m.mode === 'honbasho') gcHonbasho(state, res.rate.before, res.rate.after);   // Game Center のランキング（いちばん高かったレート＝保存の best・アプリだけ）
        save();
        pushSave(state, saveData(state));   // 引き継ぎ用に預ける（5分に1回まで・届かなくてもよい）
        if (m.mode === 'honbasho') {
          const after = rankOf(res.rate.after), d = res.rate.after - res.rate.before;
          const move = after.min > before.min ? SEP + T.promote(after.name) : after.min < before.min ? SEP + T.demote(after.name) : '';
          return { text: T.rateGain(after.name, res.rate.after, d) + move + kbText, titles, promo: after.min > before.min ? after.name : null };
        }
        return { text: `${STAGES[m.stage].name}${SEP}${T.mode.jungyo} ${T.rec(state.jun)}` + kbText, titles };
      },
    });
  }

  // 部屋・勝負
  const heya = initHeya({
    onStart: home,
    getShort: () => state.short,
    onRoster() { if (hasRikishi()) go('s-roster'); else startIntro(); },
    onShobu() { if (hasRikishi()) go('s-mode'); else startIntro(); },
    onJungyoMatch() { go('s-jungyo'); },   // 土俵巡業の予定は、巡業をえらんだ人だけが見る（11/25 部屋のメニューから外した）
    onHonbasho() { bzTitle = 'mode.honbasho'; go('s-banzuke'); },
    onKeiko() { pick.resetMarks(); go('s-pick'); },
    onFuku() { go('s-fuku'); },
    onChomen() { go('s-chomen'); },
    onSettei() { go('s-settei'); },
  });

  // 帳面（#28）：取組記録（押すとリプレイ）・実績・図鑑。リプレイは保存した物から同じ取組を作りなおして見せるだけ（記録にさわらない）
  const chomen = initChomen({
    getState: () => state,
    getOwned: () => shownItems(state),
    onReplay(e) {
      // 物理（と本場所は会場の絵）を読んでから
      Promise.all([loadLibs(), e.mode === 'honbasho' ? loadVenueArt() : null]).then(() => replay(e), () => {});
    },
  });
  // 見た目の id（土俵スキン・紙質・気）は、今の一覧にない物ならいつもの物で（見た目だけ・勝敗は変わらない）
  function replay(e) {
    const a = logWho(e.a), b = logWho(e.b);   // 名前・称号・番付は、いまの言語の字で
    show('s-bout');
    bout.start(a.pts, { pts: b.pts, name: b.name }, e.seed, {
      mode: e.mode, stage: e.stage, look: DOHYO[e.look] ? e.look : null, venue: e.venue, drive: e.drive, replay: true, homeLabel: T.toChomen,
      reportId: e.sid && state.online ? e.sid : null,   // オンラインの取組は帳面からも通報できる（#34）
      a: { name: a.name, sub: a.sub, rank: a.rank }, b: { name: b.name, sub: b.sub, rank: b.rank },
      papers: e.pa.map((id) => (PAPERS[id] ? id : PAPER_DEFAULT)), auras: e.au.map((id) => (AURAS[id] ? id : AURA_DEFAULT)), cheer: { upset: e.up, test: false },
      onResult: () => ({ text: T.replayLine(T.logWhen(e.t)) }),
      onHome() { show('s-chomen'); },
    });
  }
  // 道具の「巡業の土俵」（試しだけ・11/29）：いまの力士と CPU 1体を、その土俵で（記録・小判・番付にはさわらない）
  // id：巡業の土俵／'kaijo'＝本場所の会場を見る（道具の「会場」の番付・番付どおりのときは横綱・決着の演出も）
  function demoBout(id) {
    const me = activeSlot(), foe = CPU_SHAPES[Math.floor(Math.random() * CPU_SHAPES.length)];
    const kaijo = id === 'kaijo', st = kaijo ? 'hyojun' : id;
    Promise.all([loadLibs(), loadDohyoTextures([STAGES[st].look]), kaijo ? loadVenueArt() : null]).then(() => {
      show('s-bout');
      bout.start(me ? me.shape : CPU_SHAPES[0].pts, foe, (Math.random() * 1e9) >>> 0, {
        mode: 'jungyo', stage: st, replay: true, a: me ? who(me) : { name: T.you }, b: { name: foe.name },
        venue: kaijo ? (state.venueView != null ? state.venueView : BANZUKE.length - 1) : -1, cheer: { test: kaijo },
        papers: me ? [me.paper] : [], auras: me ? [me.aura] : [], onResult: () => ({ text: T.demoLine }), onHome() { home(); },
      });
    }, () => {});
  }
  onShow['s-chomen'] = () => chomen.show();

  // 設定（11/28・issue #27）：音の大きさ・演出を短く・権利表記・データを消す
  const settei = initSettei({
    state, save,
    // データを消す：保存（と道具で取っておいた保存）を消して、まっさらな状態でタイトルから（はじめての流れ）
    // サーバーの部屋も消す（#34）。つながらないときは知らせて、もう一度消すと端末の分だけ消す
    async onWipe() {
      if (state.online && !wipeLocalOnly) {
        try { await deleteRoom(state); }
        catch (e) { wipeLocalOnly = true; throw new Error(T.net.wipeFail); }
      }
      wipeLocalOnly = false;
      const { seed, lang } = state;   // 言語はのこす（えらんでいれば、それだけ保存しなおす＝次に開いたときも同じ言語）
      wipeSave(lang);
      for (const k of Object.keys(state)) delete state[k];
      Object.assign(state, loadState(), { seed, lang });
      tools.reset();
      settei.close();
      nav.length = 0;
      show('s-title');
    },
    // 引き継ぎ（#34）：コードを出す（先にいまの保存を預ける）／コードで引き継ぐ → 預けた保存を入れて、はじめから読みなおす
    issueCode: () => issueCode(state, save, saveData(state)),
    async transfer(code) {
      const t = await transfer(code);
      const d = t.data && typeof t.data === 'object' ? t.data : saveData(state);
      Object.assign(d, { online: t.online, rate: t.room.rate, hon: { w: t.room.hon.w, l: t.room.hon.l, d: 0 }, jun: { w: t.room.jun.w, l: t.room.jun.l, d: 0 }, agree: state.agree || null, lang: state.lang });
      try { localStorage.setItem('sumo-proto-v1', JSON.stringify(d)); } catch (e) { /* */ }
      setTimeout(() => location.reload(), 700);
    },
  });
  let wipeLocalOnly = false;
  onShow['s-settei'] = () => settei.show();
  onShow['s-home'] = () => { heya.home(state); mizu.paint(); };

  // 福箱（11/26）：小判で開ける。中身は見た目だけ
  const fuku = initFuku({ getState: () => state, onSave: save, getShort: () => state.short });
  onShow['s-fuku'] = () => fuku.show();

  // はじめての流れ（11/25 しょーくん「BからのA」）：空の相撲部屋 →「力士をつくる」→ お手本つきで切る
  //   → 初土俵（CPU の釣鐘と1番・戦績には数えない）→ 四股名をさずかる → 相撲部屋
  function startIntro() {
    const i = Math.max(0, state.slots.findIndex((s) => !s));
    cutFor(i, () => shodohyo(i), { demo: true });
  }
  function shodohyo(i) {
    const me = state.slots[i];
    const foe = CPU_SHAPES[0];
    meimeiSlot = i;
    show('s-bout');
    bout.start(me.shape, foe, state.seed++, { mode: 'shodohyo', a: { name: T.you, sub: T.shodohyo }, b: { name: foe.name }, nextLabel: T.toMeimei, papers: [me.paper] });
  }
  let meimeiSlot = 0;
  onShow['s-meimei'] = () => {
    const s = state.slots[meimeiSlot];
    const mm = document.getElementById('mm-name'), nm = nameParts(shikonaText(s.shikona));
    document.getElementById('mm-title').textContent = titleText(s.title);
    fitText(mm, nm.big);
    addSub(mm, nm.sub);
    drawShapeThumb(document.getElementById('mm-cv'), s.shape, false, s.paper);
    setTimeout(() => playSfx('sumi', { vol: 0.45 }), 380);
    setTimeout(() => playSfx('ton', { vol: 0.75 }), 1150);
  };
  document.getElementById('mm-again').addEventListener('click', () => {
    state.slots[meimeiSlot].shikona = randomShikona(Math.random, ownedWords(state.words));
    save();
    show('s-meimei');
  });
  document.getElementById('mm-ok').addEventListener('click', home);
  // 決定のボタンも和太鼓のドン（11/26 しょーくん）。取組・福箱を開ける・切る・名前の引き直しは、それぞれの音があるので入れない
  for (const id of ['b-start', 'ed-recut', 'ed-done', 'jg-go', 'bz-go', 'mm-ok', 'fk-odds']) document.getElementById(id).addEventListener('click', () => playSfx('don', { vol: DON_VOL }));
  onShow['s-mode'] = () => {
    heya.mode(state);
    // 巡業のいま開催中の土俵の絵を先に読んでおく（タイトルでは読まない・11/28 夜 #19）
    loadDohyoTextures(stagesOf(slotIndex(Date.now())).map((id) => STAGES[id].look));
  };

  // 部屋の力士（3枠）と編集
  onShow['s-roster'] = () => renderSlots(document.getElementById('roster-slots'), state.slots, {
    emptyOk: true,
    onPick(i, btn) {
      choose(btn, () => {
        if (state.slots[i]) { editSlot = i; go('s-edit'); return; }
        cutFor(i, () => { editSlot = i; show('s-edit'); });   // 新しい力士：切ったら名前を見せる（もどると部屋の力士へ）
      }, state.short);
    },
  });
  const titleList = initTitleList({ getOwned: () => shownItems(state) });
  document.getElementById('ed-titles').addEventListener('click', () => titleList.open());
  const edit = initEdit({
    getSlot: (i) => state.slots[i],
    getOwned: () => shownItems(state),
    getMise: () => ({ papers: ownedPapers(state, shownItems(state)), auras: ownedAuras(state, shownItems(state)) }),
    onChange() { save(); },
    onRecut(i) { cutFor(i, () => back()); },
    onRetire(i) {
      state.slots[i] = null;
      if (state.active === i) state.active = Math.max(0, state.slots.findIndex(Boolean));
      save();
      back();
    },
    onDone: back,
  });
  onShow['s-edit'] = () => edit.show(editSlot);

  // 土俵巡業・番付
  const jungyo = initJungyo();
  onShow['s-jungyo'] = () => jungyo.show();
  document.getElementById('jg-go').addEventListener('click', () => {
    if (!hasRikishi()) { go('s-roster'); return; }
    openSelect('jungyo', true);
  });
  const banzuke = initBanzuke();
  // 本場所の土俵（福箱の土俵スキン）：押すと土俵えらびの画面（挿し絵つき）へ。1つだけなら出さない
  const bzDohyo = document.getElementById('bz-dohyo');
  const paintDohyo = () => {
    const own = ownedDohyo(state, shownItems(state));
    if (!own.includes(state.dohyo)) state.dohyo = 'kami';
    bzDohyo.hidden = own.length < 2;
    bzDohyo.textContent = T.dohyoPick(state.dohyo === DOHYO_DEFAULT ? DOHYO[state.dohyo].name : dohyoShort(state.dohyo));
  };
  bzDohyo.addEventListener('click', () => go('s-dohyo'));
  const dohyoPick = initDohyoPick();
  onShow['s-dohyo'] = () => dohyoPick.show({
    own: ownedDohyo(state, shownItems(state)), cur: state.dohyo,
    // えらんだ列に朱の帯をベタッと＋ドドン → 番付へもどる（いまの土俵をもう一度えらんだら、そのままもどる）
    onPick(key, btn) {
      if (key === state.dohyo) { back(); return; }
      for (const b of btn.parentElement.children) b.classList.remove('on');
      state.dohyo = key;
      save();
      choose(btn, back, state.short);
    },
  });
  // 本場所の会場の絵（Codex・紙吹雪も）は、番付表を開いたときに読む（本場所に行かない人は読まない・11/27 の軽量化）
  // 会場も先に作って GPU へ送っておく（その番付の会場・はじめの本場所の一番がカクッとしない）
  onShow['s-banzuke'] = () => { banzuke.show(state, bzTitle); paintDohyo(); Promise.all([loadVenueArt(), loadLibs()]).then(() => bout.warm(venueLv()), () => {}); };
  document.getElementById('bz-go').addEventListener('click', () => {
    if (!hasRikishi()) { go('s-roster'); return; }
    openSelect('honbasho', true);
  });

  for (const b of document.querySelectorAll('.back')) b.addEventListener('click', back);
  // 連打の守り（11/30）：画面・シート・取組の結果・福箱の中身が出た／消えた瞬間は、しばらくタップを受けない（ui/tapguard.js）
  initTapGuard([...document.querySelectorAll('.screen, .sheet'), document.getElementById('result'), document.getElementById('fk-reveal')]);

  // 音は最初のタップのあとでないと鳴らせない
  document.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
  initFit();   // 日本語のほかの言語だけ：入れ物に入らない字を小さく（ui/fit.js）
  show('s-title');
  // 物理と3Dを読んだら、少し待ってから3Dを先に用意する（はじめての取組がカクッとしない・11/27）
  loadLibs().then(() => setTimeout(() => bout.warm(), 300), () => {});
  // App Store のスクショの場面（自動のためしのときだけ・#shot=<名前>・11/30 #64）
  initShots({ state, show, cut, bout, loadLibs, loadDohyoTextures, loadVenueArt });
}

boot();
