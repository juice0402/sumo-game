// ごほうび動画（リワード広告）の橋（12/26・アプリだけ）。決まりはネット副業プロジェクトの claude/code-rules.md の J。
// アプリの包み（ios-kobo）が window に用意する：
//   APP_AD_REWARD()：Promise で 'rewarded'（見終わった）・'closed'（とちゅうで閉じた）・'unavailable'（出せない）
//   APP_AD_READY：true のときだけ出せる（変わると 'app-ad' イベント）
//   'app-ad-open'・'app-ad-close'：広告の画面が開いた・閉じた → 音を止めてもどす
//   APP_AD_PRIVACY が true の地域だけ、同意の設定の入口 APP_AD_PRIVACY_OPEN()（日本は false）
// Web（工房）と広告なしのアプリには関数がない＝ボタンを出さない。見るのは自分でえらんだときだけ・勝手には流さない
import { adAudio } from './sound.js';

const fn = (name) => { try { return typeof window[name] === 'function' ? window[name] : null; } catch (e) { return null; } };

export function adAvailable() { return !!fn('APP_AD_REWARD'); }
export function adReady() { try { return adAvailable() && window.APP_AD_READY === true; } catch (e) { return false; } }

let busy = false;
export function adBusy() { return busy; }

// 動画を見せる → 'rewarded'・'closed'・'unavailable'（はじけない・2つ同時には出さない）
export function showRewardAd() {
  const f = fn('APP_AD_REWARD');
  if (!f || busy) return Promise.resolve('unavailable');
  busy = true;
  const done = (r) => {
    busy = false;
    adAudio(false);   // 閉じた知らせが来なくても、音はもどす
    return r === 'rewarded' || r === 'closed' ? r : 'unavailable';
  };
  try { return Promise.resolve(f()).then(done, () => done('unavailable')); }
  catch (e) { return Promise.resolve(done('unavailable')); }
}

// 同意の設定の入口を出す地域か（日本は出ない）
export function adPrivacy() { try { return window.APP_AD_PRIVACY === true && !!fn('APP_AD_PRIVACY_OPEN'); } catch (e) { return false; } }
export function openAdPrivacy() { const f = fn('APP_AD_PRIVACY_OPEN'); try { if (f) f(); } catch (e) { /* 何もしない */ } }

// onChange：出せる・出せないが変わったとき（ボタンをぬりなおす）
export function initAd(onChange) {
  try {
    window.addEventListener('app-ad', () => { if (onChange) onChange(); });
    window.addEventListener('app-ad-open', () => adAudio(true));
    window.addEventListener('app-ad-close', () => adAudio(false));
  } catch (e) { /* 広告なしで続ける */ }
}
