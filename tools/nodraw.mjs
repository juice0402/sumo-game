// 引き分けなしの確かめ（11/29）：巡業の12の土俵 × CPU 5体＋ランダムの形の総当たり × シード × 左右。最長の時間・15秒より長い・取り直し・優勢・引き分けを数える
// 使い方：node tools/nodraw.mjs [ランダムの形の数 10] [シード 3]
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
const R = '../src';
const { setRapier, runBout } = await import(`${R}/sim/battle.js`);
const { CPU_SHAPES } = await import(`${R}/data/cpu-shapes.js`);
const { randomShape } = await import(`${R}/geom/random.js`);
const { STAGES, JUNGYO } = await import(`${R}/data/stages.js`);
await RAPIER.init(); setRapier(RAPIER);
const nRand = +(process.argv[2] || 10), seeds = +(process.argv[3] || 3);
const shapes = CPU_SHAPES.map((s) => s.pts);
for (let i = 0; i < nRand; i++) { const p = randomShape(2000 + i); if (p) shapes.push(p); }
const all = { n: 0, over15: 0, retake: 0, yusei: 0, draw: 0, max: 0 };
for (const id of JUNGYO.pool) {
  const st = { n: 0, over15: 0, retake: 0, yusei: 0, draw: 0, max: 0, sum: 0, mirror: 0 };
  const t0 = Date.now();
  for (let i = 0; i < shapes.length; i++) for (let j = 0; j < shapes.length; j++) for (let s = 1; s <= seeds; s++) {
    const r = runBout({ a: shapes[i], b: shapes[j], seed: s * 7919 + i * 31 + j, phys: STAGES[id].phys });
    st.n++; st.sum += r.time;
    if (!r.winner) st.draw++;
    if (r.kind === 'yusei') { st.yusei++; if (i === j) st.mirror++; }
    if (r.retakes.length) st.retake++;
    if (r.time > 15) st.over15++;
    if (r.time > st.max) st.max = r.time;
  }
  for (const k of ['n', 'over15', 'retake', 'yusei', 'draw']) all[k] += st[k];
  all.max = Math.max(all.max, st.max);
  console.log(`${STAGES[id].name.padEnd(8, '　')} ${st.n}番 平均${(st.sum / st.n).toFixed(1)}秒 最長${st.max.toFixed(1)}秒 15秒より長い${st.over15} 取り直し${st.retake} 優勢${st.yusei}（同じ形どうし${st.mirror}） 引分${st.draw}（${((Date.now() - t0) / 1000).toFixed(0)}s）`);
}
console.log(`ぜんぶ ${all.n}番 最長${all.max.toFixed(1)}秒 15秒より長い${all.over15} 取り直し${all.retake} 優勢${all.yusei} 引分${all.draw}`);
