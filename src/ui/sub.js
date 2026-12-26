// 小さい訳（多言語の案 A・12/26）：大きい筆文字は日本語のまま、そばに小さい訳（四股名はローマ字の読み）をそえる。
// 日本語のときは何も作らない（addSub は null・字の数え方も今までどおり）。見た目は style.css のいちばん下の「ほかの言語」
import { t, tj, curLang, keyOf } from '../i18n/index.js';
import { T } from '../data/text.js';
import { shikonaIds, shikonaRomaji } from '../game/names.js';

export const TL = curLang() !== 'ja';

// ひとことどうしのつなぎ：日本語は全角の空き・ほかの言語は「 · 」（空白だけだと1つの文に見える）
export const SEP = TL ? T.dot : T.gap;

// 字の長さ（1＝日本語の1字）。日本語のときは字の数。ほかの言語のラテン文字は、縦の列で横倒しになるので幅で数える
const wide = (c) => (c.codePointAt(0) >= 0x1100 ? 1 : /[\s.,:;'’|!·iljtfr()]/.test(c) ? 0.36 : /[A-ZÄÖÜÀÁÉÍmw%]/.test(c) ? 0.78 : 0.58);
export const textLen = TL ? (s) => Array.from(s).reduce((n, c) => n + wide(c), 0) : (s) => Array.from(s).length;

// el のすぐ後ろ（where='in' なら中のいちばん後ろ）に小さい訳を。もう1回よぶと入れかわる・text が空なら外す。
// 訳が大きい字とまったく同じとき（中国語の「福箱」など）は、2つならべない（部屋のメニューは5つの列をそろえるため、keep＝場所だけのこして見せない）
export function addSub(el, text, where = 'after', keep = false) {
  if (!TL) return null;
  if (el._tr) { el._tr.remove(); el._tr = null; }
  if (!text || (text === el.textContent && !keep)) return null;
  const s = document.createElement('small');
  s.className = text === el.textContent ? 'tr same' : 'tr';
  s.textContent = text;
  if (where === 'in') el.appendChild(s); else el.after(s);
  el._tr = s;
  return s;
}
// 大きい筆の字は日本語（tj）・小さい訳は t
export const subOf = (key, vars) => (TL ? t(key, vars) : '');

// 画面に出す名前 → { big（大きく出す字）, sub（小さくそえる字）, say（文の中の字）}。
// 四股名＝漢字＋ローマ字（文の中はローマ字だけ）・CPU の形と「あなた」＝日本語＋訳
const memo = new Map();
export function nameParts(name) {
  if (!TL) return { big: name, sub: '', say: name };
  if (memo.has(name)) return memo.get(name);
  const ids = shikonaIds(name), k = ids ? null : keyOf('cpu.', name) || (keyOf('you', name) === 'you' ? 'you' : null);
  const r = ids ? { big: name, sub: shikonaRomaji(ids), say: shikonaRomaji(ids) } : k ? { big: tj(k), sub: t(k), say: t(k) } : { big: name, sub: '', say: name };
  memo.set(name, r);
  return r;
}
// 称号（prefix 'title.'）・番付（'rank.'）の字 → [日本語, 訳]。日本語のときは [字, '']
export function pairOf(prefix, text) {
  const k = TL ? keyOf(prefix, text) : null;
  return k ? [tj(k), t(k) === tj(k) ? '' : t(k)] : [text, ''];
}
// 小さい字の中で「日本語 訳」と並べる（取組の上の名前・カットイン）
const pairs = (prefix, text) => pairOf(prefix, text).filter(Boolean);
// el の中に「日本語 訳 · 日本語 訳」。1つずつ bdi.np でつつむ（せまくて折るとき、日本語の途中でなく、日本語と訳の間で折る）。list＝[[prefix, 字], …]
export function putPairs(el, list) {
  const ps = list.filter(([, x]) => x).map(([p, x]) => pairs(p, x));
  if (!TL) { el.textContent = ps.map((p) => p.join(' ')).join(SEP); return; }
  el.textContent = '';
  ps.forEach((p, i) => p.forEach((x, k) => {
    if (i || k) el.append(k ? ' ' : '\u00a0· ');
    const s = document.createElement('bdi');
    s.className = 'np';
    s.textContent = x;
    el.append(s);
  }));
}
