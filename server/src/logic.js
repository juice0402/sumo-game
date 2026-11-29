// サーバーの中身のうち、Worker にたよらない所（node の tools/test.mjs と server/test からも読む）。
// 勝敗はゲームと同じコード（src/sim・src/geom・src/data）で決める。物理にさわる数字はここに書かない。
import { CONFIG_VERSION, PAPER } from '../../src/data/config.js';
import { STAGES, HONBASHO_STAGE } from '../../src/data/stages.js';
import { PAPERS } from '../../src/data/papers.js';
import { AURAS } from '../../src/data/auras.js';
import { checkShape } from '../../src/geom/check.js';
import { validShikona, validTitle, shikonaText } from '../../src/game/names.js';
import { eloDelta } from '../../src/game/rating.js';
import { stagesOf, slotIndex } from '../../src/game/jungyo.js';
import { stageSig } from '../../src/game/log.js';
import { makeFoe } from '../../src/game/foe.js';
import { makeRng } from '../../src/sim/rng.js';
import { CPU_POOL } from './cpu-pool.js';

export const VER = CONFIG_VERSION;
export { stageSig, shikonaText };

// 決まりの数字（11/29 作戦会議と司令塔の軽量化）
export const LIMIT = {
  boutGap: 6,                 // 1つの部屋から取組は6秒に1回まで
  boutsPerDay: 600,           // 1日600番まで
  roomsPerIpDay: 20,          // 部屋を作るのは1つの IP から1日20まで
  saveMax: 32768,             // 預ける保存（gzip）は32KBまで
  saveGap: 300,               // 預けるのは5分に1回まで
  keepBouts: 90 * 86400,      // 取組は90日
  keepMismatch: 30 * 86400,   // ずれの知らせは30日
  recentFoes: 5,              // 最近の5番の相手は出さない
  stageGrace: 10 * 60,        // 巡業の枠が変わっても10分はその土俵で取れる（要件 8）
  reportHide: 1,              // 通報が1つでもあった人の形は、すぐみんなに出さない（11/29 しょーくん・App Store の24時間の対応を人の手なしで）。管理ページの「もどす」まで
  transferPerIpDay: 30,       // 引き継ぎコードをためせるのは1つの IP から1日30回まで
  d1Warn: 3 * 1024 ** 3,      // 管理ページで目立たせる D1 の大きさ（3GB・料金の中は5GB）
};
// 相手をさがすレートの幅（だんだん広げる・Infinity＝だれでも）
export const RANGES = { honbasho: [120, 250, 500], jungyo: [500, Infinity] };

// 形の点 ⇄ Int16 のバイト列（x,y の順・リトルエンディアン）
export function packPts(pts) {
  const b = new Uint8Array(pts.length * 4), v = new DataView(b.buffer);
  pts.forEach((p, i) => { v.setInt16(i * 4, p[0], true); v.setInt16(i * 4 + 2, p[1], true); });
  return b;
}
export function unpackPts(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = [];
  for (let i = 0; i + 3 < b.byteLength; i += 4) out.push([v.getInt16(i, true), v.getInt16(i + 2, true)]);
  return out;
}
export async function hashBytes(bytes, n) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).slice(0, n);
}
export const shapeHash = (packed) => hashBytes(packed, 12);

// 送られてきた形が、そもそも点の並びとして正しいか（点検 checkShape の前に）
export function okPts(p) {
  return Array.isArray(p) && p.length >= 3 && p.length <= 200 && p.every((q) => Array.isArray(q) && q.length === 2 &&
    Number.isInteger(q[0]) && Number.isInteger(q[1]) && q[0] >= -20 && q[0] <= PAPER.w + 20 && q[1] >= -20 && q[1] <= PAPER.h + 20);
}

// 力士（{ pts, name:[上・つなぎ・下], title, paper, aura }）の点検：だめなら理由、よければ null
export function checkRikishi(r) {
  if (!r || typeof r !== 'object' || !okPts(r.pts)) return 'pts';
  if (!checkShape(r.pts).ok) return 'shape';
  if (!validShikona(r.name)) return 'name';
  if (!validTitle(r.title)) return 'title';
  if (!PAPERS[r.paper]) return 'paper';
  if (!AURAS[r.aura]) return 'aura';
  return null;
}
export const nameStr = (ids) => ids.join(',');
export const nameIds = (s) => String(s).split(',');

