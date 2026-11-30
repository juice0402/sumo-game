// 紙一重（KAMIHITOE）のサーバー（Cloudflare Worker＋D1「sumo-db」）。API の一覧と表は docs/server.md
// 勝敗は「勝負」を押した時点でここで決める（ゲームと同じ物理・途中で閉じても負けは消えない）
import { initSim, runBout } from './sim.js';
import * as L from './logic.js';
import { ADMIN_HTML } from './admin.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',   // 合鍵は Authorization ヘッダー（クッキーなし）なので、どこからでもよい（工房・アプリ・試しのページ）
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'authorization,content-type,x-admin-key',
  'Access-Control-Max-Age': '86400',
};
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: Object.assign({ 'content-type': 'application/json' }, CORS) });
class Http extends Error { constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; } }
const fail = (status, code, extra) => { throw new Http(status, code, extra); };

const bytes = (v) => (v instanceof Uint8Array ? v : v instanceof ArrayBuffer ? new Uint8Array(v) : Array.isArray(v) ? Uint8Array.from(v) : new Uint8Array(0));
const rec = (w, l) => ({ w: w | 0, l: l | 0 });
const roomOut = (r) => ({ id: r.id, rate: r.rate, hon: rec(r.hw, r.hl), jun: rec(r.jw, r.jl) });

// いまの時刻（秒）。手元のテスト（TEST_MODE）だけ x-test-now で時刻を動かせる
function nowOf(req, env) {
  if (env.TEST_MODE === '1') { const t = Number(req.headers.get('x-test-now')); if (Number.isFinite(t) && t > 0) return Math.floor(t); }
  return Math.floor(Date.now() / 1000);
}
async function body(req, max = 65536) {
  const t = await req.text();
  if (t.length > max) fail(413, 'big');
  try { return JSON.parse(t || '{}'); } catch (e) { return fail(400, 'json'); }
}
async function auth(req, env) {
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,100})$/.exec(req.headers.get('authorization') || '');
  if (!m) fail(401, 'auth');
  const h = await L.hashBytes(L.unb64u(m[1]), 16);
  const r = await env.DB.prepare('SELECT * FROM rooms WHERE key_hash = ?').bind(h).first();
  if (!r) fail(401, 'auth');
  return r;
}

// ── 部屋 ──
async function createRoom(req, env, now) {
  const ip = req.headers.get('cf-connecting-ip') || '0';
  const day = L.jstDay(now);
  const iph = await L.hashBytes(new TextEncoder().encode(`${day}|${ip}|sumo`), 8);   // IP はハッシュで、その日だけ
  const c = await env.DB.prepare('INSERT INTO iplog (ip, day, n) VALUES (?1, ?2, 1) ON CONFLICT(ip, day) DO UPDATE SET n = n + 1 RETURNING n').bind(iph, day).first();
  if (c && c.n > L.LIMIT.roomsPerIpDay) fail(429, 'rooms');
  const key = crypto.getRandomValues(new Uint8Array(32));
  const r = await env.DB.prepare('INSERT INTO rooms (key_hash, created, seen) VALUES (?1, ?2, ?2) RETURNING *').bind(await L.hashBytes(key, 16), now).first();
  return json(Object.assign({ key: L.b64u(key), now }, roomOut(r)));
}

