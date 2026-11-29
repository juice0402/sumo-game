// サーバーの CPU の相手の顔ぶれを作る（11/29・しょーくん「ランダムで作った CPU が即負けする・もう少しまともなの」）。
// 候補（ランダムな形・CPU の5つの形を少しくずした形・左右反転）を、CPU の5つの形と標準の土俵で取らせて強さを測り、
// すぐ負ける形を外して、弱め〜強めがそろうように選ぶ → server/src/cpu-pool.js に書く（自動で作るファイル）。
// 物理を変えたら（CONFIG_VERSION を上げたら）作りなおす：node tools/cpu-pool.mjs [--write]
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { writeFileSync } from 'node:fs';
import { setRapier, runBout } from '../src/sim/battle.js';
import { CPU_SHAPES } from '../src/data/cpu-shapes.js';
import { STAGES, HONBASHO_STAGE } from '../src/data/stages.js';
import { PAPER, CONFIG_VERSION } from '../src/data/config.js';
import { randomShape } from '../src/geom/random.js';
import { checkShape } from '../src/geom/check.js';
import { cleanPolygon, orientPositive } from '../src/geom/poly.js';
import { makeRng } from '../src/sim/rng.js';

await RAPIER.init();
setRapier(RAPIER);
const WRITE = process.argv.includes('--write');
const phys = Object.assign({ drive: 'hop' }, STAGES[HONBASHO_STAGE].phys);
const SEEDS = [1, 2, 3];
const INSTANT = 1.5;   // この秒より早い負けは「すぐ負け」

const norm = (pts) => { const p = orientPositive(cleanPolygon(pts.map(([x, y]) => [Math.max(0, Math.min(PAPER.w, Math.round(x))), Math.max(0, Math.min(PAPER.h, Math.round(y)))]))); return p.length >= 3 && checkShape(p).ok ? p : null; };

// 候補
const cands = [];
const seen = new Set();
const add = (from, pts) => { if (!pts) return; const k = JSON.stringify(pts); if (seen.has(k)) return; seen.add(k); cands.push({ from, pts }); };
for (let s = 7000; s < 7300; s++) add('rand' + s, randomShape(s));
for (const b of CPU_SHAPES) {
  add('mirror-' + b.id, norm(b.pts.map(([x, y]) => [PAPER.w - x, y])));
  const rng = makeRng(0xc0ffee ^ b.id.length * 7919);
  for (let i = 0; i < 40; i++) {
    const j = 4 + rng() * 14;
    add(`mut-${b.id}-${i}`, norm(b.pts.map(([x, y]) => [x + (rng() * 2 - 1) * j, y + (rng() * 2 - 1) * j])));
  }
}
console.log(`候補 ${cands.length}`);

// 強さ：CPU の5つの形と、左右とシードを入れかえて30番
function measure(pts) {
  let win = 0, instant = 0, n = 0, t = 0;
  for (const b of CPU_SHAPES) for (const seed of SEEDS) {
    const r1 = runBout({ a: pts, b: b.pts, seed, phys });
    const r2 = runBout({ a: b.pts, b: pts, seed: seed + 100, phys });
    for (const [r, me] of [[r1, 'a'], [r2, 'b']]) {
      n++; t += r.time;
      if (r.winner === me) win++; else if (r.time < INSTANT) instant++;
    }
  }
  return { str: win / n, instant, avg: t / n };
}
const t0 = Date.now();
for (const c of cands) Object.assign(c, measure(c.pts));
console.log(`測った（${((Date.now() - t0) / 1000).toFixed(0)}秒）`);

// えらぶ：すぐ負けが30番で2つまで・強さ0.25以上。強さの帯ごとに5つまで（帯の中は強さがばらけるように）
const ok = cands.filter((c) => c.instant <= 2 && c.str >= 0.25).sort((a, b) => a.str - b.str);
const bands = [[0.25, 0.35], [0.35, 0.45], [0.45, 0.55], [0.55, 0.65], [0.65, 1.01]];
const picked = [];
for (const [lo, hi] of bands) {
  const inBand = ok.filter((c) => c.str >= lo && c.str < hi);
  const k = Math.min(5, inBand.length);
  for (let i = 0; i < k; i++) picked.push(inBand[Math.floor((i + 0.5) * inBand.length / k)]);
}
// CPU の5つの形も、同じ決まりを通る物だけ入れる（フック・くさびはすぐ負けが多いので外れる）
const base = CPU_SHAPES.map((b) => Object.assign({ from: b.id, pts: b.pts }, measure(b.pts))).filter((c) => c.instant <= 2 && c.str >= 0.25);
const pool = [...base, ...picked].sort((a, b) => a.str - b.str);
const all = cands.length, weak = cands.filter((c) => c.str < 0.25 || c.instant > 2).length;
console.log(`のこす ${pool.length}（すぐ負け・弱すぎて外した ${weak}/${all}）`);
for (const [lo, hi] of bands) console.log(`  強さ ${lo}〜${Math.min(hi, 1)}：${pool.filter((c) => c.str >= lo && c.str < hi).length}`);
for (const c of pool) console.log(`    ${c.from.padEnd(14)} 強さ ${c.str.toFixed(2)} すぐ負け ${c.instant} 平均 ${c.avg.toFixed(1)}秒`);
console.log(`  いちばん弱い ${pool[0].str.toFixed(2)}・いちばん強い ${pool[pool.length - 1].str.toFixed(2)}`);

if (WRITE) {
  const rows = pool.map((c, i) => `  { id: 'c${String(i + 1).padStart(2, '0')}', str: ${c.str.toFixed(3)}, from: '${c.from}', pts: ${JSON.stringify(c.pts)} },`).join('\n');
  writeFileSync(new URL('../server/src/cpu-pool.js', import.meta.url),
    `// 自動で作るファイル（tools/cpu-pool.mjs --write・手で直さない）。設定 v${CONFIG_VERSION} の物理で測った CPU の相手の顔ぶれ。\n` +
    `// str＝CPU の5つの形と標準の土俵で30番取らせた勝ちの割合（弱い順）。すぐ負ける形は入れない。\n` +
    `export const CPU_POOL_VER = ${CONFIG_VERSION};\nexport const CPU_POOL = [\n${rows}\n];\n`);
  console.log('server/src/cpu-pool.js を書いた');
}
