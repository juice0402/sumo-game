// サーバーのテスト（手元の workerd＋手元の D1・リモートはさわらない）。
// 使い方：リポジトリの上で npm ci → server で npm ci → `npm test`（= prep のあと node test/run.mjs）
// だめな所だけ出して、最後に「server OK」。TEST_MODE では x-test-now で時刻を動かせる
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const srv = resolve(here, '..');
const R = '../../src';
const RAPIER = (await import(resolve(srv, '../node_modules/@dimforge/rapier2d-deterministic-compat/dist/rapier.cjs'))).default;
const { setRapier, runBout } = await import(`${R}/sim/battle.js`);
const { CPU_SHAPES } = await import(`${R}/data/cpu-shapes.js`);
const { HONBASHO_STAGE, JUNGYO } = await import(`${R}/data/stages.js`);
const { stagesOf, slotIndex } = await import(`${R}/game/jungyo.js`);
const L = await import('../src/logic.js');
await RAPIER.init(); setRapier(RAPIER);

const port = 8790 + Math.floor(Math.random() * 100);
const base = `http://127.0.0.1:${port}`;
const persist = mkdtempSync(join(tmpdir(), 'sumo-d1-'));
const env = Object.assign({}, process.env, { WRANGLER_SEND_METRICS: 'false', CI: '1', NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' });
const wr = resolve(srv, 'node_modules/.bin/wrangler');
execFileSync(wr, ['d1', 'migrations', 'apply', 'sumo-db', '--local', '--persist-to', persist], { cwd: srv, env, stdio: 'pipe' });
const dev = spawn(wr, ['dev', '--local', '--port', String(port), '--ip', '127.0.0.1', '--persist-to', persist, '--var', 'TEST_MODE:1', '--var', 'ADMIN_KEY:test-admin-key', '--show-interactive-dev-session=false'], { cwd: srv, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
dev.stdout.on('data', (d) => { log += d; });
dev.stderr.on('data', (d) => { log += d; });

let fails = 0, checks = 0;
const ok = (c, msg) => { checks++; if (!c) { fails++; console.log('NG', msg); } };
let T = 1_800_000_000;   // 試しの時刻（秒）
const call = async (method, path, { key, body, raw, now = T } = {}) => {
  const headers = { 'x-test-now': String(now) };
  if (key) headers.authorization = 'Bearer ' + key;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const r = await fetch(base + path, { method, headers, body: raw || (body !== undefined ? JSON.stringify(body) : undefined) });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, j: ct.includes('json') ? await r.json() : null, buf: ct.includes('json') ? null : new Uint8Array(await r.arrayBuffer()) };
};

try {
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(base + '/v1/health'); if (r.ok) break; } catch (e) { /* まだ */ }
    await new Promise((ok2) => setTimeout(ok2, 500));
  }
  const h = await call('GET', '/v1/health');
  ok(h.status === 200 && h.j.ver === L.VER, 'health');

  // 部屋を2つ
  const A = (await call('POST', '/v1/room')).j, B = (await call('POST', '/v1/room')).j;
  ok(A.key && B.key && A.id !== B.id && A.rate === 1500, '部屋を作る');
  ok((await call('GET', '/v1/me', { key: 'x'.repeat(43) })).status === 401, 'ちがう合鍵は 401');

  const rk = (id, name = ['k_taka', 't_no', 's_yama']) => ({ pts: CPU_SHAPES.find((s) => s.id === id).pts, name, title: 'ti_kakedashi', paper: 'p_washi', aura: 'a_none' });
  // 語と称号の id はゲームのデータから（ないときはテストを直す）
  const { SHIKONA } = await import(`${R}/data/shikona.js`);
  const { TITLE_START } = await import(`${R}/data/titles.js`);
  const nm = [SHIKONA.kami[0].id, SHIKONA.tsunagi[0].id, SHIKONA.shimo[0].id];
  const mk = (id) => Object.assign(rk(id, nm), { title: TITLE_START });

  // 力士を送る：B は3体・だめな形は断る
  const bad = { pts: [[0, 0], [300, 420], [300, 0], [0, 420]], name: nm, title: TITLE_START, paper: 'p_washi', aura: 'a_none' };   // 自己交差
  const pb = await call('PUT', '/v1/rikishi', { key: B.key, body: { slots: [mk('tako'), mk('hook'), bad] } });
  ok(pb.status === 200 && pb.j.rejected.length === 1 && pb.j.rejected[0].slot === 2, 'だめな形は断る ' + JSON.stringify(pb.j));
  const pa = await call('PUT', '/v1/rikishi', { key: A.key, body: { slots: [mk('kane'), null, null] } });
  ok(pa.status === 200 && pa.j.rejected.length === 0, '力士を送る');

  // 本場所：A の相手は B の力士（人がいれば人）・勝敗は node の計算と同じ
  const sig = L.stageSig(HONBASHO_STAGE);
  const req = (slot, extra = {}) => Object.assign({ mode: 'honbasho', slot, stage: HONBASHO_STAGE, ver: L.VER, sp: sig, rikishi: mk('kane') }, extra);
  const b1 = await call('POST', '/v1/bout', { key: A.key, body: req(0) });
  ok(b1.status === 200, '本場所 ' + JSON.stringify(b1.j));
  const bPts = [CPU_SHAPES.find((s) => s.id === 'tako').pts, CPU_SHAPES.find((s) => s.id === 'hook').pts].map((p) => JSON.stringify(p));
  ok(bPts.includes(JSON.stringify(b1.j.foe.pts)), '相手は B の力士');
  ok(!('room' in b1.j.foe) && !('cpu' in b1.j.foe), '相手の部屋や CPU の印は返さない');
  const loc = runBout(L.fightOpts(mk('kane').pts, b1.j.foe.pts, b1.j.seed, HONBASHO_STAGE));
  ok(loc.winner === b1.j.win && (loc.hash >>> 0) === b1.j.hash, 'サーバーと node の勝敗が同じ');
  const d = b1.j.rate.after - b1.j.rate.before;
  ok(b1.j.room.rate === b1.j.rate.after && (b1.j.win === 'a' ? d > 0 : d < 0) && b1.j.room.hon.w + b1.j.room.hon.l === 1, 'レートと勝敗が動く');
  ok((await call('GET', '/v1/me', { key: B.key })).j.rate === 1500, '相手のレートは動かない');

  // 6秒に1回
  ok((await call('POST', '/v1/bout', { key: A.key, body: req(0), now: T + 2 })).status === 429, '続けて取ると 429');
  // 最近の相手は出さない → B しかいないので CPU
  T += 10;
  const b2 = await call('POST', '/v1/bout', { key: A.key, body: req(0) });
  ok(b2.status === 200 && !bPts.includes(JSON.stringify(b2.j.foe.pts)), '最近の相手は出さない（CPU）');
  const loc2 = runBout(L.fightOpts(mk('kane').pts, b2.j.foe.pts, b2.j.seed, HONBASHO_STAGE));
  ok(loc2.winner === b2.j.win && (loc2.hash >>> 0) === b2.j.hash, 'CPU の取組も node と同じ');

  // 版がちがう・土俵がちがう・形がだめ
  T += 10;
  ok((await call('POST', '/v1/bout', { key: A.key, body: req(0, { ver: L.VER - 1 }) })).status === 409, '版がちがうと 409');
  ok((await call('POST', '/v1/bout', { key: A.key, body: req(0, { rikishi: bad }) })).status === 400, 'だめな形は 400');
  // 巡業：開催中の土俵だけ
  const now = T;
  const open = stagesOf(slotIndex(now * 1000));
  const shut = JUNGYO.pool.find((s) => !open.includes(s) && !stagesOf(slotIndex(now * 1000) - 1).includes(s));
  const jreq = (stage) => ({ mode: 'jungyo', slot: 0, stage, ver: L.VER, sp: L.stageSig(stage), rikishi: mk('kane') });
  if (shut) ok((await call('POST', '/v1/bout', { key: A.key, body: jreq(shut) })).status === 400, '開催していない土俵は 400');
  T += 10;
  const j1 = await call('POST', '/v1/bout', { key: A.key, body: jreq(open[0]) });
  ok(j1.status === 200 && j1.j.rate.after === j1.j.rate.before && j1.j.room.jun.w + j1.j.room.jun.l === 1, '巡業はレートが動かない ' + JSON.stringify(j1.j && j1.j.error));
  const loc3 = runBout(L.fightOpts(mk('kane').pts, j1.j.foe.pts, j1.j.seed, open[0]));
  ok(loc3.winner === j1.j.win && (loc3.hash >>> 0) === j1.j.hash, '巡業の取組も node と同じ（' + open[0] + '）');

  // ずれの知らせ（自分の取組だけ）
  ok((await call('POST', `/v1/bout/${b1.j.id}/mismatch`, { key: A.key, body: { win: 'b', hash: 1 } })).status === 200, 'ずれを送る');
  ok((await call('POST', `/v1/bout/${b1.j.id}/mismatch`, { key: B.key, body: { win: 'b', hash: 1 } })).status === 404, 'ほかの部屋の取組には送れない');

  // 預ける保存：gzip・32KBまで・5分に1回
  const sv = gzipSync(Buffer.from(JSON.stringify({ koban: 123, slots: [] })));
  ok((await call('PUT', '/v1/save', { key: A.key, raw: sv })).status === 200, '保存を預ける');
  ok((await call('PUT', '/v1/save', { key: A.key, raw: sv, now: T + 10 })).status === 429, '5分以内は 429');
  ok((await call('PUT', '/v1/save', { key: A.key, raw: Buffer.alloc(40000, 1), now: T + 400 })).status === 413, '32KB より大きいと 413');
  const g = await call('GET', '/v1/save', { key: A.key });
  ok(g.status === 200 && Buffer.compare(Buffer.from(g.buf), sv) === 0, '預けた保存を読む');

  // 古い物を消す（Cron と同じ）：90日より古い取組と、使われなくなった形
  const kanePts = mk('kane').pts;
  await call('PUT', '/v1/rikishi', { key: A.key, body: { slots: [mk('furiko'), null, null] }, now: T + 20 });   // kane はもう力士にいない
  await call('POST', '/__test/cleanup', { now: T + 30 * 86400 });
  T += 30 * 86400 + 60;
  const b3 = await call('POST', '/v1/bout', { key: A.key, body: req(0, { rikishi: mk('furiko') }) });
  ok(b3.status === 200, '30日後も取れる');
  await call('POST', '/__test/cleanup', { now: T + 91 * 86400 });
  // 91日後：b1・b2・j1 は消え、kane の形も消える（furiko は力士にいるので残る）。消えたかは「同じ id のずれの知らせが 404」で見る
  ok((await call('POST', `/v1/bout/${b1.j.id}/mismatch`, { key: A.key, body: {}, now: T + 91 * 86400 })).status === 404, '90日より古い取組は消える');
  const left = execFileSync(wr, ['d1', 'execute', 'sumo-db', '--local', '--persist-to', persist, '--json', '--command', 'SELECT count(*) AS n FROM shapes; SELECT count(*) AS n FROM bouts; SELECT count(*) AS n FROM iplog;'], { cwd: srv, env, stdio: 'pipe' }).toString();
  const counts = JSON.parse(left).map((x) => x.results[0].n);
  ok(counts[1] === 0 && counts[2] === 0, '取組と IP の記録が消える ' + counts);
  ok(counts[0] === 3, '使われていない形が消える（のこり＝B の2体と A の振り子・' + counts[0] + '）');
  void kanePts;

  // ── #34：通報・ブロック・管理ページ・引き継ぎコード・データを消す ──
  const sql = (cmd) => JSON.parse(execFileSync(wr, ['d1', 'execute', 'sumo-db', '--local', '--persist-to', persist, '--json', '--command', cmd], { cwd: srv, env, stdio: 'pipe' }).toString());
  T += 92 * 86400;
  const S = (await call('POST', '/v1/room')).j;
  await call('PUT', '/v1/rikishi', { key: S.key, body: { slots: [mk('kusabi'), null, null] } });
  const Rs = [];
  for (let i = 0; i < 4; i++) Rs.push((await call('POST', '/v1/room')).j);
  // S だけが相手に出るように、ほかの部屋を止める（止めた部屋も自分は取れる）
  sql(`UPDATE rooms SET banned = 1 WHERE id != ${S.id}`);
  const kusabi = JSON.stringify(mk('kusabi').pts);
  const fightR = async (R) => { T += 10; return (await call('POST', '/v1/bout', { key: R.key, body: req(0, { rikishi: mk('kane') }) })).j; };
  const rb = [];
  for (let i = 0; i < 3; i++) rb.push(await fightR(Rs[i]));
  ok(rb.every((x) => JSON.stringify(x.foe.pts) === kusabi), '通報の前：相手は S の力士');
  ok((await call('POST', '/v1/report', { key: Rs[0].key, body: { bout: rb[0].id, reason: 'shape' } })).status === 200, '通報する');
  ok((await call('POST', '/v1/report', { key: Rs[0].key, body: { bout: rb[0].id, reason: 'name' } })).status === 200, '同じ部屋の2回目も 200（数えない）');
  ok((await call('POST', '/v1/report', { key: Rs[1].key, body: { bout: rb[0].id, reason: 'shape' } })).status === 404, 'ほかの部屋の取組は通報できない');
  const h1 = sql('SELECT hidden, reports FROM shapes WHERE reports > 0')[0].results[0];
  ok(h1.hidden === 1 && h1.reports === 1, '通報1つですぐかくれる（11/29 しょーくん） ' + JSON.stringify(h1));
  await call('POST', '/v1/report', { key: Rs[1].key, body: { bout: rb[1].id, reason: 'shape' } });
  await call('POST', '/v1/report', { key: Rs[2].key, body: { bout: rb[2].id, reason: 'name' } });
  const hs = sql('SELECT hidden, reports FROM shapes WHERE reports > 0')[0].results[0];
  ok(hs.hidden === 1 && hs.reports === 3, '別々の部屋の通報を数える ' + JSON.stringify(hs));
  ok(JSON.stringify((await fightR(Rs[3])).foe.pts) !== kusabi, 'かくれた形は相手に出ない');
  ok((await call('GET', '/v1/reports/pending')).j.n === 1, '新しい通報の数');
  // 管理ページ
  ok((await call('GET', '/admin/api/reports')).status === 403, '合言葉なしは 403');
  const adm = (path, o = {}) => fetch(base + path, Object.assign({ headers: { 'x-admin-key': 'test-admin-key', 'content-type': 'application/json', 'x-test-now': String(T) } }, o)).then((r) => r.json());
  const list = await adm('/admin/api/reports');
  ok(list.reports.length === 1 && list.reports[0].n === 3 && list.reports[0].pts.length > 2 && list.reports[0].name && typeof list.d1 === 'number', '管理ページの一覧 ' + JSON.stringify(list).slice(0, 160));
  ok((await fetch(base + '/admin')).headers.get('content-type').includes('text/html'), '管理ページの画面');
  await adm('/admin/api/action', { method: 'POST', body: JSON.stringify({ shape: list.reports[0].shape, act: 'restore' }) });
  ok(JSON.stringify((await fightR(Rs[3])).foe.pts) === kusabi, 'もどすと、また相手に出る');
  ok(JSON.stringify((await fightR(Rs[0])).foe.pts) !== kusabi, '通報した部屋はブロック（もどしても当たらない）');
  const rep = sql('SELECT count(*) AS n, sum(from_room IS NULL AND room IS NULL AND name IS NULL) AS clean FROM reports')[0].results[0];
  ok(rep.n === 3 && rep.clean === 3, '済んだ通報は形のハッシュだけ ' + JSON.stringify(rep));
  // ブロックだけ（CPU の取組でも同じ返事）
  ok((await call('POST', '/v1/block', { key: Rs[3].key, body: { bout: rb[0].id } })).status === 404, 'ほかの部屋の取組はブロックできない');
  const lastR3 = (await fightR(Rs[3]));
  ok((await call('POST', '/v1/block', { key: Rs[3].key, body: { bout: lastR3.id } })).status === 200, 'ブロックする');
  // 消す
  T += 10;
  const rb4 = await fightR(Rs[1]);
  void rb4;
  await adm('/admin/api/action', { method: 'POST', body: JSON.stringify({ shape: list.reports[0].shape, act: 'remove' }) });
  ok(sql('SELECT hidden FROM shapes WHERE hash = X\'' + list.reports[0].shape + '\'')[0].results[0].hidden === 2, '消すと出なくなる');

  // 引き継ぎコード
  const code = (await call('POST', '/v1/code', { key: A.key })).j.code;
  ok(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(code), 'コードの形 ' + code);
  const sv2 = gzipSync(Buffer.from(JSON.stringify({ koban: 456, slots: [] })));
  const code2 = (await call('POST', '/v1/code', { key: A.key, raw: sv2 })).j.code;
  ok((await call('POST', '/v1/transfer', { body: { code } })).status === 404, '出し直すと前のコードは使えない');
  const tr = await call('POST', '/v1/transfer', { body: { code: ' ' + code2.toLowerCase().replace(/-/g, ' ') } });
  ok(tr.status === 200 && tr.j.id === A.id && tr.j.key && tr.j.save === true, '引き継ぐ（小文字・空白でも） ' + JSON.stringify(tr.j));
  ok((await call('GET', '/v1/me', { key: A.key })).status === 401, '古い端末の合鍵は切れる');
  ok((await call('GET', '/v1/me', { key: tr.j.key })).status === 200, '新しい合鍵で入れる');
  const g2 = await call('GET', '/v1/save', { key: tr.j.key });
  ok(g2.status === 200 && Buffer.compare(Buffer.from(g2.buf), sv2) === 0, 'コードといっしょに送った保存が引き継がれる（5分以内でも）');
  ok((await call('POST', '/v1/transfer', { body: { code: code2 } })).status === 404, '使ったコードは使えない');

  // データを消す
  const del = await call('DELETE', '/v1/room', { key: S.key });
  ok(del.status === 200 && (await call('GET', '/v1/me', { key: S.key })).status === 401, 'データを消すと部屋がなくなる');
  const leftS = sql(`SELECT (SELECT count(*) FROM rikishi WHERE room = ${S.id}) + (SELECT count(*) FROM saves WHERE room = ${S.id}) + (SELECT count(*) FROM bouts WHERE room = ${S.id} OR opp = ${S.id}) + (SELECT count(*) FROM reports WHERE room = ${S.id}) + (SELECT count(*) FROM blocks WHERE room = ${S.id} OR blocked = ${S.id}) AS n`)[0].results[0].n;
  ok(leftS === 0, 'その部屋の行がどの表にも残らない（' + leftS + '）');
  ok(sql('SELECT count(*) AS n FROM reports')[0].results[0].n === 3, '通報の記録（形のハッシュ）は残る');
} catch (e) {
  fails++;
  console.log('NG', e.stack || e);
  console.log(log.split('\n').filter((l) => /error|Error/.test(l)).slice(-10).join('\n'));
} finally {
  dev.kill('SIGTERM');
  rmSync(persist, { recursive: true, force: true });
}
console.log(fails ? `server NG ${fails}件` : `server OK（${checks}の確かめ）`);
process.exit(fails ? 1 : 0);