// ── 力士（登録の3体） ──
async function putShape(env, pts, now) {
  const packed = L.packPts(pts), hash = await L.shapeHash(packed);
  return { hash, stmt: env.DB.prepare('INSERT OR IGNORE INTO shapes (hash, pts, created) VALUES (?1, ?2, ?3)').bind(hash, packed, now) };
}
const sameBytes = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
// 1枠を入れる：中身が同じなら書かない（書きこみの行を減らす）
async function upsertRikishi(env, room, slot, r, now, cur) {
  const { hash, stmt } = await putShape(env, r.pts, now);
  const name = L.nameStr(r.name);
  if (cur && sameBytes(bytes(cur.shape), hash) && cur.name === name && cur.title === r.title && cur.paper === r.paper && cur.aura === r.aura) return { hash, stmts: [] };
  return { hash, stmts: [stmt, env.DB.prepare(
    'INSERT INTO rikishi (room, slot, shape, name, title, paper, aura, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ' +
    'ON CONFLICT(room, slot) DO UPDATE SET shape = ?3, name = ?4, title = ?5, paper = ?6, aura = ?7, updated = ?8').bind(room, slot, hash, name, r.title, r.paper, r.aura, now)] };
}
async function putRikishi(req, env, now) {
  const room = await auth(req, env);
  const b = await body(req);
  if (!Array.isArray(b.slots) || b.slots.length !== 3) fail(400, 'slots');
  const curRows = (await env.DB.prepare('SELECT * FROM rikishi WHERE room = ?').bind(room.id).all()).results;
  const cur = {};
  for (const c of curRows) cur[c.slot] = c;
  const stmts = [], rejected = [];
  for (let i = 0; i < 3; i++) {
    const r = b.slots[i];
    if (!r) { if (cur[i]) stmts.push(env.DB.prepare('DELETE FROM rikishi WHERE room = ? AND slot = ?').bind(room.id, i)); continue; }
    const bad = L.checkRikishi(r);
    if (bad) { rejected.push({ slot: i, why: bad }); continue; }
    stmts.push(...(await upsertRikishi(env, room.id, i, r, now, cur[i])).stmts);
  }
  if (stmts.length) await env.DB.batch(stmts);
  return json({ ok: true, rejected });
}

// ── 相手えらび ──
// 自分・止めた部屋・かくした形・ブロックした部屋・最近の相手は出さない
const FOE_SQL =
  'SELECT r.room AS room, r.name AS name, r.title AS title, r.paper AS paper, r.aura AS aura, r.shape AS shape, s.pts AS pts, o.rate AS rate ' +
  'FROM rooms o JOIN rikishi r ON r.room = o.id JOIN shapes s ON s.hash = r.shape ' +
  'WHERE o.id != ?1 AND o.banned = 0 AND s.hidden = 0 AND o.rate BETWEEN ?2 AND ?3 ' +
  'AND o.id NOT IN (SELECT blocked FROM blocks WHERE room = ?1) ' +
  'AND o.id NOT IN (SELECT opp FROM (SELECT opp FROM bouts WHERE room = ?1 AND opp IS NOT NULL ORDER BY t DESC LIMIT ?4)) ' +
  'ORDER BY random() LIMIT 1';
async function findFoe(env, room, mode) {
  for (const w of L.RANGES[mode]) {
    const lo = w === Infinity ? -1e9 : room.rate - w, hi = w === Infinity ? 1e9 : room.rate + w;
    const f = await env.DB.prepare(FOE_SQL).bind(room.id, lo, hi, L.LIMIT.recentFoes).first();
    if (f) return { room: f.room, hash: bytes(f.shape), pts: L.unpackPts(bytes(f.pts)), name: L.nameIds(f.name), title: f.title, paper: f.paper, aura: f.aura, rate: f.rate };
  }
  return null;
}

