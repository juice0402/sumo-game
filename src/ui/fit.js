// 入れ物に入らない字を小さくする（多言語・12/26）。日本語のほかの言語だけで動く（日本語は CSS の --n だけで決まる・今までどおり）。
// 画面やシートが出た・字が変わった・大きさが変わったときに、見えている所だけはかって font-size を決める。
//   v：縦の列の中の1行（下の物か、入れ物の下まで）／h：横の1行（入れ物の幅まで）／b：ボタン（2行まで）
// 小さくしても（MIN px まで）入らないときだけ折る（.fold）。動きの途中でも同じ答えになるように、transform の入らない offset でそろえる
import { TL } from './sub.js';
import { markTate, stackTate } from './tate.js';

const MIN = 10;
// [何を, どうはかる, 入れ物, 下にあってよけるもの（v）]
const RULES = [
  ['.menu .lbl+.tr', 'h', '.seal'],
  ['.modecard>.tr,.modecard>span,.modecard>small,.setcol>small,.modecard b>.tr', 'v', '.cols>*'],
  ['.slot .who>.tr,.slot .who>small,.slot .who>em', 'v', '.slot', 'canvas,.plus'],
  ['.hero .who>small,.hero .who>em', 'v', '.hero'],
  ['.stagecard .tr,.stagecard span', 'v', '.stagecard', '.sw'],
  ['.screen.v>.bar h1>.tr', 'v', 'h1'],
  ['.srow span,.nowhead span,.rl-heads span,.rl-item .tr,.foe .tr', 'h', null],
  ['.ladder .tr', 'v', 'li', 'span'],
  ['.myrank .tr,.myrank .info>*,.selhead>*:not(b)', 'v', '.hero'],
  ['.dylist .tr', 'v', '.cols>*', 'canvas'],
  ['.me .tr', 'v', '.hero'],
  ['.names small', 'h', 'span'],
  ['.vs-who small', 'v', '.vs-who'],
  ['.ttl-gain>*,.stagename>*', 'h', null],
  ['.chlist small,.chlist>*>span:not(.mid)', 'v', '.chlist>*', 'em'],
  ['.fkface>.tr,.fkmeta', 'v', '.fkface'],
  ['.vseg button', 'seg', '.cols>*'],
  ['.seal:not(.menu .seal),.ghost,.rl-tabs button,.seg button', 'b', null],
];

const px = (v) => parseFloat(v) || 0;
const fsOf = (el) => px(getComputedStyle(el).fontSize);
function pos(el) {   // 画面の左上から（transform を入れない）
  let x = 0, y = 0;
  for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft + (e === el ? 0 : e.clientLeft); y += e.offsetTop + (e === el ? 0 : e.clientTop); }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}
const shown = (el) => el.offsetWidth > 0 || el.offsetHeight > 0;
function setSize(el, s, min) { el.style.fontSize = Math.max(min, Math.floor(s * 10) / 10) + 'px'; return s > min; }

