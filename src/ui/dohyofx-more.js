// 巡業の特殊土俵の演出・残りの6つ（11/29 夜 #47・ひかえめに）：ui/dohyofx.js が作って、よぶ（粒のたば・着地の見つけ方は dohyofx.js のもの）。
// 重石＝着地とぶつかりで低い砂けむり＋小石がはねてすぐ落ちる／ぬかるみ＝すべると泥のしずく・着地で泥のはね／小刻み＝ふちから砂がさらさら／
// 大うねり＝奥に波の筋・高い着地で白いしぶき／押し＝押しているあいだ足のうしろに土の粒／狭小＝俵にかかると砂がぱらっと。
// どれも記録の再生だけ（物理にさわらない）・トンでは出さない・音は足さない・流れる物は決着で止める。数字は data/dohyofx.js。
// k：dohyofx.js の中身を読む窓（kind・cfg・W・H・tawara・ride・base()・add(たば, 粒)・footAt・pool(名前)）
export const MORE = ['omoishi', 'nukarumi', 'kokizami', 'oouneri', 'oshi', 'kyosho'];

const rr = (a, b) => (b === undefined ? a[0] + Math.random() * (a[1] - a[0]) : a + Math.random() * (b - a));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rgb = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const rint = (a) => Math.round(rr(a[0] - 0.49, a[1] + 0.49));