// ── 取組 ──
async function startBout(req, env, now) {
  const room = await auth(req, env);
  const b = await body(req);
  const mode = b.mode;
  if (mode !== 'honbasho' && mode !== 'jungyo') fail(400, 'mode');
  // 版がちがうゲームとは取らない（物理がちがうと同じ取組にならない）
  if (b.ver !== L.VER || b.sp !== L.stageSig(b.stage)) fail(409, 'version', { ver: L.VER });
  if (!L.stageOk(mode, b.stage, now)) fail(400, 'stage');
  const slot = b.slot;
  if (!Number.isInteger(slot) || slot < 0 || slot > 2) fail(400, 'slot');
  const bad = L.checkRikishi(b.rikishi);
  if (bad) fail(400, 'rikishi', { why: bad });

  // 6秒に1回・1日600番まで（先に部屋の行を取っておく＝同時に2つ来ても1つだけ）
  const day = L.jstDay(now);
  const claim = await env.DB.prepare(
    'UPDATE rooms SET last_bout = ?2, seen = ?2, day_bouts = CASE WHEN day = ?3 THEN day_bouts + 1 ELSE 1 END, day = ?3 ' +
    'WHERE id = ?1 AND last_bout <= ?2 - ?4 AND (day != ?3 OR day_bouts < ?5) RETURNING *').bind(room.id, now, day, L.LIMIT.boutGap, L.LIMIT.boutsPerDay).first();
  if (!claim) fail(429, room.day === day && room.day_bouts >= L.LIMIT.boutsPerDay ? 'day' : 'wait', { wait: Math.max(1, room.last_bout + L.LIMIT.boutGap - now) });

  const cur = await env.DB.prepare('SELECT * FROM rikishi WHERE room = ? AND slot = ?').bind(room.id, slot).first();
  const mine = await upsertRikishi(env, room.id, slot, b.rikishi, now, cur);

  const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  let foe = await findFoe(env, claim, mode);
  const stmts = [...mine.stmts];
  if (!foe) {
    const c = L.cpuFoe(seed, claim.rate, b.rikishi.name);
    const s = await putShape(env, c.pts, now);
    foe = Object.assign({ room: null, hash: s.hash }, c);
    stmts.push(s.stmt);
  }

  await initSim();
  const r = runBout(L.fightOpts(b.rikishi.pts, foe.pts, seed, b.stage));
  const win = r.winner === 'a';
  const before = claim.rate;
  const after = mode === 'honbasho' ? L.rateAfter(before, foe.rate, win) : before;
  const cols = mode === 'honbasho' ? (win ? 'hw = hw + 1' : 'hl = hl + 1') : (win ? 'jw = jw + 1' : 'jl = jl + 1');
  stmts.push(env.DB.prepare(`UPDATE rooms SET rate = ?2, ${cols} WHERE id = ?1 RETURNING *`).bind(room.id, after));
  stmts.push(env.DB.prepare('INSERT INTO bouts (room, mode, opp, me, foe, stage, seed, ver, win, r0, r1, t) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12) RETURNING id')
    .bind(room.id, mode === 'honbasho' ? 1 : 0, foe.room, mine.hash, foe.hash, b.stage, seed, L.VER, win ? 1 : 0, before, after, now));
  const res = await env.DB.batch(stmts);
  const upd = res[res.length - 2].results[0], id = res[res.length - 1].results[0].id;
  return json({
    id, seed, stage: b.stage, ver: L.VER, drive: 'hop',
    foe: { pts: foe.pts, name: foe.name, title: foe.title, paper: foe.paper, aura: foe.aura, rate: foe.rate },
    win: r.winner, kind: r.kind, retakes: r.retakes.length, hash: r.hash >>> 0,
    rate: { before, after }, room: roomOut(upd),
  });
}

// 手元とサーバーで勝敗がずれたときの知らせ（30日・取組1つに1つ）
async function mismatch(req, env, now, boutId) {
  const room = await auth(req, env);
  const b = await body(req, 2048);
  const own = await env.DB.prepare('SELECT id FROM bouts WHERE id = ? AND room = ?').bind(boutId, room.id).first();
  if (!own) fail(404, 'bout');
  const info = JSON.stringify({ w: String(b.win || '').slice(0, 2), h: Number(b.hash) >>> 0, ua: String(req.headers.get('user-agent') || '').slice(0, 120) });
  await env.DB.prepare('INSERT OR IGNORE INTO mismatches (bout, room, info, t) VALUES (?, ?, ?, ?)').bind(boutId, room.id, info, now).run();
  return json({ ok: true });
}

// ── 預けた保存（gzip のまま・1部屋1つ・32KBまで・5分に1回まで） ──
async function putSave(req, env, now) {
  const room = await auth(req, env);
  const data = new Uint8Array(await req.arrayBuffer());
  if (data.byteLength > L.LIMIT.saveMax) fail(413, 'big');
  if (data.byteLength < 20 || data[0] !== 0x1f || data[1] !== 0x8b) fail(400, 'gzip');
  const r = await env.DB.prepare('INSERT INTO saves (room, data, t) VALUES (?1, ?2, ?3) ON CONFLICT(room) DO UPDATE SET data = ?2, t = ?3 WHERE saves.t <= ?3 - ?4 RETURNING t')
    .bind(room.id, data, now, L.LIMIT.saveGap).first();
  if (!r) fail(429, 'wait');
  return json({ ok: true, t: now });
}
async function getSave(req, env) {
  const room = await auth(req, env);
  const r = await env.DB.prepare('SELECT data, t FROM saves WHERE room = ?').bind(room.id).first();
  if (!r) fail(404, 'save');
  return new Response(bytes(r.data), { headers: Object.assign({ 'content-type': 'application/gzip', 'x-save-time': String(r.t) }, CORS) });
}

