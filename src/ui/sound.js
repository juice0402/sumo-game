// 効果音（Web Audio）。window.SUMO_SFX = { "<名前>": "assets/<名前>.<印>.mp3" }（app.js が SUMO_ASSETS.sfx から入れる・前の data: も読める）。
import { fromBase64 } from './unpack.js';
import { AUDIO_WAKE } from '../data/settings.js';
const MIN_GAP = 0.04; // 同じ音は40ms以内なら鳴らさない
let ctx = null;
let master = null;
let muted = false;
let gain = 1;   // 全体の大きさ（設定の音の大きさ・data/settings.js の VOL）
let loading = false;
const bufs = {};
const lastAt = {};
const onReady = [];   // 音が使えるようになったら呼ぶ（BGM＝ui/bgm.js）

// BGM（ui/bgm.js）が同じ ctx を使う
export function audioCtx() { return ctx; }
export function onAudio(fn) { if (ctx) fn(); else onReady.push(fn); }

function dataToBuffer(url) {
  return fromBase64(url.slice(url.indexOf(',') + 1)).buffer;
}

function decode(buf) {
  return new Promise((ok, ng) => {
    const p = ctx.decodeAudioData(buf, ok, ng);
    if (p && p.then) p.then(ok, ng);
  });
}

// ほかのアプリへ行ったとき・もどったとき（12/1 しょーくん「プライバシーポリシーから戻ってきたとき BGM が再開されない」）。
// 前は、もどった瞬間の1回だけ鳴らしなおしていた → iOS はアプリが前に出きる前だとそれが通らず、次のタップまで無音のままだった
let wakeTimers = [], kicking = false, adOpen = false;
function resumeNow() {
  try { if (ctx && !adOpen && !document.hidden && ctx.state !== 'running' && ctx.state !== 'closed') { const r = ctx.resume(); if (r && r.catch) r.catch(() => {}); } } catch (e) { /* 何もしない */ }
}
// 鳴っているはずなのに時間が進まない（音の出口が止まったまま）なら、止めてから鳴らしなおす
function stallCheck() {
  if (!ctx || adOpen || document.hidden || ctx.state !== 'running' || kicking) return;
  const t0 = ctx.currentTime;
  setTimeout(() => {
    if (!ctx || document.hidden || ctx.state !== 'running' || kicking || ctx.currentTime !== t0) return;
    kicking = true;
    const done = () => { kicking = false; resumeNow(); };
    try { ctx.suspend().then(done, done); } catch (e) { kicking = false; }
  }, 500);
}
function sleepAudio() {
  for (const t of wakeTimers) clearTimeout(t);
  wakeTimers = [];
  try { const r = ctx.suspend(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* 何もしない */ }
}
function wake() {
  if (adOpen) return;   // 広告の画面が出ているあいだは鳴らしなおさない
  for (const t of wakeTimers) clearTimeout(t);
  wakeTimers = AUDIO_WAKE.retry.map((ms) => setTimeout(resumeNow, ms)).concat(AUDIO_WAKE.check.map((ms) => setTimeout(stallCheck, ms)));
}

// ごほうび動画の画面が開いた・閉じた（アプリだけ・ui/ad.js・12/26）：開いているあいだは曲も効果音も止め、閉じたら止まった所から続き
export function adAudio(open) {
  adOpen = !!open;
  if (!ctx) return;
  if (adOpen) sleepAudio(); else if (!document.hidden) wake();
}

// 最初のタップで呼ぶ
export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = gain;
      master.connect(ctx.destination);
      // ほかのアプリへ行ったら音を止める（会場のざわめきが鳴りつづけないように・11/27）。もどったら何回かためして鳴らしなおす（12/1）
      const away = () => { if (document.hidden) sleepAudio(); else wake(); };
      document.addEventListener('visibilitychange', away);
      window.addEventListener('pageshow', away);
      window.addEventListener('focus', away);
      // 見えているのに止まった（電話や Siri・iOS は 'interrupted'）ら、同じように何回かためす
      ctx.addEventListener('statechange', () => { if (!kicking && !adOpen && !document.hidden && ctx.state !== 'running' && ctx.state !== 'closed') wake(); });
      // それでも止まったままなら、次のタップで鳴らしなおす（11/30。iOS のブラウザはタップの中でないと通らないことがある → 指をはなしたとき・click・キーでも）
      for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(ev, resumeNow, { capture: true, passive: true });
      for (const f of onReady.splice(0)) { try { f(); } catch (e) { /* 何もしない */ } }
    }
    if (ctx.state === 'suspended') {
      const r = ctx.resume();
      if (r && r.catch) r.catch(() => {});
    }
    loadBufs();
  } catch (e) { /* 音が出なくてもゲームは続く */ }
}

