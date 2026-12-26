// 広い画面（iPad・パソコン）で、遊ぶ帯（#app）の左右にあまる所の地：墨で染めた和紙。
// コードで描いた SVG のタイルを CSS の変数 --obi に入れる（style.css の body）。スマホでは #app が画面いっぱいなので見えない。
// 見た目だけ（乱数を使ってよい）。形は rand の種で決まるので、毎回同じ。グラデーションと光は使わない。
import { rand } from './ink.js';

const W = 360;   // タイルの1辺（CSS の background-size と同じ数）
const n1 = (v) => v.toFixed(1);

// 和紙のせんい：長いすじ（うすい和紙の色）と、短い墨のすじ、ちりの点。はしをまたぐ物は、となりのタイルにも描いてつなぎ目を消す
function fibers() {
  const r = rand(4126);
  let long = '', ink = '', dots = '';
  for (let i = 0; i < 58; i++) {
    const x = r() * W, y = r() * W, a = r() * Math.PI * 2, len = 26 + r() * 64, bend = (r() - 0.5) * 22;
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
    const cx = x + dx / 2 - Math.sin(a) * bend, cy = y + dy / 2 + Math.cos(a) * bend;
    long += `<path d='M${n1(x)},${n1(y)}Q${n1(cx)},${n1(cy)} ${n1(x + dx)},${n1(y + dy)}' stroke-width='${n1(0.5 + r() * 0.7)}' stroke-opacity='${(0.05 + r() * 0.07).toFixed(3)}'/>`;
  }
  for (let i = 0; i < 30; i++) {
    const x = r() * W, y = r() * W, a = r() * Math.PI * 2, len = 8 + r() * 22;
    ink += `<path d='M${n1(x)},${n1(y)}l${n1(Math.cos(a) * len)},${n1(Math.sin(a) * len)}' stroke-width='${n1(0.6 + r() * 0.9)}' stroke-opacity='${(0.16 + r() * 0.2).toFixed(3)}'/>`;
  }
  for (let i = 0; i < 40; i++) {
    dots += `<circle cx='${n1(r() * W)}' cy='${n1(r() * W)}' r='${n1(0.4 + r() * 0.7)}' fill-opacity='${(0.04 + r() * 0.07).toFixed(3)}'/>`;
  }
  const one = `<g id='f' fill='none' stroke-linecap='round'><g stroke='#EEE9DE'>${long}</g><g stroke='#0d0c0b'>${ink}</g><g fill='#EEE9DE' stroke='none'>${dots}</g></g>`;
  let uses = '';
  for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) if (ox || oy) uses += `<use href='#f' x='${ox}' y='${oy}'/>`;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${W} ${W}' width='${W}' height='${W}'>${one}${uses}</svg>`;
}

export function applyObi() {
  document.documentElement.style.setProperty('--obi', `url("data:image/svg+xml,${encodeURIComponent(fibers())}")`);
}