// ── 通報とブロック（#34）：取組の id から相手を決める（自分の取組だけ・90日まで）。CPU でも同じ返事（CPU だとわからないように） ──
async function boutOf(env, room, id) {
  const b = Number.isInteger(id) ? await env.DB.prepare('SELECT opp, foe FROM bouts WHERE id = ? AND room = ?').bind(id, room.id).first() : null;
  if (!b) fail(404, 'bout');
  return { opp: b.opp, shape: bytes(b.foe) };
}
const blockStmt = (env, room, opp, now) => env.DB.prepare('INSERT OR IGNORE INTO blocks (room, blocked, t) VALUES (?, ?, ?)').bind(room, opp, now);
async function report(req, env, now) {
  const room = await auth(req, env);
  const b = await body(req, 2048);
  const reason = b.reason === 'shape' ? 1 : b.reason === 'name' ? 2 : 0;
  if (!reason) fail(400, 'reason');
  const { opp, shape } = await boutOf(env, room, b.bout);
  let name = null;
  if (opp != null) {
    const r = await env.DB.prepare('SELECT name FROM rikishi WHERE room = ? AND shape = ?').bind(opp, shape).first();
    name = r ? r.name : null;
  }
  const ins = await env.DB.prepare('INSERT OR IGNORE INTO reports (from_room, shape, room, reason, name, t) VALUES (?, ?, ?, ?, ?, ?)').bind(room.id, shape, opp, reason, name, now).run();
  const stmts = [];
  if (opp != null) stmts.push(blockStmt(env, room.id, opp, now));   // 通報した部屋はブロックも
  if (ins.meta.changes) {
    // 別々の部屋の通報を数える。人の形は1つ目ですぐみんなに出さない（管理ページの「もどす」まで・CPU の形は数えるだけ）
    stmts.push(env.DB.prepare('UPDATE shapes SET reports = reports + 1, hidden = CASE WHEN hidden = 0 AND ?2 AND reports + 1 >= ?3 THEN 1 ELSE hidden END WHERE hash = ?1')
      .bind(shape, opp != null ? 1 : 0, L.LIMIT.reportHide));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return json({ ok: true });
}
async function block(req, env, now) {
  const room = await auth(req, env);
  const b = await body(req, 2048);
  const { opp } = await boutOf(env, room, b.bout);
  if (opp != null) await blockStmt(env, room.id, opp, now).run();
  return json({ ok: true });
}
// 新しい通報の数だけ（中身なし・知らせ用）
async function pending(env) {
  const r = await env.DB.prepare('SELECT count(DISTINCT shape) AS n FROM reports WHERE done = 0').first();
  return json({ n: r ? r.n : 0 });
}

// ── 引き継ぎコード（#34）：使うまで有効・出し直すと前のは消える・使ったら古い端末の合鍵は切れる ──
const codeHash = (c) => L.hashBytes(new TextEncoder().encode('sumo-code|' + c), 16);
async function issueCode(req, env, now) {
  const room = await auth(req, env);
  // いまの保存をいっしょに預ける（11/29 #51：前は「5分に1回」のせいで、5分以内に変わった小判や持ち物が引き継がれなかった）
  const data = new Uint8Array(await req.arrayBuffer());
  if (data.byteLength) {
    if (data.byteLength > L.LIMIT.saveMax) fail(413, 'big');
    if (data.byteLength < 20 || data[0] !== 0x1f || data[1] !== 0x8b) fail(400, 'gzip');
    await env.DB.prepare('INSERT INTO saves (room, data, t) VALUES (?1, ?2, ?3) ON CONFLICT(room) DO UPDATE SET data = ?2, t = ?3').bind(room.id, data, now).run();
  }
  const code = L.makeCode();
  await env.DB.prepare('INSERT INTO codes (room, hash, created) VALUES (?1, ?2, ?3) ON CONFLICT(room) DO UPDATE SET hash = ?2, created = ?3').bind(room.id, await codeHash(code), now).run();
  return json({ code: L.showCode(code) });
}
async function transfer(req, env, now) {
  // ためせる回数（1つの IP から1日30回）
  const ip = req.headers.get('cf-connecting-ip') || '0', day = L.jstDay(now);
  const iph = await L.hashBytes(new TextEncoder().encode(`${day}|${ip}|code`), 8);
  const c = await env.DB.prepare('INSERT INTO iplog (ip, day, n) VALUES (?1, ?2, 1) ON CONFLICT(ip, day) DO UPDATE SET n = n + 1 RETURNING n').bind(iph, day).first();
  if (c && c.n > L.LIMIT.transferPerIpDay) fail(429, 'tries');
  const b = await body(req, 1024);
  const code = L.normCode(b.code);
  if (!code) fail(400, 'code');
  const row = await env.DB.prepare('SELECT room FROM codes WHERE hash = ?').bind(await codeHash(code)).first();
  if (!row) fail(404, 'code');
  const key = crypto.getRandomValues(new Uint8Array(32));
  const res = await env.DB.batch([
    env.DB.prepare('UPDATE rooms SET key_hash = ? WHERE id = ? RETURNING *').bind(await L.hashBytes(key, 16), row.room),
    env.DB.prepare('DELETE FROM codes WHERE room = ?').bind(row.room),
  ]);
  const r = res[0].results[0];
  if (!r) fail(404, 'code');
  const sv = await env.DB.prepare('SELECT t FROM saves WHERE room = ?').bind(r.id).first();
  return json(Object.assign({ key: L.b64u(key), now, save: !!sv }, roomOut(r)));
}

// ── データを消す（#34）：この部屋の物をぜんぶ消す。通報の記録は形のハッシュだけ残す ──
async function deleteRoom(req, env) {
  const room = await auth(req, env);
  const id = room.id;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM rikishi WHERE room = ?').bind(id),
    env.DB.prepare('DELETE FROM saves WHERE room = ?').bind(id),
    env.DB.prepare('DELETE FROM codes WHERE room = ?').bind(id),
    env.DB.prepare('DELETE FROM blocks WHERE room = ?1 OR blocked = ?1').bind(id),
    env.DB.prepare('DELETE FROM bouts WHERE room = ?').bind(id),
    env.DB.prepare('UPDATE bouts SET opp = NULL WHERE opp = ?').bind(id),
    env.DB.prepare('DELETE FROM mismatches WHERE room = ?').bind(id),
    env.DB.prepare('UPDATE reports SET from_room = NULL WHERE from_room = ?').bind(id),
    env.DB.prepare('UPDATE reports SET room = NULL, name = NULL WHERE room = ?').bind(id),
    env.DB.prepare('DELETE FROM rooms WHERE id = ?').bind(id),
  ]);
  return json({ ok: true });
}

