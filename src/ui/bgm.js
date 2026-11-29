// BGM（11/30・しょーくん「①ホーム・選択 ②取組 ③力士を切り取る ④福箱」）。曲の一覧と大きさは data/bgm.js。
// 効果音と同じ Web Audio（ui/sound.js の ctx）で、曲だけの音量（設定の「曲」）を通す。曲は使うときに1曲ずつ読む
// （window.SUMO_BGM = { "<名前>": "assets/<名前>.<印>.mp3" }・app.js が SUMO_ASSETS.bgm から入れる）。
// つなぎ目のないループ版（koe-irai の loop.py）を loopEnd＝samples÷44100 でくり返す。mp3 の頭のすき間（LAME の 1105 サンプル・
// デコーダーが取らないとき＝Safari など）は、デコードした長さがループより長いときだけ飛ばす。画面がかくれたら ctx ごと止まる（sound.js）。
import { BGM, SCENE_OF, BGM_FADE } from '../data/bgm.js';
import { audioCtx, onAudio } from './sound.js';

const KEEP = 2;           // デコードした曲を持っておく数（1曲 1分で 20MB ほど・古いものから捨てる。いまの曲と、先に読んだ次の取組の曲）
let out = null;           // 曲の音量（設定の「曲」）
let level = 1;
const bufs = new Map();   // 名前 → { b, head }（新しく使った順）
const loading = {};
let want = null;          // いま流したい場面（'heya' など・null は止める）
let cur = null;           // { scene, name, src, g, t0, head, len, base }
const pos = {};           // 場面ごとの、止めたときのループの中の位置（もどったら続きから）
const recent = [];        // 取組と福箱：すぐ前に流した曲はさける
let next = { tori: null, fuku: null };   // 次に流す曲（先に読んでおく）
let duckK = 1;            // duck でおさえた倍率（曲がまだ読みこみ中でも、鳴りはじめにかける）

function bus() {
  const ctx = audioCtx();
  if (!ctx) return null;
  if (!out) { out = ctx.createGain(); out.gain.value = level; out.connect(ctx.destination); }
  return ctx;
}

// 設定の「曲」（0＝鳴らさない）
export function setMusicVolume(v) {
  level = v > 0 ? Math.min(1, v) : 0;
  try { if (out) out.gain.value = level; } catch (e) { /* 何もしない */ }
  if (level === 0) stopNow(0.2);
  else if (want && !cur) play(want);
}

function decode(ctx, buf) {
  return new Promise((ok, ng) => { const p = ctx.decodeAudioData(buf, ok, ng); if (p && p.then) p.then(ok, ng); });
}
// mp3 の頭のすき間（秒）。Chrome などはデコードで取ってくれる（長さ＝ループの長さ）。取らないデコーダーは頭に LAME の
// 1105 サンプル（44.1kHz）と、おしりに少しの無音が残る → 長さがループより長ければ、頭の 1105 サンプルを飛ばす
const LAME_DELAY = 1105 / 44100;
function headOf(b, samples) {
  const extra = b.duration - samples / 44100;
  return extra > 0.02 ? Math.min(extra, LAME_DELAY) : 0;
}
function load(t) {
  const name = t.name;
  const ctx = bus();
  if (!ctx || !window.SUMO_BGM || !window.SUMO_BGM[name]) return Promise.resolve(null);
  if (bufs.has(name)) { const v = bufs.get(name); bufs.delete(name); bufs.set(name, v); return Promise.resolve(v); }
  if (loading[name]) return loading[name];
  loading[name] = fetch(window.SUMO_BGM[name]).then((r) => r.arrayBuffer()).then((a) => decode(ctx, a)).then((b) => {
    const v = { b, head: headOf(b, t.samples) };
    bufs.set(name, v);
    for (const k of bufs.keys()) { if (bufs.size <= KEEP) break; if (!cur || k !== cur.name) bufs.delete(k); }
    return v;
  }).catch(() => null).finally(() => { delete loading[name]; });
  return loading[name];
}

// その場面の曲をえらぶ：部屋・勝負前・力士は日ごとに2本を交代、取組と福箱は毎回ランダム（すぐ前の曲はさける）
function pick(scene) {
  const list = BGM[scene] ? BGM[scene].tracks : [];
  if (!list.length) return null;
  if (!BGM[scene].shuffle) { const day = Math.floor(Date.now() / 864e5); return list[day % list.length]; }
  if (next[scene]) { const n = next[scene]; next[scene] = null; return n; }
  const pool = list.filter((t) => !recent.includes(t.name));
  const t = (pool.length ? pool : list)[Math.floor(Math.random() * (pool.length || list.length))];
  return t;
}
function remember(t) {
  recent.push(t.name);
  while (recent.length > 4) recent.shift();
}