export function createFxMore(k) {
  let acc = [0, 0], flow = 0, dir = 1, hitAt = -1e9, slipOn = [0, 0], slipAt = [-1e9, -1e9], edgeOn = [0, 0], edgeAt = [-1e9, -1e9];
  const has = (kind) => MORE.indexOf(kind) >= 0;
  const P = (n) => k.pool(n);

  function reset() {
    lastS = null; acc = [0, 0]; flow = 0; hitAt = -1e9; slipOn = [0, 0]; slipAt = [-1e9, -1e9]; edgeOn = [0, 0]; edgeAt = [-1e9, -1e9];
    const c = k.cfg;
    if (k.kind === 'kokizami') for (let i = 0; i < c.sand.pre; i++) sand(true);
    else if (k.kind === 'oouneri') {
      dir = Math.random() < 0.5 ? -1 : 1;   // 波の向きは取組ごとにくじ
      for (let i = 0; i < c.wave.pre; i++) wave(true);
    }
  }

  // ---- 粒 ----
  // 低い砂けむり（重石）：横に広がって、上には上がらない（横に長いもや）
  function lowDust(x, y, n, u, wide) {
    const D = k.cfg.dust;
    for (let m = 0; m < n; m++) {
      const s = m % 2 ? 1 : -1;
      k.add(P('fog'), { x: x + rr(-0.05, 0.05), y: y + 0.07, z: rr(-0.02, 0.1), vx: s * rr(D.speed) * (wide ? 1.4 : 1), vz: rr(0, 0.08), life: rr(D.life) * (wide ? 1.3 : 1), s0: D.size[0], s1: D.size[1] * rr(0.8, 1.15) * (wide ? 1.3 : 1), a: D.alpha * (0.6 + 0.4 * u), c: rgb(pick(D.colors)), grav: 0, drag: 2.2, fi: 0.06, mode: 0 });
    }
  }
  // かたい粒（小石・泥・しぶき・土）：上の面か床に落ちたら止まって薄れる（mode 2）
  function bit(x, y, z, vx, vy, vz, size, color, grav, drag = 0.25) {
    const s = rr(size);
    k.add(P('hard'), { x, y, z, vx, vy, vz, life: 2.5, s0: s, s1: s, a: 1, c: rgb(color), grav, drag, fi: 0.01, mode: 2 });
  }
  function stones(x, y, n) {
    const S = k.cfg.stone;
    for (let m = 0; m < n; m++) bit(x + rr(-0.04, 0.04), y + 0.01, rr(-0.03, 0.08), rr(-S.side, S.side), rr(S.up), rr(-0.15, 0.2), S.size, pick(S.colors), S.grav);
  }
  function mud(x, y, n, back) {
    const D = k.cfg.drop;
    for (let m = 0; m < n; m++) {
      const vx = back ? back * rr(0.15, D.side) : rr(-D.side, D.side);
      bit(x + rr(-0.03, 0.03), y + 0.01, rr(-0.03, 0.08), vx, rr(D.up), rr(-0.1, 0.25), D.size, pick(D.colors), D.grav);
    }
  }
  function spray(x, y, n) {
    const S = k.cfg.spray;
    for (let m = 0; m < n; m++) bit(x + rr(-0.04, 0.04), y + 0.01, rr(-0.03, 0.1), rr(-S.side, S.side), rr(S.up), rr(-0.1, 0.25), S.size, S.color, S.grav);
  }
  // さらさらこぼれる砂（小刻み・狭小）：ふちから横の面にそってゆっくり落ちる（drag で速くなりすぎない）。床に落ちたら薄れる
  function sift(x, z, vx, vz, S, big) {
    const s = rr(S.size) * (big ? 1.25 : 1);
    k.add(P('hard'), { x, y: k.base() + 0.003, z, vx, vy: -rr(0, 0.05), vz, life: 2.5, s0: s, s1: s, a: S.alpha || 0.9, c: rgb(pick(S.colors)), grav: S.grav, drag: S.drag, fi: 0.08, mode: 2 });
  }
  // 小刻み：上の面のふち（手前のふちが多め・左右のふちも）から
  function sand(pre, x0) {
    const S = k.cfg.sand, h = k.W / 2, r = Math.random();
    let x, z, vx = rr(-0.01, 0.01), vz = rr(-0.01, 0.01);
    if (x0 !== undefined || r < 0.7) { x = x0 !== undefined ? Math.max(-h + 0.04, Math.min(h - 0.04, x0 + rr(-0.25, 0.25))) : rr(-h + 0.05, h - 0.05); z = h + 0.03; vz = rr(0.04, 0.09); }
    else { const s = r < 0.85 ? -1 : 1; x = s * (h + 0.03); z = rr(-h + 0.1, h); vx = s * rr(0.04, 0.09); }
    sift(x, z, vx, vz, S, x0 !== undefined);
    if (pre) { const p = P('hard').list[P('hard').list.length - 1]; const a = rr(0, 0.5); p.age = a; p.y -= 0.6 * a; }
  }
  // 大うねり：奥の波の筋（ゆるい弧・ゆっくり横に流れる）
  function wave(pre) {
    const G = k.cfg.wave, sp = rr(G.speed) * dir, life = 6 / Math.abs(sp), age = pre ? rr(0, life * 0.7) : 0, len = rr(G.len);
    k.add(P('wave'), { x: -dir * 2.6 + sp * age, y: rr(0.25, 1.1), z: rr(-2.3, -1.7), vx: sp, age, life, s0: len, s1: len, a: G.alpha * rr(0.6, 1), c: rgb(G.color), fi: 1.2, mode: 0 });
  }
  function puffAt(x, y, colors, alpha, n, life) {
    for (let m = 0; m < n; m++) k.add(P('soft'), { x: x + rr(-0.05, 0.05), y: y + 0.03, z: rr(-0.1, 0.25), vx: rr(-0.6, 0.6), vy: rr(0.03, 0.25), vz: rr(-0.15, 0.4), life: rr(life[0], life[1]), s0: 0.1, s1: rr(0.35, 0.55), a: alpha * rr(0.7, 1), c: rgb(pick(colors)), grav: -0.04, drag: 2, fi: 0.08, mode: 0 });
  }

  // ---- 記録から見つける ----
  // 足（いちばん下の点）が上の面にふれているか。ふれていれば足の x（土俵の外なら null）
  function footOn(f, o, i, s) {
    const q = k.footAt(f, o, i, (i ? s.lb : s.la).outline), h = k.W / 2;
    if (Math.abs(q[0]) > h - 0.02 || q[1] - f[o + 6] > 0.012) return null;
    return q[0];
  }
  // 再生した記録のこま（a〜b）を見る：ぬかるみのすべり・押しの土・狭小の俵
  function play(a, b, s) {
    lastS = s;
    const kind = k.kind, f = s.rec.f, dt = s.phys.dt, c = k.cfg, y0 = k.base();
    if (kind !== 'nukarumi' && kind !== 'oshi' && kind !== 'kyosho') return;
    for (let j = Math.max(a + 1, 6); j <= b; j++) {
      const o = j * 8;
      for (let i = 0; i < 2; i++) {
        const x = footOn(f, o, i, s);
        if (kind === 'nukarumi') {   // すべる・ふんばる：足が面にふれたまま、体が速く動いた
          const dx = f[o + i * 3] - f[o - 48 + i * 3], v = Math.abs(dx) / (6 * dt), S = c.slip;
          if (x === null || v < S.speed) { if (v < S.speed * 0.6) slipOn[i] = 0; continue; }
          const back = dx > 0 ? -1 : 1;
          if (!slipOn[i] && (j - slipAt[i]) * dt >= S.gap) { slipAt[i] = j; mud(x, y0, S.burst, back); }
          slipOn[i] = 1;
          for (acc[i] += v * dt * S.per; acc[i] >= 1; acc[i] -= 1) mud(x, y0, 1, back);
        } else if (kind === 'oshi') {   // 押している：体どうしがふれて、足が面にある
          if (x === null || !f[o + 7]) continue;
          const K = c.kick, d = f[o + (1 - i) * 3] > f[o + i * 3] ? 1 : -1;   // 押している向き（相手のほう）
          for (acc[i] += K.rate * dt; acc[i] >= 1; acc[i] -= 1) bit(x - d * 0.03, y0 + 0.005, rr(-0.03, 0.08), -d * rr(K.back), rr(K.up), rr(-0.1, 0.2), K.size, pick(K.colors), K.grav, 0.3);
        } else {   // 狭小：足が俵にかかった（俵の内がわ near の幅）
          const E = c.edge, on = x !== null && Math.abs(x) > k.tawara - E.near && Math.abs(x) <= k.tawara;
          if (on && !edgeOn[i] && (j - edgeAt[i]) * dt >= E.gap) { edgeAt[i] = j; spill(x); }
          edgeOn[i] = on ? 1 : 0;
        }
      }
    }
  }
  // 狭小：俵のところから、土俵のふちへ砂がぱらっと（ふちから横の面にそって落ちる）
  function spill(x) {
    const E = k.cfg.edge, h = k.W / 2, sg = x > 0 ? 1 : -1, n = rint(E.n);
    for (let m = 0; m < n; m++) {
      if (m % 2) sift(sg * (h + 0.03), rr(-0.1, 0.5), sg * rr(0.05, 0.12), rr(-0.02, 0.04), E);
      else sift(x + sg * rr(0.02, h - Math.abs(x)), h + 0.03, sg * rr(0.02, 0.08), rr(0.04, 0.09), E);
    }
  }
  // ぶつかった（重石だけ）：ふれている足もとに低い砂けむりと小石
  function touch(i, s) {
    if (k.kind !== 'omoishi' || (i - hitAt) * s.phys.dt < k.cfg.hit.gap) return;
    hitAt = i;
    const f = s.rec.f, o = i * 8, y = k.base();
    for (let w = 0; w < 2; w++) { const x = footOn(f, o, w, s); if (x !== null) { lowDust(x, y, 2, 0.3); stones(x, y, 1); } }
  }
  // 着地（dohyofx.js の lands から・data の land の air より高く浮いたときだけ）
  function land(x, y, air) {
    const c = k.cfg, L = c.land, u = Math.min(1, Math.max(0, (air - L.air) / (L.full - L.air)));
    if (k.kind === 'omoishi') { lowDust(x, y, c.dust.n + Math.round(u * 2), u); stones(x, y, Math.round(c.stone.n[0] + (c.stone.n[1] - c.stone.n[0]) * u)); }
    else if (k.kind === 'nukarumi') mud(x, y, c.splash + Math.round(u * 2));
    else if (k.kind === 'oouneri') { spray(x, y, c.spray.n + Math.round(u * 2)); puffAt(x, y, [c.spray.color], 0.18, 1, [0.8, 1.1]); }
  }
  // 流れつづける物（決着の前だけ）
  function stream(dt) {
    const c = k.cfg;
    if (k.kind === 'kokizami') for (flow += c.sand.rate * dt; flow >= 1; flow -= 1) sand(false);
    else if (k.kind === 'oouneri') for (flow += c.wave.rate * dt; flow >= 1; flow -= 1) wave(false);
  }
  // 決着：1回だけ少し強く。x・y＝ついた所（粒の座標）
  function end(x, y) {
    const c = k.cfg, E = c.end;
    if (k.kind === 'omoishi') { lowDust(x, y, E.dust, 1, true); stones(x, y, E.stone); }
    else if (k.kind === 'nukarumi') mud(x, y, E);
    else if (k.kind === 'kokizami') for (let m = 0; m < E; m++) sand(false, x);
    else if (k.kind === 'oouneri') { spray(x, y, E.spray); puffAt(x, y, [c.spray.color], 0.2, 2, [1.0, 1.4]); } else if (k.kind === 'oshi' || k.kind === 'kyosho') {
      puffAt(x, y, E.colors, E.alpha, E.dust, [1.2, 2.0]);
      const G = k.kind === 'oshi' ? c.kick : c.edge;
      for (let m = 0; m < E.grain; m++) bit(x, y + 0.02, rr(-0.05, 0.05), rr(-0.6, 0.6), rr(0.5, 1.2), rr(-0.2, 0.3), G.size, pick(G.colors), 9.8, 0.3);
    }
  }
  // 決着（ついた所がなくても）：流れる物を止める。大うねりの波の筋は薄れて消える（新しく出すのは dohyofx.js の ended で止まる）
  // ついた所のない決着（倒れた・優勢）：負けた力士の足もとで（記録の最後のこま）
  let lastS = null;
  function endLoser(r) {
    const s = lastS;
    if (!s || !r.loser) return;
    const f = s.rec.f, o = (s.rec.n - 1) * 8, i = r.loser === 'b' ? 1 : 0, q = k.footAt(f, o, i, (i ? s.lb : s.la).outline);
    end(q[0], q[1] - f[o + 6]);
  }
  function stop() {
    if (k.kind === 'oouneri') for (const p of P('wave').list) if (p.fo === undefined) p.fo = p.age;
  }
  return { has, reset, play, touch, land, stream, end, endLoser, stop };
}