function fitV(el, box, under, min) {
  const cs = getComputedStyle(box);
  for (let k = 0; k < 6; k++) {
    const b = pos(box), p = pos(el);
    let end = b.y + b.h - px(cs.paddingBottom) - px(cs.borderBottomWidth);
    if (under) for (const u of box.querySelectorAll(under)) {
      if (u === el || !shown(u)) continue;
      const q = pos(u);
      if (q.x < p.x + p.w && q.x + q.w > p.x && q.y > p.y) end = Math.min(end, q.y - 3);
    }
    const room = end - Math.max(p.y, b.y), need = Math.max(p.h, el.scrollHeight);
    if (need <= room + 0.5) return;
    if (!setSize(el, fsOf(el) * (room / need) * 0.985, min)) {
      if (Math.max(pos(el).h, el.scrollHeight) > room + 0.5) { el.classList.add('fold'); el.style.maxHeight = Math.floor(room) + 'px'; }
      return;
    }
  }
}
function fitH(el, box, min) {
  const cs = getComputedStyle(box), room = box.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight);
  for (let k = 0; k < 3; k++) {
    const need = Math.max(el.scrollWidth, el.offsetWidth);
    if (need <= room + 0.5 || room <= 0) return;
    if (!setSize(el, fsOf(el) * (room / need) * 0.985, min)) {
      if (Math.max(el.scrollWidth, el.offsetWidth) > room + 0.5) { el.classList.add('fold'); el.style.maxWidth = Math.floor(room) + 'px'; }
      return;
    }
  }
}
// ボタン：横にはみ出す・2行より多い・ならんだボタンの列からあふれるときに小さく
function fitB(el, min) {
  const row = el.parentElement;
  for (let k = 0; k < 14; k++) {
    const cs = getComputedStyle(el), f = px(cs.fontSize), text = el.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom);
    const lines = el.scrollHeight > el.clientHeight + 1 || text > f * 1.15 * 2.5 && !el.matches('.seal') || textLines(el) > 2;
    const rs = getComputedStyle(row);   // 列：transform の入らない offset ではかる（はいってくる動きの途中でも同じ）
    const line = rs.display === 'flex' && rs.flexWrap === 'nowrap' && rs.flexDirection === 'row' && rs.writingMode.startsWith('horizontal');
    const over = el.scrollWidth > el.clientWidth + 1 || (line && [...row.children].reduce((n, c) => n + c.offsetWidth, 0) + px(rs.columnGap) * ([...row.children].filter(shown).length - 1) > row.clientWidth - px(rs.paddingLeft) - px(rs.paddingRight) + 1);
    if (!lines && !over) { if (el.matches('.seal') && f > 14.5 * (min / 11) && textLines(el) === 2) el.style.fontSize = 14.5 * (min / 11) + 'px'; return; }   // 2行のボタンは、筆の帯の中に入る大きさに
    if (f <= min) return;
    const s = Math.max(min, f - 0.75);
    if (over && row.matches('.rl-tabs,.seg')) for (const c of row.children) c.style.fontSize = s + 'px'; else el.style.fontSize = s + 'px';
  }
}
const rg = document.createRange();
function textLines(el) {
  rg.selectNodeContents(el);
  const ys = new Set();
  for (const r of rg.getClientRects()) if (r.width > 1 && r.height > 1) ys.add(Math.round(r.top / 4));
  return ys.size;
}
// 縦の切りかえ（設定）：3つの字を同じ大きさに・列の高さに入るまで
function fitSeg(btn, box, min) {
  const seg = btn.parentElement, cs = getComputedStyle(box);
  if (btn !== seg.firstElementChild) return;
  const list = seg.closest('.two') ? seg.closest('.two').querySelectorAll('.vseg button') : seg.children;
  for (let k = 0; k < 14; k++) {
    const b = pos(box), last = pos(seg.lastElementChild), end = b.y + b.h - px(cs.paddingBottom);
    const f = fsOf(btn);
    if (last.y + last.h <= end + 0.5 || f <= min) return;
    for (const c of list) c.style.fontSize = Math.max(min, f - 0.75) + 'px';
  }
}

// 縦の見出し：訳を同じ行の下に置くと大きい字が小さくなりすぎるとき（低い画面・字の多い見出し）は、訳を左の行に（.side）
function fitHead(h1, u) {
  const sp = h1.querySelector('span'), tr = h1.querySelector('.tr');
  h1.classList.remove('side');
  if (!sp || !tr) return;
  const n = parseFloat(sp.style.getPropertyValue('--n')) || 4, full = (h1.clientHeight - 14 * u) / (n * 1.18 + 0.1);
  if (fsOf(sp) < Math.min(33 * u, full) - 0.5) h1.classList.add('side');
}

function run() {
  const u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 1, min = MIN * u;
  for (const root of document.querySelectorAll('.screen:not([hidden]),.sheet:not([hidden])')) {
    stackTate(root);   // 縦の送りがない端末だけ（ui/tate.js）
    for (const [sel] of RULES) for (const el of root.querySelectorAll(sel)) { el.style.fontSize = ''; if (el.classList.contains('fold')) { el.classList.remove('fold'); el.style.maxHeight = el.style.maxWidth = ''; } }
    for (const h of root.querySelectorAll('.bar h1')) if (root.matches('.v') && shown(h)) fitHead(h, u);
    for (const [sel, how, boxSel, under] of RULES) for (const el of root.querySelectorAll(sel)) {
      if (!shown(el)) continue;
      const box = boxSel ? el.closest(boxSel) : el.parentElement;
      if (!box) continue;
      if (how === 'v') fitV(el, box, under, min);
      else if (how === 'h') fitH(el, box, min);
      else if (how === 'seg') fitSeg(el, box, min);
      else fitB(el, el.closest('.rl-tabs,.seg') ? min : min + u);
    }
  }
}

export function initFit() {
  if (!TL) return;
  let due = false;
  const later = () => { if (due) return; due = true; Promise.resolve().then(() => { due = false; run(); }); };   // 描く前に（字が大きいまま一瞬見えない）
  // 帳面の気の見本など、canvas だけの動きでは走らない（字と出し入れだけを見る）
  // class は、取組のカットイン・名乗り・称号が出るとき（.in）だけ
  new MutationObserver((ms) => { if (ms.some((m) => m.type !== 'attributes' || (m.attributeName === 'class' ? m.target.matches('.vs.in:not(.measure,.out),.stagename.in:not(.out),.ttl-gain.in') : m.target.matches('.screen,.sheet,#result,#fk-reveal,.rl-body,.rl-heads')))) later(); })
    .observe(document.getElementById('app'), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  addEventListener('resize', later);
  try { document.fonts.ready.then(() => { markTate(); later(); }); } catch (e) { /* */ }
}
