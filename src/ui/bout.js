// 取組の画面（2.5D）。物理は記録してから再生するだけ＝演出（旋回・スロー・ヒットストップ・墨）は勝敗にさわらない。
// 流れ：墨が横切る → 土俵を1周 → 少し上からの真横で止まる → 静寂 → 拍子木と「勝負」→ そのまま取組 → 決まり手
import { T } from '../data/text.js';
import { LOOK } from '../data/look.js';
import { STAGES } from '../data/stages.js';
import { artImage } from './art.js';
import { createBout, toLocal } from '../sim/battle.js';
import { decideKimarite } from '../data/kimarite.js';
import { createStage } from './stage3d.js';
import { createFx } from './fx.js';
import { playSfx, loopSfx } from './sound.js';
import { play as bgmPlay, duck as bgmDuck, fadeOut as bgmFade, prefetch as bgmPrefetch } from './bgm.js';
import { BGM_BOUT } from '../data/bgm.js';
import { VENUE, VL } from '../data/venue.js';
import { PHYS } from '../data/config.js';
import { DOHYO } from '../data/dohyo.js';
import { texImage, loadDohyoTextures } from './papertex.js';
import { makeFoe } from '../game/foe.js';
import { createAura } from './aura.js';
import { drawShapeThumb } from './pick.js';
import { t, tj } from '../i18n/index.js';
import { TL, addSub, subOf, nameParts, pairOf, putPairs, textLen } from './sub.js';
import { stackTate } from './tate.js';

const TAU = Math.PI * 2;
// 一定の速さでまわり、最後だけゆっくり止まる（0〜1 → 0〜1）
// 止まるときの速さは smoothstep で 1→0（減りはじめと止まる瞬間にカクッとしない）。∫(1−s) = x − x³ + x⁴/2
function orbitEase(u) {
  const a = LOOK.orbitSlowFrom, norm = a + (1 - a) / 2;
  if (u <= a) return u / norm;
  const x = (u - a) / (1 - a), x3 = x * x * x;
  return (a + (1 - a) * (x - x3 + (x3 * x) / 2)) / norm;
}
// はじめと終わりがとくにゆるやか（降りてくるカメラ用）
const smoother = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * t * (t * (6 * t - 15) + 10); };
const mix = (a, b, t) => a + (b - a) * t;

