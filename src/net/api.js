// サーバーとのやりとり（本場所・巡業の本物の相手）。勝敗とレートはサーバーが決める（「勝負」を押した時点）。
// 部屋は登録なし：はじめてオンラインを使うときに部屋の番号と合鍵をもらい、保存（sumo-proto-v1 の online）に入れる。
// つながらないときは NetError（code：offline・version・wait・day・stage・rikishi・auth・server…）を投げる → 画面は app.js が出す
import { API_BASE, NET } from '../data/net.js';
import { CONFIG_VERSION } from '../data/config.js';
import { stageSig } from '../game/log.js';

export class NetError extends Error {
  constructor(code, status = 0, info = null) { super(code); this.code = code; this.status = status; this.info = info; }
}

function base() {
  try {
    const q = new URLSearchParams(location.search).get('api');
    if (q && /^https?:\/\/[^\s]+$/.test(q)) return q.replace(/\/+$/, '');
  } catch (e) { /* 試しの場所なし */ }
  return API_BASE;
}

async function call(method, path, { key, body, raw } = {}) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const tm = ctl ? setTimeout(() => ctl.abort(), NET.timeout) : 0;
  let r;
  try {
    const headers = {};
    if (key) headers.authorization = 'Bearer ' + key;
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (raw) headers['content-type'] = 'application/octet-stream';
    r = await fetch(base() + path, { method, headers, body: raw || (body !== undefined ? JSON.stringify(body) : undefined), signal: ctl ? ctl.signal : undefined });
  } catch (e) {
    throw new NetError('offline');
  } finally { clearTimeout(tm); }
  const isJson = (r.headers.get('content-type') || '').includes('json');
  const j = isJson ? await r.json().catch(() => null) : null;
  if (!r.ok) throw new NetError((j && j.error) || (r.status >= 500 ? 'server' : 'http'), r.status, j);
  return isJson ? j : r;
}

// サーバーの時刻とのずれ（巡業の土俵は、端末の時計でなくサーバーの時刻で決める）
let clockOff = 0;
export function serverNow() { return Date.now() + clockOff; }
const setClock = (j) => { if (j && Number.isFinite(j.now)) clockOff = j.now * 1000 - Date.now(); };

// サーバーの部屋の数字 → 手元（表示用の写し・サーバーが正）
function applyRoom(state, room) {
  if (!room) return;
  state.rate = room.rate;
  state.hon = { w: room.hon.w | 0, l: room.hon.l | 0, d: 0 };
  state.jun = { w: room.jun.w | 0, l: room.jun.l | 0, d: 0 };
}

// 部屋をもらう（まだなければ）。合鍵がもう使えない（データを消した・引き継いだ）ときは新しい部屋
export async function ensureRoom(state, save) {
  if (state.online && state.online.key) return state.online;
  const j = await call('POST', '/v1/room');
  setClock(j);
  state.online = { id: j.id, key: j.key };
  applyRoom(state, j);
  save();
  return state.online;
}
async function withRoom(state, save, fn) {
  const o = await ensureRoom(state, save);
  try { return await fn(o.key); }
  catch (e) {
    if (e.code !== 'auth') throw e;
    state.online = null;
    const o2 = await ensureRoom(state, save);
    return fn(o2.key);
  }
}

const rikishiOf = (s) => ({ pts: s.shape, name: s.shikona, title: s.title, paper: s.paper, aura: s.aura });

// 部屋の番付・レート・勝敗をサーバーから
export async function refresh(state, save) {
  const j = await withRoom(state, save, (key) => call('GET', '/v1/me', { key }));
  setClock(j);
  applyRoom(state, j);
  save();
  return j;
}

// 登録の3体を送る（ほかの人の相手に出る）。同じ中身は2回送らない
let sentSig = '';
export async function syncRikishi(state, save) {
  const slots = state.slots.map((s) => (s ? rikishiOf(s) : null));
  const sig = JSON.stringify(slots) + '|' + (state.online ? state.online.id : '');
  if (sig === sentSig) return null;
  const j = await withRoom(state, save, (key) => call('PUT', '/v1/rikishi', { key, body: { slots } }));
  sentSig = JSON.stringify(slots) + '|' + (state.online ? state.online.id : '');   // 部屋が新しくなっていたら、その番号で
  return j;
}

