// App Store のスクショの場面（11/30 #64・ios-kobo の台本から呼ぶ。審査 2.3＝ゲームの本当の画面で）
//   自動のためし（navigator.webdriver）のときだけ動く。ふつうに遊ぶときは何もしない
//   location.hash='shot=<名前>'（読みこんだときと hashchange）。名前：title・cut・bout・kaijo・result と、
//   ストアの絵の6場面（12/26）saikyo・egaku・dekita・masaka・minna・yokozuna（数字は data/shots.js）
//   'bout:7.5' や 'result:22:16' のように秒（と取組の種）をつけると、止める秒をかえて見られる（調整用）
// 場面のあいだ（window.__sumoShot）：保存しない・サーバーにつながない・称号を取らない・Game Center に送らない（取組は onResult で何も数えない）
// 同じ絵にするため：場面のはじめに Math.random を種で固定・時計（performance.now と requestAnimationFrame）を 1こま SHOT_STEP の作りものにして、決まった秒で止める
// 止まったら window.__sumoShotEnd に場面の名前が入る（撮る側が待つ用。CSS の動きはそのあと1〜2秒で終わる）
import { SHOT_SEED, SHOT_STEP, SHOT_SAVE, SHOT_FOE, SHOT_SCENES, SHOT_SHAPES, SHOT_CAST } from '../data/shots.js';
import { CPU_SHAPES, OTEHON } from '../data/cpu-shapes.js';
import { HONBASHO_STAGE, STAGES } from '../data/stages.js';
import { T } from '../data/text.js';
import { PAPER } from '../data/config.js';
import { KOBAN } from '../data/fukubako.js';
import { rankOf, rankIdx, eloDelta } from '../game/rating.js';
import { shikonaText, titleText } from '../game/names.js';
import { strokeToOutline } from '../geom/stroke.js';
import { loadPaperTextures } from './papertex.js';
import { artImages } from './art.js';
import { createAura } from './aura.js';

const shapeOf = (id) => {
  const s = SHOT_SHAPES[id];
  if (s) return s.line ? strokeToOutline(strokeOf(s.line)).pts : s.pts;
  return id === 'hito' ? OTEHON.pts : CPU_SHAPES.find((c) => c.id === id).pts;
};
// 指でなぞる線：点の間を 3 くらいずつ、なめらかな曲線でうめて（Catmull–Rom）、はじめの点までもどる
function strokeOf(line) {
  const n = line.length, at = (i) => line[(i + n) % n], out = [line[0]];
  for (let i = 0; i < n; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), m = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 3));
    for (let k = 1; k <= m; k++) {
      const t = k / m;
      out.push([0, 1].map((x) => b[x] + (t * (c[x] - a[x] + t * (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x] + t * (3 * b[x] - 3 * c[x] + d[x] - a[x])))) / 2));
    }
  }
  return out;
}