// ── 管理ページ（#34・しょーくんだけ）：合言葉は Worker の秘密 ADMIN_KEY ──
async function adminOk(req, env) {
  const want = env.ADMIN_KEY || '';
  if (!want) fail(503, 'no-admin-key');
  const got = req.headers.get('x-admin-key') || '';
  const a = await L.hashBytes(new TextEncoder().encode(got), 32), b2 = await L.hashBytes(new TextEncoder().encode(want), 32);
  let d = 0;
  for (let i = 0; i < 32; i++) d |= a[i] ^ b2[i];
  if (d) fail(403, 'admin');
}
async function adminReports(req, env) {
  await adminOk(req, env);
  const rows = (await env.DB.prepare(
    'SELECT r.shape AS shape, count(*) AS n, sum(r.reason = 1) AS nShape, sum(r.reason = 2) AS nName, max(r.t) AS t, max(r.name) AS name, max(r.room) AS room, s.pts AS pts, s.hidden AS hidden ' +
    'FROM reports r LEFT JOIN shapes s ON s.hash = r.shape WHERE r.done = 0 GROUP BY r.shape ORDER BY max(r.t) DESC LIMIT 100').all()).results;
  const size = (await env.DB.prepare('SELECT count(*) AS n FROM rooms').run());
  const out = rows.map((x) => ({ shape: L.hex(bytes(x.shape)), n: x.n, nShape: x.nShape, nName: x.nName, t: x.t, name: x.name ? L.shikonaText(L.nameIds(x.name)) : '', cpu: x.room == null, pts: x.pts ? L.unpackPts(bytes(x.pts)) : null, hidden: x.hidden | 0 }));
  return json({ reports: out, rooms: size.results[0].n, d1: size.meta.size_after || 0, warn: L.LIMIT.d1Warn });
}
async function adminAction(req, env) {
  await adminOk(req, env);
  const b = await body(req, 1024);
  const shape = L.unhex(b.shape);
  if (!shape) fail(400, 'shape');
  const done = env.DB.prepare('UPDATE reports SET done = 1, from_room = NULL, room = NULL, name = NULL WHERE shape = ? AND done = 0');
  if (b.act === 'restore') {
    await env.DB.batch([env.DB.prepare('UPDATE shapes SET hidden = 0, reports = 0 WHERE hash = ?').bind(shape), done.bind(shape)]);
  } else if (b.act === 'remove' || b.act === 'ban') {
    const stmts = [];
    if (b.act === 'ban') {
      // その形を持っている部屋と、通報された部屋を止める（ほかの人の相手に出さない）
      stmts.push(env.DB.prepare('UPDATE rooms SET banned = 1 WHERE id IN (SELECT room FROM rikishi WHERE shape = ?1) OR id IN (SELECT room FROM reports WHERE shape = ?1 AND room IS NOT NULL)').bind(shape));
    }
    stmts.push(env.DB.prepare('UPDATE shapes SET hidden = 2 WHERE hash = ?').bind(shape), done.bind(shape));
    await env.DB.batch(stmts);
  } else fail(400, 'act');
  return json({ ok: true });
}

