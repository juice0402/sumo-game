// App Store のスクショの場面（11/30 #64・ios-kobo の台本から呼ぶ。審査 2.3＝ゲームの本当の画面で）
//   自動のためし（navigator.webdriver）のときだけ動く。ふつうに遊ぶときは何もしない
//   location.hash='shot=<名前>'（読みこんだときと hashchange）。名前：title・cut・bout・kaijo・result（数字は data/shots.js）
//   'bout:7.5' や 'result:22:16' のように秒（と取組の種）をつけると、止める秒をかえて見られる（調整用）
// 場面のあいだ（window.__sumoShot）：保存しない・サーバーにつながない・称号を取らない・Game Center に送らない（取組は onResult で何も数えない）
// 同じ絵にするため：場面のはじめに Math.random を種で固定・時計（performance.now と requestAnimationFrame）を 1こま SHOT_STEP の作りものにして、決まった秒で止める
import { SHOT_SEED, SHOT_STEP, SHOT_SAVE, SHOT_FOE, SHOT_SCENES } from '../data/shots.js';
import { CPU_SHAPES, OTEHON } from '../data/cpu-shapes.js';
import { HONBASHO_STAGE, STAGES } from '../data/stages.js';
import { T } from '../data/text.js';
import { rankOf, rankIdx } from '../game/rating.js';
import { shikonaText, titleText } from '../game/names.js';

const shapeOf = (id) => (id === 'hito' ? OTEHON.pts : CPU_SHAPES.find((s) => s.id === id).pts);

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

  const SCENES = {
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