function seedRandom(seed) {   // mulberry32
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 作りものの時計：本物のこまごとに SHOT_STEP ずつ進め、stop の時刻で止める（止めたあとは何も描かない＝絵がそのまま残る）
let clock = null;
function useClock() {
  if (clock) return clock;
  const realRaf = window.requestAnimationFrame.bind(window);
  clock = { now: performance.now(), stop: Infinity, q: [], id: 0 };
  const now = () => clock.now;
  try { Object.defineProperty(performance, 'now', { value: now, configurable: true, writable: true }); } catch (e) { performance.now = now; }
  window.requestAnimationFrame = (cb) => { clock.q.push([++clock.id, cb]); return clock.id; };
  window.cancelAnimationFrame = (id) => { clock.q = clock.q.filter((e) => e[0] !== id); };
  const pump = () => {
    if (clock.now < clock.stop) {
      clock.now += SHOT_STEP;
      const run = clock.q;
      clock.q = [];
      for (const [, cb] of run) { try { cb(clock.now); } catch (e) { console.error(e); } }
      if (clock.now >= clock.stop) window.__sumoShotEnd = window.__sumoShot;
    }
    realRaf(pump);
  };
  realRaf(pump);
  return clock;
}
const stopAfter = (sec) => { clock.stop = clock.now + sec * 1000; };

// 見本の部屋を手元の state に（保存はしない）
function sampleState(state) {
  const S = SHOT_SAVE;
  state.slots = S.slots.map((s) => ({ shape: shapeOf(s.me), shikona: s.shikona.slice(), title: s.title, rec: Object.assign({}, s.rec), paper: s.paper, aura: s.aura }));
  state.words = [...new Set(S.slots.flatMap((s) => s.shikona))];
  Object.assign(state, {
    active: 0, rate: S.rate, best: S.best, hon: Object.assign({}, S.hon), jun: Object.assign({}, S.jun), koban: S.koban, dohyo: S.dohyo,
    titles: S.titles.slice(), items: S.items.slice(), streak: 0, keikoWon: [], log: [], short: false, unlockAll: false, venueView: null, online: null, cheerTest: false,
  });
}

// c：{ state, show, cut, bout, loadLibs, loadDohyoTextures, loadVenueArt }
export function initShots(c) {
  if (!navigator.webdriver) return;
  const who = (s) => ({ name: shikonaText(s.shikona), sub: titleText(s.title) });
  const foe = { id: 'online', pts: shapeOf(SHOT_FOE.id), shikona: SHOT_FOE.shikona, title: SHOT_FOE.title, paper: SHOT_FOE.paper, aura: SHOT_FOE.aura, rate: SHOT_FOE.rate };
  foe.name = shikonaText(foe.shikona);

  // 取組の場面：絵と物理を読んでから、種と時計を合わせて始める
  function fight(sc, honbasho, stop, onResult) {
    const st = c.state, me = st.slots[0];
    const stage = honbasho ? HONBASHO_STAGE : sc.stage;
    const look = honbasho ? st.dohyo : STAGES[stage].look;
    const venue = honbasho ? rankIdx(st.rate) : -1;   // 会場は部屋の番付（関脇）
    return Promise.all([c.loadLibs(), c.loadDohyoTextures([look]), honbasho ? c.loadVenueArt() : null]).then(() => {
      c.show('s-bout');
      seedRandom(SHOT_SEED);
      c.bout.start(me.shape, foe, sc.seed, {
        mode: honbasho ? 'honbasho' : 'jungyo', stage, drive: 'hop', look: honbasho ? look : null, venue, cheer: { upset: 0 },
        a: Object.assign(who(me), honbasho ? { rank: rankOf(sc.before || st.rate).name } : {}),
        b: Object.assign(who(foe), honbasho ? { rank: rankOf(foe.rate).name } : {}),
        papers: [me.paper, foe.paper], auras: [me.aura, foe.aura],
        onResult: onResult || (() => ({ text: '' })), onHome() { /* 場面のあいだは動かない */ },
      });
      stopAfter(stop);
    });
  }

  // ここから、ストアの絵の6場面（12/26）
  const cast = (id) => { const p = Object.assign({}, SHOT_CAST[id]); p.shape = shapeOf(p.shape); p.name = shikonaText(p.shikona); return p; };
  // 紙質と気の絵を先に読む（読めたかどうかで絵が変わらないように）。
  // 物理と3Dを読むと 0.3秒あとに app.js が 3D を先に作る（bout.warm）。それも乱数を使うので、すんでから種を合わせる
  const ready = () => {
    createAura('a_kin');
    const ids = Object.keys((window.SUMO_ASSETS && window.SUMO_ASSETS.art) || {}).filter((k) => /^(ki-|fx-(wisp|leaf|glint|speed))/.test(k));
    return Promise.all([loadPaperTextures(), artImages(ids), c.loadLibs().then(() => new Promise((ok) => setTimeout(ok, 600)))]);
  };
  // 取組：えらんだ2人で。本場所のレート・番付・小判は、ゲームと同じ計算
  function duel(sc, stop) {
    const me = cast(sc.me), f = cast(sc.foe), hon = !!sc.honbasho;
    const [ra, rb] = sc.rate || [0, 0], d = hon ? eloDelta(ra, rb, 1) : 0, before = rankOf(ra), after = rankOf(ra + d), up = after.min > before.min;
    const stage = hon ? HONBASHO_STAGE : sc.stage, look = hon ? sc.look : STAGES[stage].look;
    const opt = {
      mode: hon ? 'honbasho' : 'jungyo', stage, drive: 'hop', look: hon ? look : null,
      venue: hon ? rankIdx(ra + d) : -1, cheer: { upset: hon ? rankIdx(rb) - rankIdx(ra) : 0 },
      a: Object.assign(who(me), hon ? { rank: before.name } : {}), b: Object.assign(who(f), hon ? { rank: rankOf(rb).name } : {}),
      papers: [me.paper, f.paper], auras: [me.aura, f.aura], onHome() { /* 場面のあいだは動かない */ },
      onResult: (r) => (r.winner !== 'a' || !hon ? { text: '' } : {
        text: T.rateGain(after.name, ra + d, d) + (up ? '　' + T.promote(after.name) : '') + '・' + T.kobanGain(KOBAN.win, false),
        titles: [], promo: up ? after.name : null,
      }),
    };
    return Promise.all([ready(), c.loadDohyoTextures([look]), hon ? c.loadVenueArt() : null]).then(() => {
      c.show('s-bout');
      seedRandom(SHOT_SEED);
      c.bout.start(me.shape, { id: 'online', pts: f.shape, name: f.name }, sc.seed, opt);
      stopAfter(stop);
    });
  }
  // 画面の CSS の動きを、作りものの時計に合わせる（カットインの流れる線は止まらないので、撮るたびに絵がかわる）
  function cssByClock(el) {
    let t0 = 0;
    const me = window.__sumoShot;
    const tick = (now) => {
      if (window.__sumoShot !== me) return;
      const list = el.getAnimations({ subtree: true });
      if (list.length && !t0) t0 = now;
      for (const a of list) { a.pause(); a.currentTime = now - t0; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  const SCENES = {
    saikyo: duel, masaka: duel, yokozuna: duel,
    minna(sc, stop) { return duel(sc, stop).then(() => cssByClock(document.getElementById('vs'))); },
    // 切る画面で、本当に指でなぞる（同じ pointer の知らせを送る）。draw 秒で1周して、はなす → 余りの紙が落ちる
    egaku(sc, stop) {
      c.show('s-cut');
      c.cut.show(null);
      const cv = document.getElementById('cut-cv'), line = strokeOf(SHOT_SHAPES.tako.line), m = 16;
      const send = (type, p) => {
        const r = cv.getBoundingClientRect(), s = Math.min((r.width - 2 * m) / PAPER.w, (r.height - 2 * m) / PAPER.h);   // 紙の置き方は ui/cut.js の layout と同じ
        cv.dispatchEvent(new PointerEvent(type, { pointerId: 1, isPrimary: true, bubbles: false, cancelable: true,
          clientX: r.left + (r.width - PAPER.w * s) / 2 + p[0] * s, clientY: r.top + (r.height - PAPER.h * s) / 2 + p[1] * s }));
      };
      cv.setPointerCapture = () => {};   // 作った知らせには本物の指がない
      const t0 = clock.now;
      let k = 0;
      send('pointerdown', line[0]);
      const tick = (now) => {
        const to = Math.min(line.length - 1, Math.floor(((now - t0) / 1000 / sc.draw) * line.length));
        while (k < to) send('pointermove', line[++k]);
        if (k < line.length - 1) requestAnimationFrame(tick);
        else { send('pointerup', line[k]); delete cv.setPointerCapture; }
      };
      requestAnimationFrame(tick);
      stopAfter(stop);
    },
    dekita(sc, stop) {
      return ready().then(() => {
        const st = c.state, me = cast(sc.me);
        Object.assign(st.slots[0], { shape: me.shape, shikona: me.shikona, title: me.title, paper: me.paper, aura: me.aura });
        st.rate = st.best = sc.rate[0];
        seedRandom(SHOT_SEED);
        const later = window.setTimeout;
        window.setTimeout = () => 0;   // ときどき跳ねる動き（本物の時計）は、場面のあいだは出さない
        try { c.show('s-home'); } finally { window.setTimeout = later; }
        for (const a of document.getElementById('s-home').getAnimations({ subtree: true })) a.finish();
        stopAfter(stop);
      });
    },
    title(sc, stop) { c.show('s-title'); stopAfter(stop); },
    cut(sc, stop) { c.show('s-cut'); c.cut.show(OTEHON.pts); stopAfter(stop); },
    bout(sc, stop) { return fight(sc, false, stop); },
    kaijo(sc, stop) { return fight(Object.assign({}, SHOT_SCENES.result, sc), true, stop); },
    result(sc, stop) {
      const before = rankOf(sc.before), after = rankOf(sc.after), d = sc.after - sc.before;
      const move = after.min > before.min ? '　' + T.promote(after.name) : '';
      return fight(sc, true, stop, () => ({
        text: T.rateGain(after.name, sc.after, d) + move + '・' + T.kobanGain(sc.koban, false),
        titles: sc.title ? [titleText(sc.title)] : [], promo: after.min > before.min ? after.name : null,
      }));
    },
  };

  let busy = Promise.resolve();
  function go() {
    const m = /^#?shot=(\w+)(?::([\d.]+))?(?::(\d+))?/.exec(location.hash);
    const f = m && SCENES[m[1]];
    if (!f) return;
    const sc = Object.assign({}, SHOT_SCENES[m[1]], m[3] ? { seed: Number(m[3]) } : {}), stop = m[2] ? Number(m[2]) : sc.stop;
    busy = busy.then(() => {
      window.__sumoShot = m[1];
      window.__sumoShotEnd = null;
      useClock();
      clock.stop = Infinity;
      c.bout.stop && c.bout.stop();
      sampleState(c.state);
      seedRandom(SHOT_SEED);
      return Promise.resolve(document.fonts ? document.fonts.ready : null).then(() => f(sc, stop));
    }).catch((e) => console.error(e));
  }
  window.addEventListener('hashchange', go);
  setTimeout(go, 0);
}
