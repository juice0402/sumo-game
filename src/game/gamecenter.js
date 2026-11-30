// Game Center（App Store のアプリだけ・11/30 #64）。決まりはネット副業プロジェクトの claude/gamecenter-spec.md、ID と名前は docs/kobo/gamecenter.json
//   ランキング sumo_best＝本場所のレートの「いちばん高かった数」（保存の best）
//   実績＝帳面の実績の称号（data/titles.js の TITLE_ACH）と同じ12こ。id は称号の ti_ を sumo_ にかえる・称号を手に入れた瞬間に送る
// window.APP_* がないとき（ゲーム工房・GitHub Pages・試しのページ）は何もしない。スクショの場面のあいだ（window.__sumoShot）も送らない
import { TITLE_ACH } from '../data/titles.js';

const appFn = (name) => (typeof window !== 'undefined' && !window.__sumoShot && typeof window[name] === 'function' ? window[name] : null);
const call = (f, v) => { try { f(v); } catch (e) { /* アプリの側の失敗で遊びを止めない */ } };
export const gcId = (titleId) => 'sumo_' + titleId.slice(3);

// 本場所を取ったことがあるか（はじめの 1500 だけの人は送らない）
const playedHon = (state) => state.hon.w + state.hon.l + state.hon.d > 0;

// いちばん高かったレートを覚える（前からいる人は、いまのレートから）
function bump(state, rate) {
  if (Number.isFinite(rate) && rate > (state.best | 0)) state.best = Math.round(rate);
}
function sendScore(state) {
  const f = appFn('APP_SCORE');
  if (f && state.best > 0) call(f, state.best);
}

// 実績の称号を手に入れた（game/titles.js の afterBout が返す id）。福箱の称号は実績ではないので送らない
export function gcTitles(ids) {
  const f = appFn('APP_ACHIEVE');
  if (f) for (const id of ids) if (TITLE_ACH[id]) call(f, gcId(id));
}

// 本場所の取組のあと（サーバーのレートの前とあと）
export function gcHonbasho(state, before, after) {
  bump(state, before);
  bump(state, after);
  sendScore(state);
}

// 取りこぼし防止：持っている実績の称号と最高記録を全部送りなおす（あとから Game Center にサインインした人の分も入るように）
export function gcResend(state) {
  if (playedHon(state)) bump(state, state.rate);
  gcTitles(state.titles || []);
  sendScore(state);
}

// 開いたときと、アプリの知らせ（app-gamecenter）のとき
export function initGameCenter(state) {
  gcResend(state);
  try { window.addEventListener('app-gamecenter', () => gcResend(state)); } catch (e) { /* */ }
}