// 土俵：本場所は標準だけ。巡業は、いま開催中の2つ（枠が変わったすぐあとは前の枠の土俵も）
export function stageOk(mode, stage, nowSec) {
  if (mode === 'honbasho') return stage === HONBASHO_STAGE;
  if (mode !== 'jungyo' || !STAGES[stage]) return false;
  const i = slotIndex(nowSec * 1000);
  if (stagesOf(i).includes(stage)) return true;
  return slotIndex((nowSec - LIMIT.stageGrace) * 1000) === i - 1 && stagesOf(i - 1).includes(stage);
}

// createBout・runBout にわたす物（ゲームの ui/bout.js と同じ形・動かし方はいつも「ぴょこぴょこ」）
export function fightOpts(a, b, seed, stage) {
  return { a, b, seed: seed >>> 0, phys: Object.assign({ drive: 'hop' }, STAGES[stage].phys) };
}

// CPU の相手（11/29 作り直し・しょーくん「ランダムで作った CPU が即負けする」）：tools/cpu-pool.mjs が物理で強さを測って
// すぐ負ける形を外した顔ぶれ（server/src/cpu-pool.js）。番付が上がるほど強い形が出やすい。人の相手と同じ形で返す（CPU の印なし）
export const CPU_PICK = { base: 0.40, perRate: 0.05 / 100, min: 0.30, max: 0.85, near: 6 };   // レート1500で強さ0.40・100ごとに+0.05・近い6つからくじ
export function cpuPool() { return CPU_POOL; }
export function cpuTarget(myRate) {
  return Math.max(CPU_PICK.min, Math.min(CPU_PICK.max, CPU_PICK.base + (myRate - 1500) * CPU_PICK.perRate));
}
// avoid：取る人の四股名（CPU を同じ名前にしない）。見た目は相手の番付で育つ（src/data/foelook.js）
export function cpuFoe(seed, myRate, avoid = null) {
  const rng = makeRng(((seed ^ 0x9e3779b9) >>> 0) || 1);
  const t = cpuTarget(myRate);
  const near = CPU_POOL.slice().sort((a, b) => Math.abs(a.str - t) - Math.abs(b.str - t) || a.str - b.str).slice(0, CPU_PICK.near);
  const f = makeFoe(rng, myRate, near, avoid);
  return { pts: f.pts, name: f.shikona, title: f.title, paper: f.paper, aura: f.aura, rate: f.rate };
}

export function rateAfter(me, foe, win) { return me + eloDelta(me, foe, win ? 1 : 0); }
export function jstDay(sec) { return Math.floor((sec + 9 * 3600) / 86400); }

// base64url（合鍵・コード）
export function b64u(bytes) {
  let s = '';
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(s) {
  const t = atob(String(s).replace(/-/g, '+').replace(/_/g, '/'));
  const b = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
  return b;
}

// 引き継ぎコード（#34）：まぎらわしい字（0 O 1 I L）を使わない31字から12字・XXXX-XXXX-XXXX
export const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function makeCode(rand = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  let out = '';
  while (out.length < 12) {
    for (const b of rand(16)) {
      if (b >= 248) continue;   // 31 × 8 ＝ 248：かたよりが出ないように
      out += CODE_CHARS[b % 31];
      if (out.length === 12) break;
    }
  }
  return out;
}
export const showCode = (c) => `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}`;
// 入力のゆれをなおす（小文字・ハイフン・空白・まちがえやすい字）。だめなら null
export function normCode(s) {
  const c = String(s || '').toUpperCase().replace(/[\s\-ー－]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{12}$/.test(c) ? c : null;
}
export const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export function unhex(s) {
  if (!/^([0-9a-f]{2}){1,32}$/.test(String(s))) return null;
  return Uint8Array.from(String(s).match(/../g), (x) => parseInt(x, 16));
}
