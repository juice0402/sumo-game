// 道具のシート（試しのページ＝node tools/build.mjs --artifact だけ・11/28 issue #27）。
// 遊ぶ人が開く index.html では、ビルドがこのファイルを toolsheet-off.js に入れかえる（道具のボタンとシートも page.html の <!--TOOLS--> ごと外す）
import { T } from '../data/text.js';
import { BANZUKE } from '../data/banzuke.js';
import { loadState, freshProgress, hasStash, stashSave, unstashSave } from '../game/save.js';
import { initTools } from './tools.js';

export const HAS_TOOLS = true;

// c：{ state, save, activeSlot, loadLibs, home, repaintHome, demo(土俵の id), mizu()＝ui/mizu.js の手 }。もどり値 { close, reset }
export function initToolSheet(c) {
  const { state, save } = c;
  const tools = initTools({ getShape: () => (c.activeSlot() ? c.activeSlot().shape : null), getDrive: () => state.drive });
  // はじめての流れを見なおす（11/25 しょーくん「見るすべがなかった」）：いまの保存は取っておき、まっさらな部屋へ
  const unstashBtn = document.getElementById('b-unstash');
  const paintStash = () => { unstashBtn.hidden = !hasStash(); };
  const PROGRESS = ['slots', 'active', 'rate', 'hon', 'jun', 'words', 'koban', 'kobanDay', 'items', 'dohyo', 'titles', 'streak', 'keikoWon'];
  document.getElementById('b-intro').addEventListener('click', () => {
    stashSave();
    Object.assign(state, freshProgress());
    save();
    tools.close();
    c.home();
  });
  unstashBtn.addEventListener('click', () => {
    if (unstashSave()) { const st = loadState(); for (const k of PROGRESS) state[k] = st[k]; }
    tools.close();
    c.home();
  });
  for (const b of document.querySelectorAll('[data-demo]')) b.addEventListener('click', () => { tools.close(); c.demo(b.dataset.demo); });   // 巡業の土俵の演出を見る（11/29）
  document.getElementById('b-koban').addEventListener('click', () => { state.koban += 1000; save(); c.repaintHome(); });   // 福箱をためす（試作だけ）
  // 力水（12/26・試しだけ）：数をかえる／「動画のまね」＝アプリの橋（window.APP_AD_*）のにせもの。にせの動画の画面で 見終わった・閉じた・出せない をえらぶ
  for (const b of document.querySelectorAll('[data-mizu]')) b.addEventListener('click', () => { c.mizu().set(Number(b.dataset.mizu)); c.repaintHome(); });
  const fakeBtn = document.getElementById('b-adfake');
  const fakeAd = () => new Promise((ok) => {
    window.dispatchEvent(new Event('app-ad-open'));
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;z-index:99;background:#111;color:#eee;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font:16px sans-serif';
    box.innerHTML = '<p>にせの動画（試しだけ）</p>';
    for (const [label, r] of [['見終わった', 'rewarded'], ['とちゅうで閉じる', 'closed'], ['出せなかった', 'unavailable']]) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.dataset.fake = r;
      b.style.cssText = 'min-width:220px;min-height:48px;font:inherit;color:#111;background:#eee;border:0';
      b.addEventListener('click', () => { box.remove(); window.dispatchEvent(new Event('app-ad-close')); ok(r); });
      box.appendChild(b);
    }
    document.body.appendChild(box);
  });
  fakeBtn.addEventListener('click', () => {
    const on = fakeBtn.getAttribute('aria-pressed') !== 'true';
    fakeBtn.setAttribute('aria-pressed', String(on));
    if (on) { window.APP_AD_REWARD = fakeAd; window.APP_AD_READY = true; } else { delete window.APP_AD_REWARD; delete window.APP_AD_READY; }
    window.dispatchEvent(new Event('app-ad'));
  });
  document.getElementById('b-tools').addEventListener('click', () => { paintStash(); c.loadLibs().then(() => tools.open()); });
  const toggle = (id, key) => {
    const b = document.getElementById(id);
    const paint = () => b.setAttribute('aria-pressed', String(state[key]));
    paint();
    b.addEventListener('click', () => { state[key] = !state[key]; paint(); save(); });
    return paint;
  };
  const paintUnlock = toggle('b-unlock', 'unlockAll');
  state.cheerTest = false;   // 道具の「勝ったときの演出をいつも見る」（試しだけ・保存しない）
  const paintCheer = toggle('b-cheer', 'cheerTest');
  const venueBtn = document.getElementById('b-venue');
  const paintVenue = () => { venueBtn.textContent = T.venueView(state.venueView != null ? BANZUKE[state.venueView].name : ''); };
  paintVenue();
  venueBtn.addEventListener('click', () => {   // 番付どおり → 序ノ口 → … → 横綱 → 番付どおり
    state.venueView = state.venueView == null ? 0 : state.venueView + 1 < BANZUKE.length ? state.venueView + 1 : null;
    paintVenue(); save();
  });
  return {
    close: tools.close,
    // 設定の「データを消す」のあと：保存しない切りかえを切って、ボタンを今の状態に
    reset() { state.cheerTest = false; paintUnlock(); paintCheer(); paintVenue(); },
  };
}