// ── 古い物を消す（Worker の Cron・毎日1回） ──
export async function cleanup(db, now) {
  const today = L.jstDay(now);
  await db.batch([
    db.prepare('DELETE FROM bouts WHERE t < ?').bind(now - L.LIMIT.keepBouts),
    db.prepare('DELETE FROM mismatches WHERE t < ?').bind(now - L.LIMIT.keepMismatch),
    db.prepare('DELETE FROM iplog WHERE day < ?').bind(today),
    // 済んだ通報は形のハッシュだけ（念のため毎日も）
    db.prepare('UPDATE reports SET from_room = NULL, room = NULL, name = NULL WHERE done = 1 AND (from_room IS NOT NULL OR room IS NOT NULL OR name IS NOT NULL)'),
    // どの力士・90日以内の取組・通報からも使われていない形（作ってすぐの形は残す）
    db.prepare('DELETE FROM shapes WHERE created < ?1 AND hash NOT IN (SELECT shape FROM rikishi) AND hash NOT IN (SELECT me FROM bouts) AND hash NOT IN (SELECT foe FROM bouts) AND hash NOT IN (SELECT shape FROM reports)').bind(now - 86400),
  ]);
}

async function route(req, env, ctx) {
  const url = new URL(req.url), p = url.pathname, m = req.method, now = nowOf(req, env);
  if (p === '/v1/health' && m === 'GET') return json({ ok: true, ver: L.VER });
  if (p === '/v1/room' && m === 'POST') return createRoom(req, env, now);
  if (p === '/v1/me' && m === 'GET') return json(Object.assign({ now }, roomOut(await auth(req, env))));   // now＝サーバーの時刻（巡業の土俵を端末の時計にたよらず決める）
  if (p === '/v1/rikishi' && m === 'PUT') return putRikishi(req, env, now);
  if (p === '/v1/bout' && m === 'POST') return startBout(req, env, now);
  const mm = /^\/v1\/bout\/(\d+)\/mismatch$/.exec(p);
  if (mm && m === 'POST') return mismatch(req, env, now, Number(mm[1]));
  if (p === '/v1/save' && m === 'PUT') return putSave(req, env, now);
  if (p === '/v1/save' && m === 'GET') return getSave(req, env);
  if (p === '/v1/room' && m === 'DELETE') return deleteRoom(req, env);
  if (p === '/v1/report' && m === 'POST') return report(req, env, now);
  if (p === '/v1/block' && m === 'POST') return block(req, env, now);
  if (p === '/v1/reports/pending' && m === 'GET') return pending(env);
  if (p === '/v1/code' && m === 'POST') return issueCode(req, env, now);
  if (p === '/v1/transfer' && m === 'POST') return transfer(req, env, now);
  if (p === '/admin' && m === 'GET') return new Response(ADMIN_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  if (p === '/admin/api/reports' && m === 'GET') return adminReports(req, env);
  if (p === '/admin/api/action' && m === 'POST') return adminAction(req, env);
  if (env.TEST_MODE === '1' && p === '/__test/cleanup' && m === 'POST') { await cleanup(env.DB, now); return json({ ok: true }); }
  return fail(404, 'none');
}

export default {
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    try { return await route(req, env, ctx); }
    catch (e) {
      if (e instanceof Http) return json(Object.assign({ error: e.code }, e.extra || {}), e.status);
      console.error(e && e.stack || e);
      return json({ error: 'server' }, 500);
    }
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(cleanup(env.DB, Math.floor(Date.now() / 1000))); },
};