// 取組をサーバーに頼む → 相手・シード・勝敗・新しいレートが返る（ここで勝敗が決まる）
export async function startBout(state, save, { mode, slot, stage }) {
  const s = state.slots[slot];
  const body = { mode, slot, stage, ver: CONFIG_VERSION, sp: stageSig(stage), rikishi: rikishiOf(s) };
  const j = await withRoom(state, save, (key) => call('POST', '/v1/bout', { key, body }));
  applyRoom(state, j.room);
  save();
  return j;
}

// 手元の取組とサーバーの勝敗がちがったとき（1回だけ・届かなくてもよい）
export function reportMismatch(state, boutId, r) {
  if (!state.online) return;
  call('POST', `/v1/bout/${boutId}/mismatch`, { key: state.online.key, body: { win: r.winner || '', hash: r.hash >>> 0 } }).catch(() => {});
}

// 保存を預ける（引き継ぎ用・5分に1回まで・gzip で32KBまで。こえるときは帳面の古い取組から外す）。届かなくても遊べる
let lastPush = 0;
async function gzip(text) {
  const cs = new CompressionStream('gzip');
  const out = new Blob([text]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(out).arrayBuffer());
}
// 預ける形（gzip・NET.saveMax まで。入らなければ帳面の古い物から外す・それでも入らなければ null）
async function packSave(data) {
  if (typeof CompressionStream !== 'function') return null;
  const d = Object.assign({}, data);
  delete d.online;
  let log = Array.isArray(d.log) ? d.log.slice() : [];
  for (;;) {
    d.log = log;
    const bin = await gzip(JSON.stringify(d));
    if (bin.byteLength <= NET.saveMax) return bin;
    if (!log.length) return null;   // 帳面を外しても入らない → 預けない
    log = log.slice(0, Math.floor(log.length * 0.7));
  }
}
export async function pushSave(state, data, force = false) {
  if (!state.online || typeof CompressionStream !== 'function') return false;
  if (!force && Date.now() - lastPush < NET.saveGap) return false;
  const bin = await packSave(data);
  if (!bin) return false;
  lastPush = Date.now();
  try { await call('PUT', '/v1/save', { key: state.online.key, raw: bin }); return true; }
  catch (e) { return false; }
}

// ── #34：通報・ブロック・引き継ぎ・データを消す ──
// 通報（reason：shape・name）。通報した部屋の力士とはもう当たらない（サーバーがブロックも）
export async function report(state, save, boutId, reason) {
  return withRoom(state, save, (key) => call('POST', '/v1/report', { key, body: { bout: boutId, reason } }));
}
export async function block(state, save, boutId) {
  return withRoom(state, save, (key) => call('POST', '/v1/block', { key, body: { bout: boutId } }));
}
// 引き継ぎコードを出す：いまの保存をいっしょに送る（サーバーは5分の間をあけずに預かる）
export async function issueCode(state, save, data) {
  await ensureRoom(state, save);
  const bin = await packSave(data);   // いまの保存をコードといっしょに送る（5分以内の変化も引き継がれる・11/29 #51）
  const j = await withRoom(state, save, (key) => call('POST', '/v1/code', bin ? { key, raw: bin } : { key }));
  if (bin) lastPush = Date.now();
  return j.code;
}
async function gunzip(buf) {
  const ds = new DecompressionStream('gzip');
  return new Response(new Blob([buf]).stream().pipeThrough(ds)).text();
}
// コードで引き継ぐ → { online, room, data（預けた保存・なければ null） }。前の端末の合鍵は切れる
export async function transfer(code) {
  const j = await call('POST', '/v1/transfer', { body: { code } });
  setClock(j);
  let data = null;
  if (j.save && typeof DecompressionStream === 'function') {
    try {
      const r = await call('GET', '/v1/save', { key: j.key });
      data = JSON.parse(await gunzip(await r.arrayBuffer()));
    } catch (e) { data = null; }
  }
  return { online: { id: j.id, key: j.key }, room: j, data };
}
// データを消す：サーバーの部屋も（部屋がもうないときも消えたことにする）
export async function deleteRoom(state) {
  if (!state.online) return true;
  try { await call('DELETE', '/v1/room', { key: state.online.key }); }
  catch (e) { if (e.code !== 'auth') throw e; }
  return true;
}