function stopNow(sec) {
  if (!cur) return;
  const ctx = audioCtx(), c = cur;
  cur = null;
  try {
    if (ctx && c.len > 0) pos[c.scene] = ((ctx.currentTime - c.t0) % c.len + c.len) % c.len;
    const p = c.g.gain, now = ctx.currentTime;
    p.cancelScheduledValues(now); p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(0, now + Math.max(0.02, sec));
    c.src.stop(now + Math.max(0.02, sec) + 0.05);
  } catch (e) { /* 何もしない */ }
}

function startTrack(scene, t, v, fadeIn) {
  const ctx = bus();
  if (!ctx || !v) return;
  const b = v.b, len = Math.min(b.duration - v.head, t.samples / 44100);
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.loop = true;
  src.loopStart = v.head;
  src.loopEnd = v.head + len;
  const g = ctx.createGain();
  const base = t.gain * BGM[scene].vol;
  const k = duckK;
  g.gain.value = 0;
  src.connect(g); g.connect(out);
  const off = BGM[scene].shuffle ? 0 : (pos[scene] || 0);
  src.start(0, v.head + Math.min(off, len - 0.05));
  const now = ctx.currentTime;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(base * k, now + Math.max(0.02, fadeIn));
  cur = { scene, name: t.name, src, g, t0: now - off, head: v.head, len, base };
}

// 場面の曲にする（同じ場面なら何もしない）。fadeIn は秒。wait（秒）：まだデコードしていない曲は、画面の札が入る動きが
// 終わってから読む（1分の曲のデコードは、遅い端末で 60ms ほど手が止まる＝「しししシュッ」がカクッとしないように・11/30 軽さ）
let waitTimer = 0, preTimer = 0;
export function play(scene, fadeIn, wait) {
  want = scene;
  clearTimeout(waitTimer);
  if (!scene) { stopNow(BGM_FADE.out); return; }
  if (cur && cur.scene === scene) return;
  duckK = 1;
  if (level === 0 || !bus()) return;
  const t = pick(scene);
  if (!t) return;
  stopNow(BGM_FADE.out);
  const go = () => load(t).then((v) => {
    if (want !== scene || (cur && cur.scene === scene)) return;   // 読んでいるあいだに場面が変わった
    if (BGM[scene].shuffle) remember(t);
    startTrack(scene, t, v, fadeIn === undefined ? BGM_FADE.in : fadeIn);
    if (scene === 'mae') { clearTimeout(preTimer); preTimer = setTimeout(() => prefetch('tori'), BGM_FADE.prefetch * 1000); }   // 勝負の前の画面のうちに、次の取組の曲を読んでおく（曲が鳴りはじめて少したってから）
  });
  if (wait > 0 && !bufs.has(t.name)) waitTimer = setTimeout(go, wait * 1000); else go();
}

// 次の取組（福箱）の曲を先にえらんで読む
export function prefetch(scene) {
  if (!BGM[scene] || !BGM[scene].shuffle || level === 0) return;
  if (!next[scene]) {
    const pool = BGM[scene].tracks.filter((t) => !recent.includes(t.name));
    const list = pool.length ? pool : BGM[scene].tracks;
    next[scene] = list[Math.floor(Math.random() * list.length)];
  }
  load(next[scene]);
}

// 曲を止める（取組の結果が出たら・sec 秒でしずかに）。次の画面の show でまた流れる
export function fadeOut(sec) { want = null; stopNow(sec); }

// いまの曲の大きさを、もとの k 倍へ sec 秒で（取組のはじまりで勝負前の曲をおさえる・決着で取組の曲をおさえる）
export function duck(k, sec) {
  duckK = k;
  const ctx = audioCtx();
  if (!cur || !ctx) return;
  try {
    const p = cur.g.gain, now = ctx.currentTime;
    p.cancelScheduledValues(now); p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(cur.base * k, now + Math.max(0.02, sec));
  } catch (e) { /* 何もしない */ }
}

// 画面の id から場面へ（app.js の show が呼ぶ）。取組の画面（s-bout）は bout.js が自分で決める
export function forScreen(id) {
  if (!(id in SCENE_OF)) return;
  play(SCENE_OF[id], undefined, BGM_FADE.wait);
}

// 音が使えるようになったら（はじめのタップ）、流したかった場面を流す
onAudio(() => { if (want && !cur) { const w = want; want = null; play(w, undefined, BGM_FADE.wait); } });   // はじめのタップ＝部屋へ入る動きのあとに
