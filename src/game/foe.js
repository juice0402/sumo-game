// 巡業・本場所の CPU の相手：形＋四股名・称号・紙・気（見た目は相手の番付で育つ＝data/foelook.js）
import { CPU_SHAPES } from '../data/cpu-shapes.js';
import { SHIKONA, SHIKONA_START, SHIKONA_LINK_WEIGHTS } from '../data/shikona.js';
import { TITLES, TITLE_START, TITLE_RANK } from '../data/titles.js';
import { FUKU_TIERS, WORD_TIER_BY_CAT, WORD_KIWAMI } from '../data/fukubako.js';
import { BANZUKE } from '../data/banzuke.js';
import { PAPER_DEFAULT } from '../data/papers.js';
import { AURA_DEFAULT } from '../data/auras.js';
import { FOE_LOOK } from '../data/foelook.js';
import { wordText, shikonaText } from './names.js';
import { foeRate, rankIdx } from './rating.js';

const TIERS = ['nami', 'jo', 'tokujo', 'kiwami'];
const pick = (list, rng) => list[Math.floor(rng() * list.length)];

// 番付 r で：はじめから持っている物の割合・ふつうの紙と気の割合・段の重み
export function startRate(r) { return Math.max(0, FOE_LOOK.start.at0 - FOE_LOOK.start.perRank * r); }
export function plainRate(kind, r) { const [a, d] = FOE_LOOK.plain[kind]; return Math.max(0, a - d * r); }
export function tierWeights(r) { return TIERS.map((t) => Math.max(0, FOE_LOOK.tier[t][0] + FOE_LOOK.tier[t][1] * r)); }
function pickTier(rng, r) {
  const w = tierWeights(r);
  let x = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < TIERS.length; i++) { x -= w[i]; if (x < 0) return TIERS[i]; }
  return 'nami';
}

// 語と称号を「はじめから」と段ごとに分けておく
function group(list, tierOf) {
  const g = { start: [], nami: [], jo: [], tokujo: [], kiwami: [] };
  for (const x of list) { const t = tierOf(x); if (g[t]) g[t].push(x.id); }
  return g;
}
const wordTier = (w) => (SHIKONA_START.includes(w.id) ? 'start' : WORD_KIWAMI.includes(w.id) ? 'kiwami' : WORD_TIER_BY_CAT[w.cat]);
const KAMI = group(SHIKONA.kami, wordTier), SHIMO = group(SHIKONA.shimo, wordTier);
const titleTier = (t) => {
  if (t.id === TITLE_START) return 'start';
  for (const tier of TIERS) if (FUKU_TIERS.title[tier] && FUKU_TIERS.title[tier].includes(t.id)) return tier;
  return FOE_LOOK.rankTitleTier[t.id] || 'nami';   // 実績の称号はふつう
};
const TITLE_G = group(TITLES, titleTier);
const RANK_AT = {};   // 番付で手に入る称号 → その番付の順
for (const id in TITLE_RANK) RANK_AT[id] = BANZUKE.findIndex((b) => b.id === TITLE_RANK[id]);

// はじめから持っている物（割合 startRate）か、段をくじで決めてその段から
function pickId(g, r, rng, ok = () => true) {
  if (rng() < startRate(r) && g.start.length) return pick(g.start, rng);
  let list = g[pickTier(rng, r)].filter(ok);
  if (!list.length) list = g.nami.filter(ok);
  return pick(list, rng);
}
function pickLink(rng) {
  let total = 0;
  for (const id in SHIKONA_LINK_WEIGHTS) total += SHIKONA_LINK_WEIGHTS[id];
  let x = rng() * total;
  for (const id in SHIKONA_LINK_WEIGHTS) { x -= SHIKONA_LINK_WEIGHTS[id]; if (x < 0) return id; }
  return 't_no';
}
export function foeShikona(rng, r) {
  const k = pickId(KAMI, r, rng);
  let s = pickId(SHIMO, r, rng);
  for (let i = 0; i < 6 && wordText(s) === wordText(k); i++) s = pickId(SHIMO, r, rng);   // 同じ字をくり返さない
  return [k, pickLink(rng), s];
}
export function foeTitle(rng, r) { return pickId(TITLE_G, r, rng, (id) => !(id in RANK_AT) || RANK_AT[id] <= r); }
function cosmetic(kind, plain, r, rng) {
  if (rng() < plainRate(kind, r)) return plain;
  return pick(FUKU_TIERS[kind][pickTier(rng, r)], rng);
}

// shapes：形の顔ぶれ（ゲームは CPU の5つ・サーバーは server/src/cpu-pool.js からレートに合う物）。avoid：自分の四股名（同じ名前にしない）
export function makeFoe(rng, myRate, shapes = CPU_SHAPES, avoid = null) {
  const s = shapes[Math.floor(rng() * shapes.length)];
  const rate = foeRate(myRate, rng), r = rankIdx(rate);
  let shikona = foeShikona(rng, r);
  for (let i = 0; i < 6 && avoid && shikonaText(shikona) === shikonaText(avoid); i++) shikona = foeShikona(rng, r);
  return { id: s.id, pts: s.pts, shikona, title: foeTitle(rng, r), rate,
    paper: cosmetic('paper', PAPER_DEFAULT, r, rng), aura: cosmetic('aura', AURA_DEFAULT, r, rng) };
}