// 効果音のデータは、はじめの画面を出したあとに入る（app.js の loadLibs）。入ったら sfxReady で読む
export function sfxReady() { if (ctx) loadBufs(); }

function loadBufs() {
  try {
    if (loading || !window.SUMO_SFX) return;
    loading = true;
    const src = window.SUMO_SFX;
    for (const name of Object.keys(src)) {
      if (bufs[name]) continue;
      try {
        const u = src[name];
        const raw = u.startsWith('data:') ? Promise.resolve(dataToBuffer(u)) : fetch(u).then((r) => r.arrayBuffer());   // assets/ の mp3（11/28〜）
        raw.then(decode).then((b) => { bufs[name] = b; delete src[name]; }, () => {});
      } catch (e) { /* その音だけあきらめる */ }
    }
  } catch (e) { /* 音が出なくてもゲームは続く */ }
}

// opts: { vol（0〜1・ふだん 0.7）, rate（再生速度・ふだん 1） }
export function playSfx(name, opts) {
  try {
    if (!ctx || muted) return;
    const b = bufs[name];
    if (!b) return;
    const now = ctx.currentTime;
    if (lastAt[name] !== undefined && now - lastAt[name] < MIN_GAP) return;
    lastAt[name] = now;
    const o = opts || {};
    const vol = o.vol === undefined ? 0.7 : o.vol;
    const rate = o.rate === undefined ? 1 : o.rate;
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = vol < 0 ? 0 : vol > 1 ? 1 : vol;
    s.connect(g);
    g.connect(master);
    s.start(0);
  } catch (e) { /* 何もしない */ }
}

// 鳴らしつづける音（本場所の会場のざわめき）。opts: { vol, fade（はじめの秒）, loop: [はじめ, おわり]（秒・mp3 の頭と後ろのすきまを飛ばす） }
// もどり値の vol(大きさ, 秒) で大きさを変え、stop(秒) で止める。音がまだ入っていないときは何もしない手を返す
export function loopSfx(name, opts) {
  const o = opts || {};
  let src = null, g = null;
  const h = {
    vol(v, sec) {
      try {
        if (!g) return;
        const now = ctx.currentTime, p = g.gain;
        p.cancelScheduledValues(now); p.setValueAtTime(p.value, now);
        p.linearRampToValueAtTime(Math.max(0, Math.min(1, v)), now + Math.max(0.02, sec || 0));
      } catch (e) { /* 何もしない */ }
    },
    stop(sec) {
      try {
        if (!src) return;
        h.vol(0, sec || 0.2);
        src.stop(ctx.currentTime + (sec || 0.2) + 0.05);
        src = null;
      } catch (e) { /* 何もしない */ }
    },
  };
  try {
    if (!ctx || !bufs[name]) return h;
    src = ctx.createBufferSource();
    src.buffer = bufs[name];
    src.loop = true;
    if (o.loop) { src.loopStart = o.loop[0]; src.loopEnd = Math.min(o.loop[1], src.buffer.duration); }
    g = ctx.createGain();
    g.gain.value = 0;
    src.connect(g);
    g.connect(master);
    src.start(0, o.loop ? o.loop[0] : 0);
    h.vol(o.vol === undefined ? 0.5 : o.vol, o.fade || 1);
  } catch (e) { src = null; g = null; }
  return h;
}

// 全体の大きさ（0＝消す・鳴らさない）
export function setVolume(v) {
  gain = v > 0 ? Math.min(1, v) : 0;
  muted = gain === 0;
  try { if (master) master.gain.value = gain; } catch (e) { /* 何もしない */ }
}

export function isMuted() { return muted; }
