// 連打の守り（11/30 しょーくん「連打しまくって予期しない挙動にならないか」）。
// 連打していると、画面が変わった瞬間に、次の画面の同じ所のボタンまで押してしまう（決定 ⇄ 切り直すを行き来する・同意のシートがすぐ閉じる など）。
// 画面・シート・取組の結果・福箱の中身が出た／消えた瞬間から、しばらくタップを受けない。連打が続くあいだはのばす（data/settings.js の TAP_GUARD）。
// 受けないのは人のタップ（click）だけ。指でなぞる・旋回を飛ばす（pointerdown）・コードからの click はそのまま
import { TAP_GUARD } from '../data/settings.js';

let until = 0, armedAt = 0;
const now = () => performance.now();

export function armTapGuard(ms = TAP_GUARD.first) { armedAt = now(); until = Math.max(until, armedAt + ms); }

// els：hidden が変わったら守りを始める物（画面・シートなど）
export function initTapGuard(els) {
  // 同じ値を入れなおしただけ（show で、もとから隠れている画面に hidden を入れる・名前の引き直しで同じ画面を出しなおす）では始めない
  const mo = new MutationObserver((list) => { if (list.some((m) => (m.oldValue === null) === m.target.hidden)) armTapGuard(); });
  for (const el of els) if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
  window.addEventListener('click', (e) => {
    if (!e.isTrusted || now() >= until) return;
    // 連打が続くあいだはのばす。ただし出てから max ms まで（ずっと連打していても、いつかは押せる＝反応しないままにならない）
    until = Math.max(until, Math.min(armedAt + TAP_GUARD.max, now() + TAP_GUARD.more));
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}
