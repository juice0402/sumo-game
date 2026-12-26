// 縦の送りがない端末（多言語・12/26 debug-64 #1）：韓国語・中国語は端末の字を使うので、端末によっては「縦書きの送りがほぼ0」の字
// （Linux の WenQuanYi Zen Hei など）がえらばれ、縦書きの訳と説明が1字ぶんに重なる。
// 字が読みこまれたあとに同じ縦書きで2字の送りをはかり、字の半分より小さければ html に .tsumi をつける。
// .tsumi のときだけ、端末の字で書く縦の字を1字ずつ「幅が1字ぶんの横書き」の箱（bdi.tsu）にして下へ積む（見た目は style.css）。
// ローマ字の読みと数字は横倒しのまま（横の送りを使うので重ならない）。大きい筆文字（同梱の字）にはさわらない
import { curLang } from '../i18n/index.js';

const root = () => document.documentElement;

// 2字の箱（getBoundingClientRect の形）と字の大きさから：縦の送りがないか。はかれないとき（字の幅が 0・数でない）は「ふつうの端末」
export function noAdvance(a, b, size) {
  if (!a || !b || !(size > 0) || !(a.width > 0) || !(b.width > 0)) return false;
  const step = Math.abs(b.top - a.top);
  return Number.isFinite(step) && step < size / 2;
}

const SAMPLE = { ko: '\ud55c\uae00', zh: '\u4e2d\u6587' };   // はかる2字（ハングル・漢字。端末の字なので、字の点検に入らないように番号で）
export function markTate() {
  if (!/^(ko|zh)/.test(curLang())) return false;
  const size = 40, el = document.createElement('span'), rg = document.createRange();
  el.textContent = SAMPLE[curLang().slice(0, 2)];
  el.style.cssText = `position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;writing-mode:vertical-rl;white-space:nowrap;letter-spacing:0;font:500 ${size}px/1.3 var(--go)`;
  document.body.appendChild(el);
  const at = (i) => { rg.setStart(el.firstChild, i); rg.setEnd(el.firstChild, i + 1); return rg.getBoundingClientRect(); };
  const bad = noAdvance(at(0), at(1), size);
  el.remove();
  root().classList.toggle('tsumi', bad);
  return bad;
}

// 積む字：縦書きで立つ字（漢字・かな・ハングル・全角の記号・全角の空き）。ラテン文字・数字・「·」・半角の空白はそのまま
const STAND = /[\u00d7\u1100-\u11ff\u2460-\u24ff\u25a0-\u27bf\u2e80-\u2fff\u3000-\ud7ff\uf900-\ufaff\ufe10-\ufe6f\uff01-\uffef]|[\ud840-\ud8bf][\udc00-\udfff]/u;
// text → [[字, 積むか], …]（積まない字はまとめて1つ）
export function tateParts(text) {
  const out = [];
  for (const c of text) {
    const on = STAND.test(c), last = out[out.length - 1];
    if (!on && last && !last[1]) last[0] += c; else out.push([c, on]);
  }
  return out;
}

// top の中の、縦書きで端末の字の所を積む。しるしがなければ何もしない・もう積んである字はとばす
export function stackTate(top) {
  if (!root().classList.contains('tsumi')) return;
  const w = document.createTreeWalker(top, NodeFilter.SHOW_TEXT), list = [];
  while (w.nextNode()) {
    const n = w.currentNode, el = n.parentElement;
    if (!STAND.test(n.data) || el.matches('.tsu,script,style')) continue;
    const cs = getComputedStyle(el);
    if (cs.writingMode.startsWith('vertical') && !/^["']?Yuji/.test(cs.fontFamily)) list.push([n, cs]);
  }
  // 字送り（letter-spacing）は箱と箱の間にはつかないので、箱の下にあける
  for (const [n, gap] of list.map(([x, cs]) => [x, (parseFloat(cs.letterSpacing) || 0) / parseFloat(cs.fontSize)])) {
    const f = document.createDocumentFragment();
    for (const [s, on] of tateParts(n.data)) {
      if (!on) { f.append(s); continue; }
      const b = document.createElement('bdi');
      b.className = 'tsu';
      b.textContent = s;
      if (gap > 0) b.style.marginBottom = gap.toFixed(3) + 'em';
      f.append(b);
    }
    n.replaceWith(f);
  }
}
