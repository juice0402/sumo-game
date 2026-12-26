// 力水の見た目（12/26）：部屋と力士選出の数字（押すとシート）・シート s-mizu（数・回復までの時間・アプリだけ「動画を見てぜんぶ回復」）。
// しくみは game/mizu.js・数字は data/mizu.js・広告の橋は ui/ad.js。動画が出せないときも、待てば回復する（行き止まりにしない）
import { T } from '../data/text.js';
import { MIZU } from '../data/mizu.js';
import { DON_VOL } from './choose.js';
import { mizuNow, mizuLose, mizuFill } from '../game/mizu.js';
import { adAvailable, adReady, adBusy, showRewardAd, initAd } from './ad.js';
import { playSfx } from './sound.js';
import { SEP } from './sub.js';

const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12.5h9.6l-1.3 7.5H4.8z"/><path d="M12.4 14.3L20.8 3.8"/></svg>';
const two = (n) => (n < 10 ? '0' + n : String(n));
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + two(s % 60); };
const long = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return T.mizu.hm(Math.floor(m / 60), m % 60); };

// c：{ state, save }。もどり値 { can（取組に出られるか）, lose（負けて1つ減る）, open, close, paint, set（道具用） }
export function initMizu(c) {
  const { state } = c;
  const $ = (id) => document.getElementById(id);
  const sheet = $('s-mizu'), adBox = $('mz-adbox'), adBtn = $('mz-ad'), msg = $('mz-msg'), row = $('mz-row');
  const marks = [$('home-mizu'), $('sel-mizu')];
  row.innerHTML = ICON.repeat(MIZU.max);
  const icons = [...row.children];
  $('mz-rule').textContent = T.mizu.rule(Math.round(MIZU.chargeMs / 60000));
  $('mz-lead').textContent = T.mizu.empty;
  adBtn.textContent = T.mizu.ad;
  let timer = 0, seenN = -1, seenAt = -1;
  const say = (t, warn) => { msg.textContent = t || ''; msg.classList.toggle('warn', !!warn); };

  // いまの数まで進めて、変わっていたら保存する（回復した・時計がもどった）
  function now() {
    const cur = mizuNow(state, Date.now());
    if (seenN >= 0 && (state.mizu.n !== seenN || state.mizu.at !== seenAt)) c.save();
    seenN = state.mizu.n; seenAt = state.mizu.at;
    return cur;
  }
  function paint() {
    const cur = now();
    const label = T.mizu.label(cur.n);
    for (const el of marks) {
      const s = el.querySelector('span');
      if (s.textContent !== label) s.textContent = label;
      el.classList.toggle('none', cur.n <= 0);
    }
    if (sheet.hidden) return cur;
    $('mz-n').textContent = T.mizu.count(cur.n, MIZU.max);
    icons.forEach((el, i) => { el.setAttribute('class', i < cur.n ? 'on' : 'off'); });
    $('mz-time').textContent = cur.n >= MIZU.max ? T.mizu.full
      : T.mizu.next(clock(cur.next)) + (cur.n < MIZU.max - 1 ? SEP + T.mizu.all(long(cur.full)) : '');
    $('mz-lead').hidden = cur.n > 0;
    // 動画のボタンはアプリだけ（橋の関数があるときだけ）。いっぱい・したく中・見ている間は押せない
    const has = adAvailable(), full = cur.n >= MIZU.max;
    adBox.hidden = !has;
    if (has) {
      adBtn.disabled = full || adBusy() || !adReady();
      $('mz-adnote').textContent = full ? '' : adReady() || adBusy() ? T.mizu.adNote : T.mizu.adWait;
    }
    return cur;
  }
  function open() {
    say('');
    sheet.hidden = false;
    paint();
    clearInterval(timer);
    timer = setInterval(() => { if (!document.hidden) paint(); }, 1000);
  }
  function close() {
    sheet.hidden = true;
    clearInterval(timer);
    timer = 0;
  }
  $('mz-close').addEventListener('click', close);
  for (const el of marks) el.addEventListener('click', open);

  // ごほうび動画：自分で押したときだけ。見終わったら（'rewarded'）ぜんぶ回復。閉じた・出せないときは何も変えない（待てば回復する）
  adBtn.addEventListener('click', () => {
    if (adBusy() || !adReady() || now().n >= MIZU.max) return;
    say('');
    const p = showRewardAd();
    paint();
    p.then((r) => {
      if (r === 'rewarded') {
        mizuFill(state);
        c.save();
        seenN = state.mizu.n; seenAt = state.mizu.at;
        say(T.mizu.adDone);
        setTimeout(() => playSfx('don', { vol: DON_VOL }), 350);   // 音がもどってから
      } else say(r === 'closed' ? T.mizu.adClosed : T.mizu.adNone, true);
      paint();
    });
  });
  initAd(paint);

  // 部屋・力士選出を開いている間、ときどき数字を見なおす（回復したら変わる）
  setInterval(() => { if (!document.hidden && sheet.hidden && marks.some((el) => el.offsetParent)) paint(); }, MIZU.tickMs);
  paint();

  return {
    can: () => now().n > 0,
    // 負けて1つ減る（保存は呼んだ側）。減ったら true
    lose() {
      const before = now().n;
      mizuLose(state, Date.now());
      seenN = state.mizu.n; seenAt = state.mizu.at;
      return state.mizu.n < before;
    },
    open, close, paint,
    // 道具（試しのページ）：数をかえる
    set(n) {
      state.mizu = n >= MIZU.max ? { n: MIZU.max, at: 0 } : { n: Math.max(0, n), at: Date.now() };
      c.save();
      seenN = state.mizu.n; seenAt = state.mizu.at;
      paint();
    },
  };
}