export function initBout({ getDrive, getShort, onFoe, onRecut, onNext, onHome, onReport }) {
  const gl = document.getElementById('bout-gl');
  const cv = document.getElementById('bout-cv');
  const names = document.getElementById('names');
  const cutin = document.getElementById('cutin');
  const cutWord = cutin.querySelector('.word');
  if (TL) { const sm = cutWord.querySelector('small'); sm.className = 'tr'; sm.textContent = t('html.shobu'); }   // 掛け声は日本語のまま・下の小さい字だけ訳
  const cutGo = cutWord.innerHTML;   // 「勝負」（取り直しのときだけ字をかえる）
  const sname = document.getElementById('stagename');
  const resEl = document.getElementById('result');
  const stamp = document.getElementById('r-big');
  const kimaEl = document.getElementById('r-kima');
  const kindEl = document.getElementById('r-kind');
  const gainEl = document.getElementById('r-gain');
  const ttlEl = document.getElementById('r-title');
  const vsEl = document.getElementById('vs');
  // 本場所のカットイン：板の中を流れる線（はじめに1回だけ作る・左右で同じ形をくり返してつなぐ）
  for (const el of vsEl.querySelectorAll('.vs-lines')) {
    let lines = '';
    for (let i = 0; i < 30; i++) {
      const y = (Math.random() * 100).toFixed(1), x = Math.random() * 100, len = 12 + Math.random() * 46;
      const w = (0.6 + Math.random() * 1.6).toFixed(1), o = (0.05 + Math.random() * 0.16).toFixed(2);
      for (const dx of [0, 100]) lines += `<line x1="${(x + dx).toFixed(1)}" y1="${y}" x2="${(x + dx + len).toFixed(1)}" y2="${y}" stroke-width="${w}" opacity="${o}"/>`;
    }
    el.innerHTML = `<svg viewBox="0 0 200 100" preserveAspectRatio="none">${lines}</svg>`;
  }
  // Codex の筆のスピード線（fx-speed・横にくり返してつながる白の帯・11/28）があれば、和紙の色をつけて SVG の線とかえる。
  // カットインを出すときに読む（はじめに読むと、絵がまだページにないことがある）
  let speedArt = false;
  const loadSpeedArt = () => { if (speedArt) return; speedArt = true; artImage('fx-speed').then((im) => {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = im.width; c.height = im.height;
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--washi').trim() || '#EEE9DE';
    g.fillRect(0, 0, c.width, c.height);
    c.toBlob((b) => {
      if (!b) return;
      const url = URL.createObjectURL(b);
      for (const el of vsEl.querySelectorAll('.vs-lines')) { el.innerHTML = ''; el.style.backgroundImage = `url(${url})`; el.classList.add('art'); }
    });
  }).catch(() => { speedArt = false; }); };
  if (document.readyState === 'complete') setTimeout(loadSpeedArt, 0);   // ページを読み終わってから先に用意（はじめてのカットインに間に合うように）
  else window.addEventListener('load', () => setTimeout(loadSpeedArt, 0), { once: true });
  const fx = createFx(cv);
  let stage = null, st = null, raf = 0, curLook = null;
  const btn = (id) => document.getElementById(id);
  // 名前：小さい称号の下に四股名
  // ほかの言語では、称号は「日本語 訳」・四股名の下に小さいローマ字の読み（ui/sub.js）
  function setName(el, who) {
    const nm = nameParts(who.name);
    el.textContent = '';
    if (who.sub) { const sm = document.createElement('small'); putPairs(sm, [['title.', who.sub]]); el.appendChild(sm); }
    el.appendChild(document.createTextNode(nm.big));
    addSub(el, nm.sub, 'in');
  }

  function stop() {
    cancelAnimationFrame(raf);
    if (st && st.zawa) st.zawa.stop(0.4);   // 会場のざわめき
    if (st && st.bout) st.bout.free();
    st = null;
    cutin.classList.remove('go', 'retake');
    cutWord.innerHTML = cutGo;
    names.classList.remove('in');
    vsEl.classList.remove('in', 'out', 'short');
    ttlEl.classList.remove('in');
    sname.classList.remove('in', 'out');
    fx.clear();
  }

  function layout() {
    if (stage) stage.resize();
    fx.resize();
    if (st && st.shown) { placeKind(); evenBands(); }
  }

  // 決着の説明は、紙の箱の横の面（手前）のまん中に墨で書く
  function placeKind() {
    const P = st.phys, h = P.ringHalf;
    const c = stage.project(0, -P.ringDepth / 2, h), l = stage.project(-h, 0, h), r = stage.project(h, 0, h);
    kindEl.style.left = c[0] + 'px';
    kindEl.style.top = c[1] + 'px';
    const maxW = Math.max(120, (r[0] - l[0]) * 0.86);
    kindEl.style.maxWidth = maxW + 'px';
    const look = stage.look(), onImg = !!look.side.img;   // 絵の横の面（スキン・特殊土俵）は、字のうしろに和紙の帯（11/28 しょーくん「氷の土俵とか特殊土俵の場合、リザルトの文字が見ずらい」）
    kindEl.classList.toggle('band', onImg); gainEl.classList.toggle('band', onImg);
    kindEl.style.color = onImg ? '' : look.side.text || '';
    fitKind(maxW);
    // 番付・戦績のひとことは、決まりの文のすぐ下に（同じ土俵の横の面・同じ色。11/26 しょーくん「土俵の線とかぶって見づらい」）
    gainEl.style.left = c[0] + 'px';
    gainEl.style.top = c[1] + 'px';
    gainEl.style.color = kindEl.style.color;
  }
  // 決まりの文は1行に（11/30 しょーくん「変な改行」＝「…についい／た」の2行で上の行が横の面からはみ出た）。
  // 横の面の幅に入らないときは字を小さく（LOOK.kindMinPx まで）。それでも入らないときだけ2行（行の長さをそろえる）。
  // 字の幅は結果が出たときに1回だけはかり（measureKind）、カメラが動くあいだは計算だけ（毎こまのはかり直しはしない）
  function measureKind(s) {
    kindEl.style.fontSize = ''; kindEl.style.maxWidth = 'none'; kindEl.style.minWidth = '';
    kindEl.classList.remove('wrap', 'band');
    const px = parseFloat(getComputedStyle(kindEl).fontSize), w = kindEl.offsetWidth;
    kindEl.classList.add('band');
    s.kindFit = { px, w, pad: kindEl.offsetWidth - w, size: px };
  }
  function fitKind(maxW) {
    const k = st && st.kindFit;
    if (!k || !k.w) return;
    const room = maxW - (kindEl.classList.contains('band') ? k.pad : 0);
    const want = Math.min(k.px, Math.floor(k.px * room / k.w * 10) / 10), size = Math.max(LOOK.kindMinPx, want);
    if (size !== k.size) { kindEl.style.fontSize = size < k.px ? size + 'px' : ''; k.size = size; }
    kindEl.classList.toggle('wrap', want < LOOK.kindMinPx);
  }
  // 和紙の帯が2本（決まりの文とひとこと）のときは、帯の幅をそろえる（11/30 ダブルチェック「巡業の結果の帯の幅がちがう」）
  function evenBands() {
    kindEl.style.minWidth = gainEl.style.minWidth = '';
    if (!kindEl.classList.contains('band') || gainEl.hidden || !gainEl.textContent) return;
    const w = Math.max(kindEl.offsetWidth, gainEl.offsetWidth);
    kindEl.style.minWidth = gainEl.style.minWidth = w + 'px';
  }

  // opt：{ mode（keiko・jungyo・honbasho）, stage（data/stages.js の id）, a・b（{ name, sub, rank }）,
  //        onResult(結果, 決まり手)→ひとこと か { text, titles（新しく手に入れた称号の字） },
  //        look（土俵スキン・本場所）, papers・auras（[a, b] の紙質と気・見た目だけ）,
  //        venue（本場所の会場の飾り＝番付の順 0〜9・なしは -1） }
  // 作ってある土俵の箱の印：見た目の id と大きさ（物理の数）
  const lookKey = (look, P) => `${look}:${P.ringHalf}:${P.ringDepth}:${P.tawara}:${DOHYO[look] && texImage(DOHYO[look].top.img) ? 1 : 0}`;   // 絵が届いたら作りなおす

  function start(me, foe, seed, opt = {}) {
    stop();
    resEl.hidden = true;
    gainEl.hidden = true;
    const S = STAGES[opt.stage] || STAGES.hyojun;
    const drive = opt.drive || getDrive();   // リプレイ（帳面）は保存した動かし方で
    const bout = createBout({ a: me, b: foe.pts, seed, phys: Object.assign({ drive }, S.phys), record: true });
    if (!stage) { stage = createStage(gl, bout.phys); curLook = null; }
    if (!stage) {
      bout.free();
      const el = document.getElementById('err');
      el.textContent = T.noGL;
      el.hidden = false;
      return;
    }
    const look = opt.look || S.look;   // 本場所は、えらんだ土俵スキン（見た目だけ・物理は S.phys のまま）
    const key = lookKey(look, bout.phys);   // 土俵の大きさ（狭小土俵）が変わったときも作りなおす
    if (curLook !== key) { stage.setDohyo(look, bout.phys); curLook = key; }
    if (!key.endsWith(':1') && DOHYO[look] && DOHYO[look].top.img) {   // 巡業の土俵の絵がまだ届いていない（すぐ取組に来たとき）：届いたら箱だけ貼りかえる
      loadDohyoTextures([look]).then(() => {
        const k2 = lookKey(look, bout.phys);
        if (st && st.bout === bout && curLook !== k2) { stage.setDohyo(look, bout.phys); curLook = k2; }
      });
    }
    stage.setVenue(typeof opt.venue === 'number' ? opt.venue : -1);   // 本場所の会場の飾り（番付で増える・見た目だけ）
    const a = opt.a || { name: T.you }, b = opt.b || { name: foe.name };
    setName(document.getElementById('n-a'), a);
    setName(document.getElementById('n-b'), b);
    // 上の名前は、左右で同じ大きさ（長いほうに合わせて、半分の幅に収める・11/26 しょーくん「見切れる」「統一感」）
    const nLen = (w) => textLen(nameParts(w.name || '').big);
    names.style.setProperty('--n', String(Math.max(4, nLen(a), nLen(b))));
    // 本場所の吊り屋根があるときは、まん中の紋にかからないよう少し内がわまで（11/29 夜のデバッグ・長い四股名がスマホで紋にかかっていた）
    names.classList.toggle('mon', typeof opt.venue === 'number' && opt.venue >= 0 && VENUE[Math.min(VENUE.length - 1, opt.venue)].roof > 0);
    // 結果のボタン：稽古＝もう一番・相手をかえる・切り直す／巡業・本場所＝次の取組／初土俵＝四股名をさずかる だけ
    // リプレイ（帳面の取組記録から・#28）＝「帳面へ」だけ（小判・レート・戦績・実績は動かさない＝onResult は記録にさわらない）
    const replay = !!opt.replay;
    const keiko = !replay && (!opt.mode || opt.mode === 'keiko');
    // オンラインの取組（相手が人か CPU・#34）：「通報」は左上の自分の名前の下（11/29 しょーくん）。帳面のリプレイからも
    const rep = opt.reportId != null && !!onReport;
    btn('b-again').hidden = !keiko; btn('r-sub').hidden = !keiko;
    btn('b-foe').hidden = !keiko; btn('b-recut').hidden = !keiko; btn('b-report').hidden = !rep;
    btn('b-next').hidden = keiko || replay;
    btn('b-home').textContent = opt.homeLabel || homeLabel;
    btn('b-home').classList.toggle('sub', !replay);
    btn('b-next').textContent = opt.nextLabel || T.nextBout;
    btn('b-home').style.visibility = opt.mode === 'shodohyo' ? 'hidden' : '';   // 初土俵は部屋へを出さないが、場所は空けておく（主のボタンが動かない）
    const la = toLocal(me, 1, bout.phys), lb = toLocal(foe.pts, -1, bout.phys);
    stage.setFighters(la, lb, opt.papers || []);
    // 気（オーラ・見た目だけ）：力士の中の座標での、まん中と高さ
    const boxOf = (ol) => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of ol.outline) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, h: y1 - y0 };
    };
    const auras = (opt.auras || []).map((id) => createAura(id, { bout: true }));
    const short = !!getShort();
    stage.dfx.reset();   // 氷・激震の土俵の演出（霜・ひびを消して、はじめから）
    const orbitStart = LOOK.inkSec + LOOK.orbitDelay;
    const orbitEnd = orbitStart + (short ? 0 : LOOK.orbitSec + LOOK.descendSec);
    // 本場所：はじめに対戦のカットイン（11/26 しょーくん「格闘ゲームみたいなスピード感」）。旋回のはじめにかぶせる。
    // 演出を短くでは旋回がないので、カットインのぶんだけ「勝負」をおくらせる
    const vs = opt.mode === 'honbasho';
    const vsAt = orbitStart + 0.05, vsLen = short ? LOOK.vsShortSec : LOOK.vsSec;
    const goAt = vs && short ? vsAt + vsLen + 0.1 : orbitEnd + (short ? 0.1 : LOOK.hush);
    if (vs) setVs(me, foe.pts, a, b, opt.papers || [], short);
    // 巡業：旋回のあいだに、どの土俵かを右に縦書きで（11/26 しょーくん）。演出を短くでは、立ち合いのあと少しだけ
    const sn = opt.mode === 'jungyo';
    if (sn) {
      document.getElementById('sn-mode').textContent = T.mode.jungyo;
      const snName = document.getElementById('sn-name'), snKey = `stage.${STAGES[opt.stage] ? opt.stage : 'hyojun'}.name`;
      snName.textContent = tj(snKey);
      addSub(snName, subOf(snKey));
      document.getElementById('sn-note').textContent = S.note;
    }
    st = {
      vs, vsAt, vsOutAt: vsAt + vsLen - (short ? 0.14 : 0.22), vsEnd: vsAt + vsLen, vsIn: false, vsOut: false, vsGone: false,
      sn, snAt: orbitStart + (short ? 0 : LOOK.snDelay), snOutAt: short ? goAt + LOOK.goLead + 1.2 : orbitEnd - 0.45, snIn: false, snOut: false,
      me, foe, seed, drive, opt, a, b, bout, phys: bout.phys, rec: bout.rec, la, lb, short,
      auras: auras.some(Boolean) ? auras : null, boxes: [boxOf(la), boxOf(lb)], outlines: [la.outline, lb.outline], idle3d: false,
      orbitStart, orbitEnd, goAt, playAt: goAt + LOOK.goLead,
      // 本場所の会場（11/27 空気感）：ざわめき・沸く・紙吹雪と座布団。V＝番付の会場の行・cheer＝{ upset（相手の番付が上の差）, test（道具のためし） }
      V: typeof opt.venue === 'number' && opt.venue >= 0 ? VENUE[Math.min(VENUE.length - 1, opt.venue)] : null, cheer: opt.cheer || {},
      zawa: null, hushed: false, vtt: -1, vBusy: false,
      t: 0, last: performance.now(), play: false, idx: 0, hold: 0, endHold: 0,
      firstHit: true, prevTouch: 0, prevTon: 0, ended: false, shown: false, went: false, kima: null,
    };
    layout();
    stage.setFrame(st.rec.f, 0);
    document.getElementById('s-bout').classList.toggle('kaijo', !!st.V);   // 本場所の会場：にぎやかな絵の上の字に墨のにじみ（11/30 ダブルチェック）
    bgmDuck(BGM_BOUT.introDuck, BGM_BOUT.introSec);   // 旋回と名乗りのあいだは、前の曲をおさえる（11/30 BGM）
    bgmPrefetch('tori');
    raf = requestAnimationFrame(frame);
  }

  // 旋回中にタップしたら飛ばす
  function skip() {
    if (!st) return;
    if (st.vs && st.vsIn && !st.vsOut) { vsLeave(); if (st.short) st.t = Math.max(st.t, st.vsEnd - 0.1); }
    if (st.play || st.t >= st.orbitEnd) return;
    st.t = st.orbitEnd;
  }

  // 本場所のカットイン：名前・番付・称号を入れておく（絵は出す瞬間に描く＝見えないと大きさがはかれない）
  function setVs(me, foePts, a, b, papers, short) {
    // 東西の名前は同じ大きさ（長いほうに合わせる）
    const an = nameParts(a.name), bn = nameParts(b.name);
    const n = String(Math.max(4, textLen(an.big), textLen(bn.big)));
    const fill = (side, who, nm) => {
      const el = vsEl.querySelector('.vs-' + side);
      putPairs(el.querySelector('small'), [['rank.', who.rank], ['title.', who.sub]]);
      const nb = el.querySelector('b');
      nb.textContent = nm.big;
      addSub(nb, nm.sub);
      nb.style.setProperty('--n', n);
    };
    fill('a', a, an);
    fill('b', b, bn);
    vsEl.classList.toggle('short', short);
    vsEl._draw = () => {
      const cvs = vsEl.querySelectorAll('canvas');
      drawShapeThumb(cvs[0], me, false, papers[0]);
      drawShapeThumb(cvs[1], foePts, true, papers[1]);   // 相手は左向き
    };
  }
  function vsShow() {
    const s = st;
    s.vsIn = true;
    vsEl.classList.remove('out');
    // 絵は動きを止めた形の大きさで描く（傾けたまま測ると、まわりの四角が大きくなって絵がのびる）→ 動きをはじめる
    loadSpeedArt();
    vsEl.classList.add('in', 'measure');
    if (vsEl._draw) vsEl._draw();
    vsFit();
    void vsEl.offsetWidth;
    vsEl.classList.remove('measure');
    // 東がシュッ → 西がシュッ → 太刀筋と「対」でガキーン（11/26 しょーくん「剣同士がぶつかり合う、ガキーン」→ 聞きくらべで E＝金床を打つ音・シュッは2回・拍子木とドンはなし）
    const k = s.short ? 0.6 : 1;
    playSfx('shu', { vol: 0.5, rate: 1.1 });
    setTimeout(() => { if (st === s) playSfx('shu', { vol: 0.55, rate: 1.25 }); }, 100 * k);
    setTimeout(() => { if (st === s && !s.vsOut) playSfx('kin', { vol: 0.95 }); }, 300 * k);
  }
  // 東西の名前が斜めの切れ目にかからないように、実際の字の高さをはかって小さくする（11/26 しょーくん「上の名前の下が切れる」）。
  // 切れ目は左ほど低いので、東（上）は名前の左のはしで、西（下）は名前の右のはしでくらべる。東西は同じ大きさのまま
  function vsFit() {
    const box = vsEl.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const cut = (x) => box.top + box.height * (0.58 - 0.16 * (x - box.left) / box.width);   // 斜めの切れ目（CSS の clip-path と同じ 58%→42%）
    const na = vsEl.querySelector('.vs-a b'), nb = vsEl.querySelector('.vs-b b');
    na.style.fontSize = nb.style.fontSize = '';
    const ra = na.getBoundingClientRect(), rb = nb.getBoundingClientRect();
    const gap = 14;
    const sa = ra.height > 0 ? Math.min(1, (cut(ra.left) - gap - ra.top) / ra.height) : 1;
    const sb = rb.height > 0 ? Math.min(1, (rb.bottom - (cut(rb.right) + gap)) / rb.height) : 1;
    const s = Math.max(0.3, Math.min(sa, sb));
    if (s < 1) {
      const px = parseFloat(getComputedStyle(na).fontSize) * s;
      na.style.fontSize = nb.style.fontSize = px.toFixed(1) + 'px';
    }
  }
  function vsLeave() {
    st.vsOut = true;
    vsEl.classList.add('out');
    playSfx('kami', { vol: 0.45, rate: 1.8 });
  }

  function camera(s) {
    if (s.t < s.orbitEnd) {
      // 1周まわって止まる → そのあとも少しかけて、戦うときの高さへ降りてくる
      const tt = Math.max(0, s.t - s.orbitStart);
      const u = Math.min(1, tt / LOOK.orbitSec);
      const d = smoother(LOOK.orbitSec * LOOK.descendFrom, LOOK.orbitSec + LOOK.descendSec, tt);
      stage.view(-TAU * (1 - orbitEase(u)), mix(LOOK.orbitElev, LOOK.elev, d), mix(LOOK.orbitFar, 1, d));
      stage.venueTime(tt);   // 本場所の会場：懸賞旗が回る → 観客が湧く・屋根が降りる・明かりがパッ
      if (s.V) { for (const c of stage.venueCues()) if (s.vtt < c.at && tt >= c.at) playSfx(c.name, c); s.vtt = tt; }   // 幕がストン・明かりがパッの音
    } else {
      // 結果が出たら、少し上げて引く（土俵と力士が下へ・決まり手にかからない・11/29 夜 #48）
      const k = s.shown ? smoother(0, LOOK.resultSec, s.t - s.shownAt) : 0;
      stage.view(0, LOOK.elev, mix(1, s.resFar || 1, k), (s.resLift || 0) * k);
      stage.venueTime(99);   // 真横で止まったあと（旋回を飛ばしたとき・演出を短くも）は、会場ができあがった姿
    }
  }

  function frame(now) {
    if (!st) return;
    const s = st, P = s.phys;
    const fdt = Math.min(0.05, (now - s.last) / 1000);
    s.last = now;
    s.t += fdt;
    // 物理を先に進めておく。旋回中は 1こま 3ms まで（カメラがカクつかないように）、そのあとは 7ms まで。
    // 2歩ずつ時間を見る（20歩まとめると、スマホで1こまが長くなって旋回がとぶ）
    const t0 = performance.now();
    const budget = s.t < s.orbitEnd ? 3 : 7;
    const ahead = Math.max(s.idx, s.bout.settleSteps) + 240;
    while (!s.bout.result.kind && s.bout.step < ahead && performance.now() - t0 < budget) {
      s.bout.stepOnce();
      if (!s.bout.result.kind) s.bout.stepOnce();
    }
    const done = !!s.bout.result.kind;
    const lastIdx = s.rec.n - 1;
    // 立ち合いまで
    if (!s.went && s.t >= (s.vs ? s.vsEnd : s.orbitStart)) names.classList.add('in');
    if (s.vs) {
      if (!s.vsIn && s.t >= s.vsAt) { if (s.t < s.vsOutAt) vsShow(); else { s.vsIn = s.vsOut = true; } }
      if (s.vsIn && !s.vsOut && s.t >= s.vsOutAt) vsLeave();
      if (!s.vsGone && s.t >= s.vsEnd + 0.1) { s.vsGone = true; vsEl.classList.remove('in', 'out'); }
    }
    if (s.sn && !s.snIn && s.t >= s.snAt) {
      s.snIn = true;
      if (s.t < s.snOutAt) {   // タップで旋回を飛ばしたあとなら出さない
        sname.classList.add('in');
        playSfx('taiko', { vol: 0.5, rate: 0.8 });
        playSfx('fude', { vol: 0.35, rate: 1.0 });
      } else s.snOut = true;
    }
    if (s.sn && !s.snOut && s.t >= s.snOutAt) { s.snOut = true; sname.classList.add('out'); }
    if (!s.went && s.t >= s.goAt) {
      s.went = true;
      cutin.classList.add('go');
      playSfx('hyoshigi', { vol: 0.8 });
      bgmPlay('tori', BGM_BOUT.goIn);   // 「勝負」で取組の曲（11/30 BGM）
    }
    if (s.went && s.t > s.goAt + 1.0 && !(s.cutUntil > s.t)) cutin.classList.remove('go', 'retake');
    if (!s.play) {
      if (s.t >= s.playAt && lastIdx > s.bout.settleSteps) { s.play = true; s.idx = s.bout.settleSteps; }
    } else if (s.hold > 0) {
      s.hold -= fdt;
    } else if (s.rtJump) {
      retakeGo(s);
    } else {
      let rate = 1;
      if (done && s.idx > lastIdx - LOOK.slowFrom / P.dt) rate = LOOK.slowRate;
      let to = Math.min(lastIdx, s.idx + (fdt / P.dt) * rate);
      // 同体：そのこまで止めて「取り直し」→ もどして落ち着いた所から、もう一度「勝負」（11/29）
      const rt = s.bout.result.retakes[s.rtDone || 0];
      if (rt !== undefined && to >= rt - 1) { to = rt - 1; retakeShow(s, rt); }
      s.idx = to;
      if (done && s.idx >= lastIdx) {
        if (!s.ended) ending();
        s.endHold += fdt;
        if (s.endHold > (s.short ? LOOK.shortEndHold : LOOK.endHold) && !s.shown) showResult();
      }
    }
    const f = s.rec.f, o = Math.floor(s.idx) * 8;
    stage.setFrame(f, o);
    const ry = f[o + 6];
    // ぶつかった瞬間：墨のしぶき・集中線・太鼓・ヒットストップ（最初の1回だけ強く）
    const touch = f[o + 7];
    if (touch && !s.prevTouch && s.play) {
      const mx = (f[o] + f[o + 3]) / 2, my = (f[o + 1] + f[o + 4]) / 2 - ry + 0.45;
      fx.splash(mx, my, s.firstHit ? 1 : 0.3);
      if (s.firstHit) {
        fx.burst(mx, my, 1); s.hold = LOOK.hitStop; playSfx('taiko', { vol: 0.5 });   // 11/30 しょーくん「大きくてびっくり」→ 0.85 から下げた
        if (s.V) {   // 会場がどよめいて、観客がはねる
          stage.venueCheer('clash');
          playSfx('doyo', { vol: Math.min(0.72, 0.3 + s.V.zawa * 1.5) });   // 上の番付でも大きくなりすぎない（11/29 夜・横綱で 0.81 → 0.72）
          if (s.zawa) s.zawa.vol(s.V.zawa * 1.15, 0.35);
        }
      }
      s.firstHit = false;
    }
    s.prevTouch = touch;
    // トン：土俵が上がりはじめたら小さく鳴らす
    const ton = Math.min(1, ry / (P.tapAmp * 0.6));
    if (s.play && !s.ended && ton > 0.3 && s.prevTon <= 0.3) playSfx('ton', { vol: 0.22 });
    s.prevTon = ton;
    camera(s);
    if (s.sn && s.snIn && !s.snOut && s.t >= s.snAt + LOOK.snMin && snHit(s)) { s.snOut = true; sname.classList.add('out'); }   // 名乗りに力士がかかりはじめたら早めに引く（11/30 ダブルチェック）
    if (s.shown && s.t - s.shownAt < LOOK.resultSec + 0.05) placeKind();   // カメラが動くあいだ、決まりの文も横の面についていく
    if (s.V) venueMood(s, fdt);
    stage.dfx.tick(fdt, s);   // 氷・激震の土俵：記録のトン・ぶつかり・すべりを読んで、霜・冷気・砂ぼこり・ひび（見た目だけ）
    fx.step(fdt);
    if (!s.idle3d) stage.render();   // 結果が出て動かなくなったら 3D は描かない（気だけ動かすとき）
    // 気：力士のまん中（まわっていても）を画面に写して、そのまわりに
    let auraDraw = null;
    if (s.auras && s.t > LOOK.inkSec) {
      auraDraw = [];
      if (!s.polys) s.polys = s.outlines.map((ol) => ol.map(() => [0, 0]));   // 毎こま使いまわす（配列を作らない）
      const polys = s.polys;   // ふたりの紙の形を画面に写す（うしろの気の粒を、ふたりの形でかくす）
      for (let i = 0; i < 2; i++) {
        const au = s.auras[i];
        const bx = s.boxes[i], x = f[o + i * 3], y = f[o + i * 3 + 1] - ry, rz = f[o + i * 3 + 2], c = Math.cos(rz), sn = Math.sin(rz);
        const ol = s.outlines[i], poly = polys[i];
        for (let j = 0; j < ol.length; j++) { const p = ol[j]; stage.projectTo(poly[j], x + p[0] * c - p[1] * sn, y + p[0] * sn + p[1] * c); }
        if (!au) continue;
        au.step(fdt);
        const wx = x + bx.cx * c - bx.cy * sn, wy = y + bx.cx * sn + bx.cy * c;
        const q = stage.project(wx, wy), q2 = stage.project(wx, wy + bx.h / 2);
        auraDraw.push({ a: au, x: q[0], y: q[1], h: Math.hypot(q2[0] - q[0], q2[1] - q[1]) * 2, polys });
      }
    }
    const r = s.bout.result;
    // トンの線は決着で消す（土俵が上がったところで記録が終わると、結果の画面に線が止まって残った・11/30 ダブルチェック）
    // 朱の丸：体がついた所・俵の外にふれた所（どこで負けたかが見えるように）
    const mark = s.ended && (r.kind === 'touch' || r.kind === 'out') && r.at ? { x: r.at.x, y: r.at.y - ry, t: s.t - s.endedAt } : null;
    fx.draw({ stage, P, ton: s.play && !s.ended ? ton : 0, mark, sweep: s.t < LOOK.inkSec ? s.t / LOOK.inkSec : null, auras: auraDraw });
    // 結果が出て、もう何も動かない（しぶき・集中線・朱の丸を描き終えた）なら、描くのを休む（電池と熱のため・11/25）。
    // 画面の大きさが変わったら起こす（下の resize）。もう一度見る・もう一番は start からまた動く
    const idle = s.shown && !fx.busy() && s.t - s.endedAt > LOOK.ringSec + 0.1 && s.t - s.shownAt > LOOK.resultSec + 0.05 && !s.vBusy && !stage.dfx.busy();   // 紙吹雪・座布団・冷気や砂ぼこりが舞っているあいだは描く
    if (idle && !auraDraw) { s.sleep = true; return; }
    s.idle3d = idle;   // 気があるときは、気（2D）だけ動かしつづける
    raf = requestAnimationFrame(frame);
  }

  // 同体 → 取り直し：ふたりの間にしぶき・太鼓、「取り直し」の帯を出して止める
  function retakeShow(s, rt) {
    s.rtDone = (s.rtDone || 0) + 1;
    s.rtJump = rt - 1 + s.bout.settleSteps;   // 止めたあと、もどして落ち着いたこまへ
    const f = s.rec.f, o = (rt - 1) * 8, ry = f[o + 6];
    fx.splash((f[o] + f[o + 3]) / 2, Math.max(0.15, (f[o + 1] + f[o + 4]) / 2 - ry + 0.3), 1.1, 0);
    playSfx('taiko-end', { vol: 0.7 });
    cutin.classList.remove('go', 'retake');
    cutWord.textContent = tj('retake');
    const sm = document.createElement('small'); sm.textContent = TL ? T.retake + T.dot + T.retakeSub : T.retakeSub;
    if (TL) sm.className = 'tr'; cutWord.appendChild(sm);
    s.hold = s.short ? LOOK.retakeHoldShort : LOOK.retakeHold;
    cutin.style.setProperty('--rt', s.hold + 's');
    void cutin.offsetWidth;   // 帯の動きをはじめから
    cutin.classList.add('go', 'retake');
    s.cutUntil = s.t + s.hold;
  }
  // 取り直しの立ち合い：拍子木と「勝負」
  function retakeGo(s) {
    s.idx = Math.min(s.rec.n - 1, s.rtJump);
    s.rtJump = 0;
    s.firstHit = true; s.prevTouch = 0;
    cutin.classList.remove('go', 'retake');
    cutWord.innerHTML = cutGo;
    void cutin.offsetWidth;
    cutin.classList.add('go');
    s.cutUntil = s.t + 1.0;
    playSfx('hyoshigi', { vol: 0.8 });
    s.hold = LOOK.goLead;
  }

  // 特殊土俵の名乗り（右の縦書きと金の罫）に、力士の形がかかるか（カメラが降りてくると、横長の画面ほど早くかかる）。見た目だけ
  function snHit(s) {
    if (!s.snBox) {
      const g = gl.getBoundingClientRect(), r = sname.getBoundingClientRect();
      if (!r.width || !g.height) return false;
      s.snBox = [r.left - g.left - 6, r.right - g.left + 6, r.bottom - g.top + 6];
    }
    const [x0, x1, yb] = s.snBox, f = s.rec.f, o = Math.floor(s.idx) * 8, ry = f[o + 6], q = [0, 0];
    for (let i = 0; i < 2; i++) {
      const x = f[o + i * 3], y = f[o + i * 3 + 1] - ry, rz = f[o + i * 3 + 2], c = Math.cos(rz), sn = Math.sin(rz);
      for (const p of s.outlines[i]) {
        stage.projectTo(q, x + p[0] * c - p[1] * sn, y + p[0] * sn + p[1] * c);
        if (q[0] >= x0 && q[0] <= x1 && q[1] <= yb) return true;
      }
    }
    return false;
  }

  // 決着の瞬間：負けた方に大きな墨・太鼓
  function ending() {
    const s = st;
    s.ended = true;
    s.endedAt = s.t;
    const r = s.bout.result, f = s.rec.f, o = (s.rec.n - 1) * 8, ry = f[o + 6];
    s.kima = decideKimarite(s.bout, s.la, s.lb);
    const i = r.loser === 'b' ? 1 : 0;
    const x = r.loser ? f[o + i * 3] : (f[o] + f[o + 3]) / 2;
    const y = Math.max(0.15, (r.loser ? f[o + i * 3 + 1] : f[o + 1]) - ry + 0.3);
    fx.splash(x, y, 1.4, r.loser === 'b' ? 1 : r.loser === 'a' ? -1 : 0);
    // 決着の太鼓は「ドドン」の2つ打ち（朱の丸と同時・激突の1つ打ちと聞き分ける・11/30 しょーくん）
    playSfx('taiko-end', { vol: 0.55, rate: 1.12 });
    setTimeout(() => { if (st === s) playSfx('taiko-end', { vol: 0.9 }); }, 150);
    playSfx('sumi', { vol: 0.6 });
    bgmDuck(BGM_BOUT.endDuck, BGM_BOUT.endSec);   // 決着で曲をすっと小さく（判子と歓声が主役）
    stage.dfx.end(r);   // 氷はついた所で割れる・激震は砂ぼこりとひびの星
    if (s.V) venueEnd(s, r);
  }

  // 本場所の会場：ざわめきのループ（観客が湧くころから）・「勝負」の前は静まる・毎こまのゆれ
  function venueMood(s, fdt) {
    if (!s.zawa && (s.t >= s.orbitStart + VL.t.back[0] || s.t >= s.orbitEnd)) s.zawa = loopSfx('zawa', { vol: s.V.zawa, fade: 1.6, loop: [0.25, 8.25] });
    if (s.zawa && !s.hushed && s.t >= s.goAt - 0.7) { s.hushed = true; s.zawa.vol(s.V.zawa * 0.35, 0.6); }
    s.vBusy = stage.venueTick(fdt);
  }
  // 決着：歓声と拍手・観客が立ち上がる。自分が勝てば紙吹雪、番付が上の相手に勝てば座布団が舞う（道具のためしでは、いつも）
  function venueEnd(s, r) {
    const win = r.winner === 'a', test = !!s.cheer.test, up = s.cheer.upset || 0;
    const zab = test ? VL.zabuton.n[1] : win && up > 0 ? VL.zabuton.n[Math.min(up, 2) - 1] : 0;
    stage.venueCheer('end', { win: win || test, conf: win || test, zabuton: zab });
    playSfx('kansei', { vol: Math.min(0.82, s.V.roar * (win || test ? 1 : 0.75) + (zab ? 0.15 : 0)) });   // 歓声はいちばん大きい音なので上をおさえる（11/29 夜・横綱の座布団で 0.95 → 0.82）
    setTimeout(() => { if (st === s) playSfx('hakushu', { vol: Math.min(1, 0.25 + s.V.roar * 0.6) }); }, 280);
    if (s.zawa) {
      s.zawa.vol(Math.min(1, s.V.zawa * 1.7), 0.3);
      setTimeout(() => { if (st === s && s.zawa) s.zawa.vol(s.V.zawa * 0.7, 3); }, 3500);
    }
  }

  function showResult() {
    const s = st;
    s.shown = true;
    bgmFade(BGM_BOUT.resultOut);   // 結果は曲なし（次の画面でまた流れる）
    const r = s.bout.result;
    const name = (side) => nameParts(side === 'a' ? s.a.name : s.b.name).say;   // 文の中の四股名は、ほかの言語ではローマ字の読み
    stamp.className = 'stamp brush ' + (r.winner === 'a' ? 'win' : r.winner === 'b' ? 'lose' : 'draw');
    const wl = r.winner === 'a' ? 'win' : r.winner === 'b' ? 'lose' : 'draw', km = s.kima && T.kimarite[s.kima] ? 'kima.' + s.kima : '';
    stamp.textContent = tj(wl);
    addSub(stamp, subOf(wl), 'in');
    kimaEl.textContent = km && tj(km);
    s.kimaTr = addSub(kimaEl, km && subOf(km));   // 決まり手の訳は、筆の字の右どなりに小さく
    kindEl.textContent = T.kind[r.kind](r.loser ? name(r.loser) : '');
    placeKind();
    // 巡業・本場所：番付や戦績のひとこと
    let res = s.opt.onResult ? s.opt.onResult(r, s.kima, { seed: s.seed, drive: s.drive }) : '';   // 3つめ＝帳面の取組記録に入れる物
    if (!res || typeof res === 'string') res = { text: res || '' };
    s.opt.gain = res.text || '';
    showTitles(res.titles || [], res.promo);
    gainEl.textContent = (s.opt.gain || '').replace(/ · /g, '\u00a0· ');   // ほかの言語：折れるとき「·」を次の行の頭に置かない
    gainEl.hidden = !s.opt.gain;
    resEl.classList.toggle('has-gain', !gainEl.hidden);   // ひとことがあるときは、決まりの文を少し上へ（2行で横の面のまん中に）
    resEl.hidden = false;
    measureKind(s);
    placeKind();   // はかった字の幅で、1行に入る大きさに
    evenBands();
    s.shownAt = s.t;
    stackTate(resEl); stackTate(ttlEl);
    clearKima(s);
    fitKima(s);
  }
  // ほかの言語：結果を出したまま画面の大きさが変わったら、落ちついてから1回だけ、説明と決まり手の寸法・訳の左右・カメラを決めなおす
  // （onResult・showTitles はよばない＝昇進や称号をもらう処理はやりなおさない・#78）
  let refitT = 0;
  function refitSoon() {
    clearTimeout(refitT);
    if (!TL || !st || !st.shown) return;
    const s = st;
    refitT = setTimeout(() => {
      if (st !== s || resEl.hidden) return;
      s.shownAt = Math.min(s.shownAt, s.t - LOOK.resultSec);   // 上がるカメラの動きは見せなおさない
      clearKima(s);
      fitKima(s);
      camera(s);
      measureKind(s);
      placeKind();
      evenBands();
      wake();
    }, 150);
  }
  // 休んでいる画面を起こす・3D を1こま描きなおす
  function wake() {
    st.idle3d = false;
    if (st.sleep) { st.sleep = false; st.last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  // ほかの言語：決まり手の訳（右どなり）が、右の昇進・称号の列にかかるときは、判子の下（左）へ
  function clearKima(s) {
    const v = stamp.parentElement;
    v.classList.remove('kl');
    kimaEl.style.fontSize = '';   // 前の大きさのまま左右を決めない（fitKima がこのあと決めなおす）
    if (!s.kimaTr || !ttlEl.classList.contains('in')) return;
    if (s.kimaTr.getBoundingClientRect().right + 4 > ttlEl.getBoundingClientRect().left) v.classList.add('kl');
  }

  // 結果のカメラと決まり手の字の大きさ（11/29 夜 #48）：決まり手は力士にかけない・土俵の箱は下のボタンにかけない。
  // カメラを上げる高さ（土俵が下へ）と引く倍率（小さく）をいくつかためして、決まり手のたての列に入る力士の紙のいちばん上が
  // 決まり手の下より下に来て、箱の下がボタンより上にある、いちばん動きの小さい組をえらぶ。どれでも足りないときは字を小さく（LOOK.kimaMin まで）
  function fitKima(s) {
    s.resLift = 0; s.resFar = 1;
    kimaEl.style.fontSize = '';
    const g = gl.getBoundingClientRect();
    if (!g.height) return;
    const kr = kimaEl.getBoundingClientRect(), sr = stamp.getBoundingClientRect();
    const sub = document.getElementById('r-sub'), pair = resEl.querySelector('.r-pair');
    const btn = (sub && !sub.hidden ? sub : pair).getBoundingClientRect();
    const floor = btn.top - g.top - 8;   // 箱の下はここより上
    const hasK = !!kimaEl.textContent && kr.height > 0;
    const x0 = Math.min(kr.left, sr.left) - g.left - 8, tr = s.kimaTr && s.kimaTr.getBoundingClientRect(), x1 = Math.max(tr ? tr.right : 0, kr.right) - g.left + 8, kBottom = Math.max(tr && tr.left < kr.left ? tr.bottom : 0, kr.bottom) - g.top + 10;
    const P = s.phys, h = P.ringHalf, f = s.rec.f, o = (s.rec.n - 1) * 8, ry = f[o + 6], q = [0, 0];
    const measure = (lift, far) => {
      stage.view(0, LOOK.elev, far, lift);
      let top = Infinity;
      if (hasK) for (let i = 0; i < 2; i++) {
        const x = f[o + i * 3], y = f[o + i * 3 + 1] - ry, rz = f[o + i * 3 + 2], c = Math.cos(rz), sn = Math.sin(rz);
        for (const p of s.outlines[i]) {
          stage.projectTo(q, x + p[0] * c - p[1] * sn, y + p[0] * sn + p[1] * c);
          if (q[0] >= x0 && q[0] <= x1 && q[1] < top) top = q[1];
        }
      }
      // 土俵の上の面（奥のへり）も、決まり手をかけない物に入れる（ふたりとも外へ飛んで列があいたとき、字が土俵に重ならないように・11/30 ダブルチェック）
      if (hasK) for (let k = 0; k <= 8; k++) { const p = stage.project(-h + (2 * h * k) / 8, 0, -h); if (p[0] >= x0 && p[0] <= x1 && p[1] < top) top = p[1]; }
      const box = Math.max(stage.project(-h, -P.ringDepth, h)[1], stage.project(h, -P.ringDepth, h)[1]);
      return { lift, far, top, box };
    };
    const base = measure(0, 1);
    let best = null, fallback = base;
    for (let fi = 0; fi <= 4 && !best; fi++) {
      for (let li = 0; li <= 5; li++) {
        const m = measure(LOOK.resultLift * li / 5, 1 + (LOOK.resultFar - 1) * fi / 4);
        if (m.box > Math.max(floor, base.box)) continue;   // 箱がボタンにかかる（もともとかかっているなら、それより下げない）
        if (m.top >= kBottom) { best = m; break; }
        if (m.top > fallback.top) fallback = m;
      }
    }
    const pick = best || fallback;
    s.resLift = pick.lift; s.resFar = pick.far;
    if (best || !hasK || !Number.isFinite(pick.top)) return;
    const now = parseFloat(getComputedStyle(kimaEl).fontSize);
    const room = pick.top - (kr.top - g.top) - 10;   // 決まり手の上から、力士のいちばん上の 10px 手前まで
    if (room >= kr.height) return;
    const u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 1;
    kimaEl.style.fontSize = Math.max(LOOK.kimaMin * u, now * (room / kr.height)).toFixed(1) + 'px';
  }

  // 称号を手に入れた：結果の右に縦書きで（金の罫 → 名前を筆で → 「称号を手に入れた」）
  // 本場所で番付の帯が上がったとき（promo＝新しい番付の名前・11/29 夜）も同じ形で「番付が上がった」を先に（音は1回だけ）
  function showTitles(list, promo) {
    ttlEl.textContent = '';
    ttlEl.classList.remove('in');
    if (!list.length && !promo) return;
    const dense = TL && (promo ? 1 : 0) + list.length > 1;   // ほかの言語で2つ：訳は1つ前の小さい字の行に（右の列がふえて決まり手にかからない）
    const group = (label, names, prefix) => {
      const sm = document.createElement('small');
      sm.textContent = label;
      ttlEl.appendChild(sm);
      names.forEach((x, i) => {
        const b = document.createElement('b'), [big, tr] = pairOf(prefix, x);
        b.className = 'brush'; b.textContent = big;
        if (dense && tr) { const t2 = document.createElement('small'); t2.className = 'tr'; t2.textContent = tr; (i ? ttlEl : sm).appendChild(t2); }
        ttlEl.appendChild(b);
        if (!dense) addSub(b, tr);
      });
    };
    if (promo) group(T.promoGain, [promo], 'rank.');
    if (list.length) group(T.titleGain, list.slice(0, promo ? 1 : 2), 'title.');
    ttlEl.classList.toggle('two', !!promo && list.length > 0);   // 2つ並ぶときは字を少し小さく（決まり手にかからない）
    ttlEl.classList.toggle('dense', dense);
    void ttlEl.offsetWidth;
    ttlEl.classList.add('in');
    const s = st;
    setTimeout(() => { if (st === s) { playSfx('fude', { vol: 0.45, rate: 1.0 }); playSfx('taiko', { vol: 0.5, rate: 1.25 }); } }, 1000);
  }

  gl.addEventListener('pointerdown', skip);
  cv.addEventListener('pointerdown', skip);
  document.getElementById('b-again').addEventListener('click', () => { if (st) start(st.me, st.foe, st.seed + 1, st.opt); });
  document.getElementById('b-next').addEventListener('click', () => { const m = st && st.opt.mode; stop(); if (onNext) onNext(m); });
  const homeLabel = btn('b-home').textContent;   // 「部屋へ」（字は page.html）。リプレイでは opt.homeLabel（帳面へ）
  document.getElementById('b-home').addEventListener('click', () => { const h = st && st.opt.onHome; stop(); if (h) h(); else if (onHome) onHome(); });
  document.getElementById('b-foe').addEventListener('click', () => { stop(); onFoe(); });
  document.getElementById('b-recut').addEventListener('click', () => { stop(); onRecut(); });
  document.getElementById('b-report').addEventListener('click', () => { if (st && st.opt.reportId != null && onReport) onReport(st.opt.reportId); });
  window.addEventListener('resize', () => {
    if (!st) return;
    layout();
    wake();
    refitSoon();
  });

  // 3D の用意を先に（11/27 読みこみの最適化）：タイトルや番付表を見ているあいだに、3D の板・シェーダー・テクスチャ
  // （本場所は会場も＝lv）を作って GPU へ送っておく。はじめての取組の出だしがカクッとしない。取組の中ではしない。
  // stageId（巡業の力士選出のとき・抽選ずみの土俵）を渡すと、その土俵の絵と大きさ（狭小土俵）で先に作っておく（11/28 夜 #19）
  function warm(lv = -1, stageId = null) {
    if (st || !window.THREE) return;
    if (!stage) { stage = createStage(gl, Object.assign({}, PHYS)); curLook = lookKey('kami', PHYS); if (!stage) return; }
    if (stageId && STAGES[stageId]) {   // 絵を読んでから作る（まだなら読み終わってからもう一度）
      const S = STAGES[stageId];
      loadDohyoTextures([S.look]).then(() => {
        if (st || !stage) return;
        const P = Object.assign({}, PHYS, S.phys), key = lookKey(S.look, P);
        if (curLook !== key) { stage.setDohyo(S.look, P); curLook = key; stage.warm(); }
      });
    }
    if (lv >= 0) stage.setVenue(lv);
    stage.warm();
    warmPhys();
  }
  // 物理も1回だけ少し動かしておく（wasm は はじめて動かす所をその場で作るので、はじめての取組の出だしが重い）。
  // 別の土俵（world）で動かして捨てるだけ＝本当の取組の結果にはさわらない。12歩ずつ・取組がはじまったらやめる
  let physWarm = false;
  function warmPhys() {
    if (physWarm) return;
    physWarm = true;
    let b = null, n = 0;
    try { const f = makeFoe(Math.random, 1500); b = createBout({ a: f.pts, b: f.pts, seed: 7 }); } catch (e) { return; }
    const chunk = () => {
      try {
        if (!st) for (let k = 0; k < 12 && !b.result.kind; k++) { b.stepOnce(); n++; }
        if (!st && n < 360 && !b.result.kind) { setTimeout(chunk, 20); return; }
      } catch (e) { /* 何もしない */ }
      b.free();
    };
    setTimeout(chunk, 20);
  }

  return { start, stop, warm };
}
