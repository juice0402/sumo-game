// 巡業の特殊土俵の演出（11/29）：氷＝霜が張る・冷気が流れ落ちる・すべると氷がけずれる・細氷／激震＝砂ぼこり・はねる砂・ひび。
// 月＝立ちのぼる月の砂・着地でふわっと舞う砂・決着で星くず／ばね＝はずんだ所に墨の輪（波紋）／疾風＝風の筋と葉っぱ・飛びこみのうしろに風の筋（11/29 夜・ひかえめに）。
// 見た目だけで、物理にはさわらない：bout.js が毎こま tick(dt, s) をよぶ → 記録（s.rec.f）の前のこまから今のこまのあいだを読んで、
// トン（土俵の上の面の y が上がりはじめた）・ぶつかり・すべりを見つけ、演出を出す。数字は data/dohyofx.js、どの土俵かは data/dohyo.js の fx。
// 3D の中に置く（stage3d が作る）：土俵の上の面と横の面に重ねる透明の板（霜・ひび・すべった跡を canvas に描きためる）と、
// 粒（THREE.Points・まとめて1回で描く・深さで力士や土俵の前とうしろが正しく重なる）。粒は床と同じ座標（air を -ry ずらす＝土俵のトンでゆれない）。
// 残りの6つ（重石・ぬかるみ・小刻み・大うねり・押し・狭小）は ui/dohyofx-more.js（ここは、よぶだけ）。
import { DFX, DFX_LAND } from '../data/dohyofx.js';
import { LOOK } from '../data/look.js';
import { PHYS } from '../data/config.js';
import { playSfx } from './sound.js';
import { makeFace, frostSegs, drawFrost, drawCrack, drawNotch, drawStar, softSprite, fogSprite, chipSprite, lineSprite, waveSprite } from './dohyofx-paint.js';
import { createFxMore } from './dohyofx-more.js';

const rr = (a, b) => (b === undefined ? a[0] + Math.random() * (a[1] - a[0]) : a + Math.random() * (b - a));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rgb = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const JUMP = 24;   // これより多くこまがとんだら（取り直しでもどった・進めた）、あいだの演出は出さない

// 粒の shader：大きさは m（遠いほど小さく）・色と濃さは粒ごと。色はそのまま書く（変換しない）
const VERT = `attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
uniform float uScale; uniform float uMax;
varying float vAlpha; varying vec3 vColor;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(uMax, aSize * uScale / -mv.z);
  vAlpha = aAlpha; vColor = aColor;
}`;
const FRAG = `uniform sampler2D uTex; varying float vAlpha; varying vec3 vColor;
void main() {
  vec4 t = texture2D(uTex, gl_PointCoord);
  float a = t.a * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * t.rgb, a);
}`;

// 粒のたば。粒：{ x, y, z, vx, vy, vz, age, life, s0, s1（大きさ）, a（濃さ）, c（色）, grav, drag, fi（出てくる時間）, mode }
// mode：0 ふつう／1 冷気（土俵の上ではふちにそって流れ、外に出ると落ちて、床で広がる）／2 砂・かけら（上の面か床に落ちたら消える）／3 細氷（ちらつく）
// ／5 葉っぱ・紙切れ（上下にひらひら・大きさが変わって裏返って見える）
function makePool(THREE, tex, cap) {
  const geo = new THREE.BufferGeometry();
  const P3 = new Float32Array(cap * 3), S = new Float32Array(cap), A = new Float32Array(cap), C = new Float32Array(cap * 3);
  const att = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
  const at = [att(P3, 3), att(S, 1), att(A, 1), att(C, 3)];
  geo.setAttribute('position', at[0]); geo.setAttribute('aSize', at[1]); geo.setAttribute('aAlpha', at[2]); geo.setAttribute('aColor', at[3]);
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({ uniforms: { uTex: { value: tex }, uScale: { value: 600 }, uMax: { value: 256 } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  const list = [];
  let shown = 0;
  return {
    pts, list, mat,
    add(p) { if (list.length >= cap) list.shift(); list.push(p); },
    clear() { list.length = 0; shown = 0; geo.setDrawRange(0, 0); },
    step(dt, ry, W, H) {
      let n = 0;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        p.age += dt;
        if (p.age >= p.life) continue;
        const k = 1 / (1 + p.drag * dt);
        p.vx *= k; p.vz *= k;
        const inside = Math.abs(p.x) < W / 2 && Math.abs(p.z) < W / 2;
        if (p.mode === 1) {
          if (inside) { p.vy = 0; if (p.y < ry + 0.04) p.y = ry + 0.04; }
          else if (p.y > -H + 0.06) p.vy = Math.max(p.vy - p.grav * dt, -0.3);
          else { p.y = -H + 0.06; p.vy = 0; p.vx *= 1 + 0.5 * dt; p.vz *= 1 + 0.5 * dt; }
        } else if (p.mode !== 4) p.vy = p.vy * k - p.grav * dt + (p.mode === 5 ? Math.cos(p.age * p.tw + p.ph) * p.fl * dt : 0);
        if (p.mode !== 4) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
        if (p.mode === 2 && p.vy < 0 && ((inside && p.y < ry) || p.y < -H)) {   // 落ちた：そこで止まって薄れる（パッと消さない）
          p.y = inside ? ry : -H; p.vx = p.vy = p.vz = 0; p.mode = 4; p.out = p.age;
        }
        const e = p.age / p.life;
        let a = p.a * Math.min(1, p.age / p.fi) * (e > 0.55 ? (1 - e) / 0.45 : 1);
        if (p.mode === 4) { a *= 1 - (p.age - p.out) / DFX_LAND; if (a <= 0) continue; }
        if (p.fo !== undefined) { a *= 1 - (p.age - p.fo) / 0.9; if (a <= 0) continue; }   // 決着で止めて薄れる（大うねりの波の筋）
        if (p.mode === 3) { const s = Math.sin(p.age * p.tw + p.ph); a *= 0.2 + 0.8 * s * s * s * s; }
        const u = 1 - e;
        list[n] = p;
        P3[n * 3] = p.x; P3[n * 3 + 1] = p.y; P3[n * 3 + 2] = p.z;
        S[n] = p.s0 + (p.s1 - p.s0) * (1 - u * u);
        if (p.mode === 5) S[n] *= 0.5 + 0.5 * Math.abs(Math.sin(p.age * p.tw * 1.7 + p.ph));
        A[n] = a;
        C[n * 3] = p.c[0]; C[n * 3 + 1] = p.c[1]; C[n * 3 + 2] = p.c[2];
        n++;
      }
      list.length = n;
      if (n || shown) { for (const x of at) x.needsUpdate = true; }
      shown = n;
      geo.setDrawRange(0, n);
    },
    free() { geo.dispose(); mat.dispose(); tex.dispose(); },
  };
}

export function createDohyoFx(THREE) {
  const air = new THREE.Group();   // 粒（床と同じ座標）
  air.visible = false;
  const v2 = new THREE.Vector2();
  let soft = null, fog = null, hard = null, line = null, wave = null, maxPt = 0;   // 粒のたば：丸いもや・横に長いもや（冷気・床の砂ぼこり）・かけらと砂・風の筋・波の筋
  let kind = null, cfg = null, W = 2.8, H = 0.7, tawara = 1.29;
  let top = null, side = null, planes = [], res = [], rings = [];
  let fTop = [], fSide = [], iTop = 0, iSide = 0, cracks = [], carry = 0;
  let prev = -1, wasPlay = false, lastTouch = -1e9, ended = false, ryNow = 0, mistAcc = 0, dustAcc = 0, chipAcc = [0, 0];
  let airH = [0, 0], landAt = [-1e9, -1e9], fastOn = [0, 0], lungeAt = [-1e9, -1e9], windDir = 1;   // 着地（月・ばね）と飛びこみ（疾風）
  let ride = false;   // 粒を土俵の座標で動かす（data の ride・氷）。ふだんは床の座標（土俵だけがトンと上がる）
  const base = () => (ride ? 0 : ryNow);   // 粒の座標での上の面の高さ
  const pools = () => [soft, fog, hard, line, wave];

  const add = (pool, o) => pool.add(Object.assign({ vx: 0, vy: 0, vz: 0, age: 0, grav: 0, drag: 0, fi: 0.05, mode: 0, a: 1 }, o));
  const more = createFxMore({   // 残りの6つ（dohyofx-more.js）に、ここの中身を読ませる窓
    get kind() { return kind; }, get cfg() { return cfg; }, get W() { return W; }, get H() { return H; }, get tawara() { return tawara; },
    base, add: (pool, o) => add(pool, o), footAt: (f, o, i, ol) => footAt(f, o, i, ol), pool: (n) => ({ soft, fog, hard, line, wave })[n],
  });
  const alive = () => !!kind && (pools().some((p) => p.list.length > 0) || rings.some((q) => q.on));

  function freeFaces() {
    for (const m of planes) if (m.parent) m.parent.remove(m);
    planes = []; rings = [];
    for (const o of res.splice(0)) o.dispose();
    if (top) top.free();
    if (side) side.free();
    top = side = null;
  }

  // 土俵を作ったとき（stage3d の setDohyo から）：id＝data/dohyo.js の fx・group＝土俵・P＝その取組の物理の数（土俵の大きさ）
  function build(id, group, P) {
    freeFaces();
    kind = DFX[id] ? id : null;
    cfg = kind ? DFX[kind] : null;
    ride = !!(cfg && cfg.ride);
    air.visible = !!kind;
    if (soft) for (const p of pools()) p.clear();
    if (!kind) return;
    // 床は深さを書かない：床の近くのもや・砂ぼこりの下半分が床で切られて、下のふちがパツッと消えて見えていた（11/29。床は土俵ごとに作りなおす）
    const fl = group.userData && group.userData.floor;
    if (fl) fl.material.depthWrite = false;
    if (!soft) {
      soft = makePool(THREE, softSprite(THREE), 160);
      fog = makePool(THREE, fogSprite(THREE), 200);
      hard = makePool(THREE, chipSprite(THREE), 260);
      line = makePool(THREE, lineSprite(THREE), 40);
      wave = makePool(THREE, waveSprite(THREE), 12);
      air.add(wave.pts, fog.pts, soft.pts, hard.pts, line.pts);
    }
    W = 2 * P.ringHalf; H = P.ringDepth; tawara = P.tawara || P.ringHalf;
    if (kind === 'bane') {   // ばね：輪（波紋）を6つ用意して使いまわす（土俵の上の面にのせる＝土俵といっしょに動く）
      const R = cfg.ring, g = new THREE.RingGeometry(1 - R.w, 1, 64);
      res.push(g);
      for (let i = 0; i < 6; i++) {
        const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(R.color), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
        res.push(m);
        const me = new THREE.Mesh(g, m);
        me.rotation.x = -Math.PI / 2; me.position.y = 0.003; me.visible = false;
        planes.push(me); group.add(me);
        rings.push({ mesh: me, on: false, age: 0, life: 1, r: 0, a: 0 });
      }
    }
    if (kind !== 'kori' && kind !== 'gekishin') { reset(); return; }   // 霜・ひびの板がいるのは氷と激震だけ
    top = makeFace(THREE, 1024, 512, W, W);
    side = makeFace(THREE, 1024, Math.round((1024 * H) / W), W, H);
    const mat = (face, glow) => {
      const m = new THREE.MeshLambertMaterial({ map: face.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      m.emissive = new THREE.Color(0xffffff); m.emissiveMap = face.tex; m.emissiveIntensity = glow;   // 少し自分で光らせる（暖かい光で霜が黄ばまないように）
      res.push(m);
      return m;
    };
    const plane = (w, h, m) => {
      const g = new THREE.PlaneGeometry(w, h);
      res.push(g);
      const me = new THREE.Mesh(g, m);
      me.receiveShadow = true;
      planes.push(me);
      group.add(me);
      return me;
    };
    plane(W, W, mat(top, 0.35)).rotation.x = -Math.PI / 2;   // 上の面（板の上＝奥）
    const sm = mat(side, 0.45);   // 横の面の4つは同じ板
    for (const [x, z, a] of [[0, W / 2, 0], [W / 2, 0, Math.PI / 2], [0, -W / 2, Math.PI], [-W / 2, 0, -Math.PI / 2]]) {
      const me = plane(W, H, sm);
      me.position.set(x, -H / 2, z);
      me.rotation.y = a;
    }
    reset();
  }

  // 取組のはじめ（bout の start）：板と粒を消して、霜の枝を作りなおす
  function reset() {
    prev = -1; wasPlay = false; lastTouch = -1e9; ended = false; carry = 0; chipAcc = [0, 0]; mistAcc = dustAcc = 0; cracks = [];
    fTop = []; fSide = []; iTop = iSide = 0;
    airH = [0, 0]; landAt = [-1e9, -1e9]; fastOn = [0, 0]; lungeAt = [-1e9, -1e9];
    if (!kind) return;
    for (const p of pools()) p.clear();
    for (const q of rings) { q.on = false; q.mesh.visible = false; }
    if (top) { top.clear(); side.clear(); }
    ryNow = 0;
    if (kind === 'kori') {
      makeFrost();
      for (let i = 0; i < 26; i++) mistEdge(true);   // はじめから少し漂っている（演出を短くでもすぐ見える）
    } else if (kind === 'tsuki') {
      for (let i = 0; i < cfg.mote.pre; i++) mote(true);
    } else if (kind === 'hayate') {
      windDir = Math.random() < 0.5 ? -1 : 1;   // 風の向きは取組ごとにくじ
      for (let i = 0; i < cfg.wind.pre; i++) gust(true);
      for (let i = 0; i < cfg.scrap.pre; i++) scrap(true);
    } else if (more.has(kind)) more.reset();
  }

  // 月：立ちのぼる月の砂（ゆっくり・ちらつかない）
  function mote(pre) {
    const M = cfg.mote, life = rr(M.life), age = pre ? rr(0, life * 0.7) : 0, vy = rr(M.rise), s = rr(M.size);
    add(soft, { x: rr(-2.2, 2.2), y: rr(-0.6, 1.2) + vy * age, z: rr(-1, 1.6), vx: rr(-0.02, 0.02), vy, age, life, s0: s, s1: s, a: M.alpha * rr(0.5, 1), c: rgb(M.color), fi: 1.0, mode: 0 });
  }
  // 疾風：風の筋（筆の払いのような細い線が、横に流れる。向きは windDir）
  function gust(pre) {
    const G = cfg.wind, sp = rr(G.speed) * windDir, life = 6 / Math.abs(sp), age = pre ? rr(0, life * 0.6) : 0, len = rr(G.len);
    add(line, { x: -windDir * 2.4 + sp * age, y: rr(-0.4, 1.5), z: rr(-1, 1.6), vx: sp, age, life, s0: len, s1: len * 1.15, a: G.alpha * rr(0.6, 1), c: rgb(G.color), fi: 0.2, mode: 0 });
  }
  // 疾風：葉っぱ・紙切れ（ひらひら・風に流れる）。x・y をわたすとそこから（決着）
  function scrap(pre, x, y) {
    const S = cfg.scrap, sp = rr(S.speed) * windDir, life = 6.5 / Math.abs(sp), age = pre ? rr(0, life * 0.6) : 0, s = rr(S.size);
    add(hard, { x: (x === undefined ? -windDir * 2.5 : x) + sp * age, y: y === undefined ? rr(0.05, 1.3) : y, z: rr(-0.6, 1.4), vx: sp, vy: rr(-0.05, 0.1), age, life, s0: s, s1: s, a: 0.95, c: rgb(pick(S.colors)), grav: 0.15, drag: 0.05, fi: 0.2, mode: 5, tw: rr(2, 4), ph: Math.random() * 6.3, fl: rr(0.3, 0.7) });
  }

  // 霜の枝：上の面の4つのふち（手前を多め＝真横から見える）・横の面の上のふち（多め）と下のふちと角から（数は data の top・side・いまはどちらも 0＝霜は出さない）
  function makeFrost() {
    const F = cfg.frost, rnd = Math.random, h = W / 2, sT = [], sS = [];
    for (let i = 0; i < F.top; i++) {
      const r = rnd(), u = rr(-h + 0.04, h - 0.04), L = F.reachTop * rr(0.45, 1), j = (rnd() - 0.5) * 0.9;
      if (r < 0.4) sT.push({ x: u, y: h + 0.01, a: -Math.PI / 2 + j, L });
      else if (r < 0.6) sT.push({ x: u, y: -h - 0.01, a: Math.PI / 2 + j, L });
      else if (r < 0.8) sT.push({ x: -h - 0.01, y: u, a: j, L });
      else sT.push({ x: h + 0.01, y: u, a: Math.PI + j, L });
    }
    for (let i = 0; i < F.side; i++) {
      const r = rnd(), u = rr(-h + 0.03, h - 0.03), L = F.reachSide * rr(0.4, 1), j = (rnd() - 0.5) * 0.9;
      if (r < 0.72) sS.push({ x: u, y: -0.006, a: Math.PI / 2 + j, L });
      else if (r < 0.9) sS.push({ x: u, y: H + 0.006, a: -Math.PI / 2 + j, L: L * 0.6 });
      else { const s = rnd() < 0.5 ? -1 : 1; sS.push({ x: s * (h + 0.006), y: rr(0.05, H - 0.05), a: (s < 0 ? 0 : Math.PI) + j * 0.8, L: L * 0.7 }); }
    }
    fTop = frostSegs(sT, rnd);
    fSide = frostSegs(sS, rnd);
  }
  function frostGrow(s) {
    if (iTop >= fTop.length && iSide >= fSide.length) return;
    const F = cfg.frost, T = (s.t - F.at) / (s.short ? F.secShort : F.sec);
    if (T <= 0) return;
    let a = iTop, b = iSide;
    while (a < fTop.length && fTop[a].t <= T) a++;
    while (b < fSide.length && fSide[b].t <= T) b++;
    drawFrost(top, fTop, iTop, a, F.white, F.shade, 1);
    drawFrost(side, fSide, iSide, b, F.white, F.shade, 0);
    iTop = a; iSide = b;
  }

  // 冷気：上の面のふちの少し内がわから外へ。ふちをこえると落ちる（mode 1）。2割は床にたまった冷気（手前の下）
  function mistEdge(pre) {
    const M = cfg.mist, h = W / 2, r = Math.random(), d = M.drift * rr(0.5, 1.3);
    let x, z, vx = rr(-0.02, 0.02), vz = rr(-0.02, 0.02), y = base() + 0.05;
    if (r < 0.2) { x = rr(-h, h); z = h + rr(0.02, 0.3); y = -H + 0.06; vz = d * 0.6; }
    else if (r < 0.55) { x = rr(-h, h); z = h - rr(0, 0.2); vz = d; }
    else if (r < 0.7) { x = rr(-h, h); z = -h + rr(0, 0.2); vz = -d; }
    else { const s = r < 0.85 ? -1 : 1; x = s * (h - rr(0, 0.2)); z = rr(-h, h); vx = s * d; }
    const life = rr(M.life), age = pre ? rr(0, life * 0.6) : 0;
    add(fog, { x: x + vx * age, y, z: z + vz * age, vx, vz, age, life, s0: M.size[0] * rr(0.7, 1.2), s1: M.size[1] * rr(0.6, 1.1), a: M.alpha * rr(0.5, 1), c: rgb(M.color), grav: M.sink, drag: 0.15, fi: 0.6, mode: 1 });
  }
  // 細氷：ゆっくり落ちながらちらつく小さな粒
  function sparkle() {
    const D = cfg.dust;
    add(hard, { x: rr(-2.3, 2.3), y: rr(0.25, 1.9), z: rr(-1, 1.8), vx: rr(-0.03, 0.03), vy: -rr(0.03, 0.08), life: rr(D.life), s0: rr(D.size), s1: rr(D.size), a: 0.9, c: rgb(D.color), fi: 0.3, mode: 3, tw: rr(3, 7), ph: Math.random() * 6.3 });
  }
  // 氷のかけら（すべった・ぶつかった・決着）
  function chip(x, y, z, vx, vy, vz) {
    const K = cfg.chip, s = rr(K.size);
    add(hard, { x, y, z, vx, vy, vz, life: rr(K.life) * 1.6, s0: s, s1: s * 0.7, a: 0.95, c: rgb(Math.random() < 0.5 ? K.color : '#DCEFF5'), grav: 6, drag: 0.6, fi: 0.02, mode: 2 });
  }
  // 小さなもや（冷気のひとふき・砂ぼこりのひとふき）
  function puff(x, y, z, vx, vy, vz, s0, s1, a, color, life, drag = 2.5, pool = soft) {
    add(pool, { x, y, z, vx, vy, vz, life, s0, s1, a, c: rgb(color), grav: -0.04, drag, fi: 0.08, mode: 0 });
  }
  function grain(x, y, z, vx, vy, vz) {
    const G = cfg.grain;
    add(hard, { x, y, z, vx, vy, vz, life: 2.5, s0: rr(G.size), s1: rr(G.size), a: 1, c: rgb(pick(G.colors)), grav: 9.8, drag: 0.3, fi: 0.01, mode: 2 });
  }
  // 砂ぼこり：土俵の下（床とのすきま）から外へ。k＝トンの強さ
  function baseDust(k, n) {
    const D = cfg.dust, h = W / 2, sp = D.speed * Math.min(2.2, k);
    for (let i = 0; i < n; i++) {
      const r = Math.random(), life = rr(D.life), s0 = D.size[0] * rr(0.8, 1.2), s1 = D.size[1] * rr(0.6, 1.1) * Math.min(1.6, 0.6 + 0.4 * k);
      const a = D.alpha * rr(0.6, 1) * Math.min(1, 0.5 + 0.3 * k), c = pick(D.colors);
      if (r < 0.5) { const x = rr(-h, h); puff(x, -H + 0.04, h + 0.03, (x / W) * sp * 0.6 + rr(-0.1, 0.1), rr(0.05, 0.25) * k, sp * rr(0.4, 1), s0, s1, a, c, life, 2.2, fog); }
      else { const s = r < 0.75 ? -1 : 1; puff(s * (h + 0.03), -H + 0.04, rr(-h, h + 0.1), s * sp * rr(0.4, 1), rr(0.05, 0.25) * k, rr(-0.15, 0.15), s0, s1, a, c, life, 2.2, fog); }
    }
  }

  // ひび：トンが強いほど、のびる・ふえる（data の crack）
  function crackStep() {
    const C = cfg.crack;
    let nTop = 0, nSide = 0;
    const live = [], liveSide = [];
    for (const c of cracks) { if (c.face === top) nTop++; else nSide++; if (!c.done) { live.push(c); if (c.face === side) liveSide.push(c); } }
    const canNew = nTop < C.maxTop || nSide < C.maxSide;
    if (canNew && (!live.length || Math.random() < C.newRate)) { newCrack(nTop, nSide); return; }
    if (live.length) growCrack(pick(liveSide.length && Math.random() < C.side ? liveSide : live));   // のばすのも横の面を多めに（真横から見える）
  }
  function newCrack(nTop, nSide) {
    const C = cfg.crack, h = W / 2, j = () => rr(-0.45, 0.45);
    let c;
    if (nSide < C.maxSide && (nTop >= C.maxTop || Math.random() < C.side)) {   // 横の面：上のふちから下へ（ときどき下から上へ）
      const up = Math.random() < 0.25, a = (up ? -Math.PI / 2 : Math.PI / 2) + j();
      c = { face: side, x: rr(-h + 0.08, h - 0.08), y: up ? H : 0, a };
    } else {   // 上の面：ふちから内へ・俵のあたりから。真横からは奥行きがつぶれて見えるので、左右へ走るひびを多めに
      const r = Math.random();
      let x, y, a;
      if (r < 0.25) { x = rr(-h + 0.1, h - 0.1); y = h; a = -Math.PI / 2 + rr(-0.9, 0.9); }
      else if (r < 0.5) { x = -h; y = rr(-h + 0.1, h - 0.1); a = j(); }
      else if (r < 0.75) { x = h; y = rr(-h + 0.1, h - 0.1); a = Math.PI + j(); }
      else { const t = Math.random() * Math.PI * 2; x = Math.cos(t) * tawara; y = Math.sin(t) * tawara; a = t + (Math.random() < 0.5 ? Math.PI : 0) + j(); }
      c = { face: top, x, y, a };
    }
    c.base = c.a; c.len = 0; c.max = rr(C.maxLen); c.w = rr(C.w); c.done = false;
    cracks.push(c);
    if (c.face === side) drawNotch(side, c.x, c.y, c.a, c.w * 1.6, C.ink, 0);   // ふちが欠ける
    growCrack(c);
  }
  function growCrack(c) {
    const C = cfg.crack, h = W / 2, st = rr(C.step);
    c.a += (Math.random() - 0.5) * 0.9;
    c.a = c.a * 0.75 + c.base * 0.25;
    let nx = c.x + Math.cos(c.a) * st, ny = c.y + Math.sin(c.a) * st;
    const top_ = c.face === top, y0 = top_ ? -h : 0, y1 = top_ ? h : H;
    if (nx < -h || nx > h || ny < y0 || ny > y1) { nx = Math.max(-h, Math.min(h, nx)); ny = Math.max(y0, Math.min(y1, ny)); c.done = true; }
    const w = c.w * (1 - (0.6 * c.len) / c.max);
    drawCrack(c.face, c.x, c.y, nx, ny, w, C.ink, C.lip, top_ ? 1 : 0);
    c.len += st; c.x = nx; c.y = ny;
    if (c.len >= c.max) c.done = true;
    if (!c.done && Math.random() < C.branch && cracks.length < C.maxTop + C.maxSide) {   // 枝わかれ
      cracks.push({ face: c.face, x: c.x, y: c.y, a: c.a + (Math.random() < 0.5 ? -1 : 1) * rr(0.5, 1), base: c.base, len: 0, max: (c.max - c.len) * 0.6, w: w * 0.7, done: false });
    }
    // 割れたところから砂がこぼれる（横の面は手前の面だけ）
    const D = cfg.dust;
    if (top_) {
      for (let i = 0; i < 2; i++) grain(nx, base() + 0.01, ny, rr(-0.2, 0.2), rr(0.3, 0.8), rr(-0.2, 0.2));
      puff(nx, base() + 0.03, ny, 0, 0.1, 0.05, 0.06, 0.22, D.alpha * 0.6, pick(D.colors), 0.9);
    } else {
      for (let i = 0; i < 2; i++) grain(nx, base() - ny, h + 0.02, rr(-0.1, 0.1), rr(0, 0.3), rr(0.1, 0.4));
      puff(nx, base() - ny, h + 0.05, 0, 0.05, 0.12, 0.06, 0.22, D.alpha * 0.6, pick(D.colors), 0.9);
    }
  }

  // トン（i＝上がりはじめたこま）。強さ k は、ふつうの土俵のトン（PHYS.tapAmp）の何倍か＝激震ははじめから 1.5 倍くらい
  function onTap(i, s) {
    const f = s.rec.f, n = s.rec.n, P = s.phys;
    let peak = 0;
    for (let j = i; j < Math.min(n, i + 14); j++) peak = Math.max(peak, f[j * 8 + 6]);
    const k = peak / PHYS.tapAmp, h = W / 2;
    if (kind === 'kori') {   // 土俵の下から冷気が押し出される
      const M = cfg.mist;
      for (let m = 0; m < M.tap; m++) add(fog, { x: rr(-h, h), y: -H + 0.06, z: h + rr(0.02, 0.1), vx: rr(-0.03, 0.03), vz: M.drift * rr(1, 2.2), life: rr(M.life) * 0.6, s0: 0.14, s1: M.size[1] * 0.7, a: M.alpha * 0.8, c: rgb(M.color), grav: 0, drag: 0.4, fi: 0.15, mode: 1 });
      return;
    }
    if (kind !== 'gekishin') return;   // 月・ばね・疾風はトンでは何も出さない（トンは1秒に3回＝うるさくなる）
    const C = cfg.crack, G = cfg.grain, D = cfg.dust;
    baseDust(k, Math.round(D.per * k));
    if (k >= D.topK) {   // 強いトンは、上の面の手前からも砂ぼこりが立つ
      for (let m = 0, nt = Math.round(D.top * k); m < nt; m++) puff(rr(-h + 0.1, h - 0.1), base() + 0.03, h - rr(0, 0.5), rr(-0.15, 0.15), rr(0.1, 0.3) * k, rr(0, 0.2), 0.08, rr(0.25, 0.4), D.alpha * 0.55, pick(D.colors), rr(0.9, 1.5), 2.5);
    }
    for (let m = 0, ng = Math.round(G.per * k); m < ng; m++) {   // 上の面の砂がはねる（手前ほど多く）
      grain(rr(-h + 0.05, h - 0.05), base() + 0.005, h - Math.pow(Math.random(), 1.5) * W, rr(-0.25, 0.25), G.up * k * rr(0.4, 1), rr(-0.25, 0.25));
    }
    if (k >= C.startK) {
      carry += C.perTap * k * k;
      for (let m = 0; carry >= 1 && m < 10; m++) { carry -= 1; crackStep(); }
      carry = Math.min(carry, 1);
    }
    if (k >= cfg.rumble) playSfx('ton', { vol: Math.min(0.55, 0.16 * k), rate: 0.55 });   // 強いトンは低い「ゴン」を足す
  }

  // ぶつかった（氷：氷がはじける。0.35 秒より短い間のくり返しは出さない）
  function onTouch(i, s) {
    if (more.has(kind)) { more.touch(i, s); return; }
    if (kind !== 'kori' || (i - lastTouch) * s.phys.dt < 0.35) return;
    lastTouch = i;
    const f = s.rec.f, o = i * 8, x = (f[o] + f[o + 3]) / 2, y = (f[o + 1] + f[o + 4]) / 2 + 0.45 - (ride ? f[o + 6] : 0), M = cfg.mist;
    for (let m = 0; m < cfg.chip.hit; m++) chip(x, y, rr(-0.03, 0.03), rr(-0.9, 0.9), rr(0.1, 1.2), rr(-0.6, 0.6));
    for (let m = 0; m < 3; m++) puff(x, y, 0.05, rr(-0.5, 0.5), rr(-0.1, 0.3), rr(0, 0.3), 0.08, 0.35, 0.3, M.color, 0.9, 3);
  }

  // 氷の上をすべった：足（いちばん下の点）が上の面にふれたまま速く動いたら、かけらと跡
  const foot = [0, 0];
  function footAt(f, o, i, ol) {
    const x = f[o + i * 3], y = f[o + i * 3 + 1], rz = f[o + i * 3 + 2], c = Math.cos(rz), sn = Math.sin(rz);
    let bx = 0, by = Infinity;
    for (const p of ol) { const wy = y + p[0] * sn + p[1] * c; if (wy < by) { by = wy; bx = x + p[0] * c - p[1] * sn; } }
    foot[0] = bx; foot[1] = by;
    return foot;
  }
  function slide(a, b, s) {
    const f = s.rec.f, K = cfg.chip, h = W / 2;
    for (let i = 0; i < 2; i++) {
      const ol = (i ? s.lb : s.la).outline;
      const x0 = footAt(f, a * 8, i, ol)[0], q = footAt(f, b * 8, i, ol), x1 = q[0];
      if (q[1] - f[b * 8 + 6] > 0.02 || Math.abs(x1) > h - 0.02) { chipAcc[i] = 0; continue; }
      const y1 = q[1] - (ride ? f[b * 8 + 6] : 0);
      const dx = x1 - x0, dist = Math.abs(dx), sp = dist / ((b - a) * s.phys.dt);
      if (sp < K.speed) continue;
      chipAcc[i] += dist * K.per * Math.min(2, sp / 0.8);
      const dir = dx > 0 ? -1 : 1;   // うしろへ飛ばす
      for (; chipAcc[i] >= 1; chipAcc[i] -= 1) chip(x1, y1 + 0.005, rr(-1.5, 1.5) * LOOK.paperT, dir * rr(0.3, 1) * Math.min(1.5, sp), rr(0.35, 1), rr(-0.5, 0.5));
      if (Math.random() < dist * 5) puff(x1, y1 + 0.03, 0.04, dir * 0.2, 0.05, 0.1, 0.06, 0.3, 0.26, cfg.mist.color, 1.0);
    }
  }

  // 着地（月・ばね）：足が上の面から浮いた高さをおぼえて、また上の面にふれたら onLand（高く浮いたときだけ・gap 秒あける）
  function lands(a, b, s) {
    const f = s.rec.f, L = cfg.land || cfg.ring, h = W / 2, dt = s.phys.dt;
    for (let j = a + 1; j <= b; j++) {
      const o = j * 8, ry = f[o + 6];
      for (let i = 0; i < 2; i++) {
        const q = footAt(f, o, i, (i ? s.lb : s.la).outline), x = q[0], hh = q[1] - ry;
        if (Math.abs(x) > h - 0.02) { airH[i] = 0; continue; }
        if (hh > airH[i]) airH[i] = hh;
        if (hh < 0.006) {
          if (airH[i] > L.air && (j - landAt[i]) * dt >= L.gap) { landAt[i] = j; onLand(x, ride ? 0 : ry, airH[i]); }
          airH[i] = 0;
        }
      }
    }
  }
  function onLand(x, y, air) {
    if (kind === 'bane') { ring(x, air, 0); return; }
    if (more.has(kind)) { more.land(x, y, air); return; }
    const L = cfg.land, u = Math.min(1, (air - L.air) / (L.full - L.air)), n = Math.round(L.min + (L.max - L.min) * u);
    for (let m = 0; m < n; m++) {   // 月の砂：ふわっと高く舞って、ゆっくり落ちる（上の面に落ちたら薄れる）
      add(hard, { x: x + rr(-0.05, 0.05), y: y + 0.01, z: rr(-0.04, 0.06), vx: rr(-L.side, L.side), vy: rr(L.up) * (0.7 + 0.6 * u), vz: rr(-0.15, 0.25), life: 4, s0: rr(L.size), s1: rr(L.size), a: 0.95, c: rgb(pick(L.colors)), grav: L.grav, drag: 0.15, fi: 0.02, mode: 2 });
    }
    puff(x, y + 0.03, 0.04, rr(-0.12, 0.12), 0.05, rr(0, 0.08), 0.06, 0.28 + 0.12 * u, L.puff * (0.6 + 0.4 * u), pick(L.colors), 1.8, 1.4);
  }
  // ばね：墨の輪（大きい輪と、少し遅れて小さい輪）。土俵のふちから出ない大きさにする
  function ring(x, air, delay, big) {
    const R = cfg.ring, u = Math.min(1, Math.max(0, (air - R.air) / (R.full - R.air)));
    const r = Math.min(Math.max(0.05, W / 2 - Math.abs(x) - 0.03), big || R.r[0] + (R.r[1] - R.r[0]) * u);
    spawnRing(x, r, delay, R.alpha);
    spawnRing(x, r * R.secondR, delay + R.second, R.alpha * 0.8);
  }
  function spawnRing(x, r, delay, a) {
    let q = rings.find((o) => !o.on);
    if (!q) q = rings.reduce((p, o) => (o.age > p.age ? o : p));   // あいていなければ、いちばん古い輪
    q.on = true; q.r = r; q.age = -delay; q.life = cfg.ring.life; q.a = a;
    q.mesh.position.x = x; q.mesh.visible = false;
  }
  function ringStep(dt) {
    for (const q of rings) {
      if (!q.on) continue;
      q.age += dt;
      if (q.age < 0) continue;
      const t = q.age / q.life;
      if (t >= 1) { q.on = false; q.mesh.visible = false; continue; }
      const sc = Math.max(0.01, q.r * (0.15 + 0.85 * (1 - Math.pow(1 - t, 3))));   // はじめ速く、だんだんゆっくり広がる
      q.mesh.scale.set(sc, sc, 1);
      q.mesh.material.opacity = q.a * Math.pow(1 - t, 1.4);
      q.mesh.visible = true;
    }
  }
  // 飛びこみ（疾風）：体の速さが lunge.speed をこえた瞬間に、うしろへ風の筋
  function lunges(a, b, s) {
    const f = s.rec.f, Lg = cfg.lunge, dt = s.phys.dt;
    for (let j = Math.max(a + 1, 6); j <= b; j++) {
      for (let i = 0; i < 2; i++) {
        const o = j * 8 + i * 3, dx = f[o] - f[o - 48], v = Math.abs(dx) / (6 * dt);
        if (v > Lg.speed && !fastOn[i]) {
          fastOn[i] = 1;
          if ((j - lungeAt[i]) * dt >= Lg.gap) { lungeAt[i] = j; trail(f[o], f[o + 1] - (ride ? f[j * 8 + 6] : 0), dx > 0 ? 1 : -1); }
        } else if (v < Lg.speed * 0.5) fastOn[i] = 0;
      }
    }
  }
  function trail(x, y, dir) {
    const Lg = cfg.lunge, c = rgb(cfg.wind.color);
    for (let m = 0; m < Lg.n; m++) add(line, { x: x - dir * rr(0.15, 0.35), y: y + rr(0.2, 0.55), z: rr(-0.05, 0.12), vx: dir * rr(0.5, 0.9), life: rr(0.4, 0.55), s0: rr(0.35, 0.55), s1: rr(0.5, 0.7), a: Lg.alpha, c, drag: 1.5, fi: 0.04, mode: 0 });
  }

  // 毎こま（bout の frame から）。s：bout の取組の状態（rec・phys・idx・play・t・short・la・lb を読むだけ）
  function tick(dt, s) {
    if (!kind) return;
    const f = s.rec.f, cur = Math.floor(s.idx);
    ryNow = f[cur * 8 + 6];
    if (kind === 'kori') frostGrow(s);
    if (s.play) {
      if (!wasPlay || cur < prev || cur - prev > JUMP) prev = cur;
      for (let i = prev + 1; i <= cur; i++) {
        const o = i * 8;
        if (f[o + 6] > 1e-5 && f[o - 2] <= 1e-5) onTap(i, s);
        if (f[o + 7] && !f[o - 1]) onTouch(i, s);
      }
      if (kind === 'kori' && cur > prev) slide(prev, cur, s);
      if ((cfg.land || cfg.ring) && cur > prev) lands(prev, cur, s);   // 着地：月・ばね・重石・ぬかるみ・大うねり
      if (more.has(kind) && cur > prev) more.play(prev, cur, s);
      if (kind === 'hayate' && cur > prev) lunges(prev, cur, s);
    }
    prev = cur;
    wasPlay = s.play;
    if (!ended) {   // 流れつづける物（決着のあとは止めて、消えたら描くのを休む）
      if (kind === 'kori') {   // 冷気と細氷
        for (mistAcc += cfg.mist.rate * dt; mistAcc >= 1; mistAcc -= 1) mistEdge(false);
        for (dustAcc += cfg.dust.rate * dt; dustAcc >= 1; dustAcc -= 1) sparkle();
      } else if (kind === 'tsuki') {
        for (mistAcc += cfg.mote.rate * dt; mistAcc >= 1; mistAcc -= 1) mote(false);
      } else if (kind === 'hayate') {
        for (mistAcc += cfg.wind.rate * dt; mistAcc >= 1; mistAcc -= 1) gust(false);
        for (dustAcc += cfg.scrap.rate * dt; dustAcc >= 1; dustAcc -= 1) scrap(false);
      } else if (more.has(kind)) more.stream(dt);
    }
    const b0 = base();
    for (const p of pools()) p.step(dt, b0, W, H);
    if (rings.length) ringStep(dt);
  }

  // 決着（bout の ending から）：ついた所で氷のかけらが舞う（割れは描かない＝11/29）／砂ぼこりが舞って、ひびの星
  function end(r) {
    if (!kind) return;
    ended = true;
    if (more.has(kind)) more.stop();
    if (!r || !r.at) { if (r && more.has(kind)) more.endLoser(r); return; }
    const x = r.at.x, onTop = Math.abs(x) < W / 2 && r.at.y > ryNow - 0.05, y = r.at.y - (ride ? ryNow : 0);
    if (kind === 'kori') {
      const K = cfg.chip, M = cfg.mist;
      for (let m = 0; m < K.end; m++) chip(x, y + 0.02, rr(-0.05, 0.05), rr(-1, 1), rr(0.3, 1.5), rr(-0.7, 0.7));
      for (let m = 0; m < 5; m++) puff(x, y + 0.04, 0.05, rr(-0.6, 0.6), rr(0, 0.25), rr(0, 0.4), 0.1, 0.45, 0.32, M.color, 1.3, 2.5);
    } else if (kind === 'tsuki') {   // 月の砂がゆっくり舞って、星くずがちらつきながら立ちのぼる
      const L = cfg.land, E = cfg.end;
      for (let m = 0; m < E.puff; m++) puff(x, y + 0.04, rr(-0.05, 0.2), rr(-0.45, 0.45), rr(0.02, 0.15), rr(-0.1, 0.3), 0.1, rr(0.35, 0.55), L.puff * 1.2, pick(L.colors), rr(1.8, 2.6), 1.2);
      for (let m = 0; m < E.grain; m++) add(hard, { x, y: y + 0.02, z: rr(-0.05, 0.08), vx: rr(-0.5, 0.5), vy: rr(0.4, 1.0), vz: rr(-0.2, 0.3), life: 4, s0: rr(L.size), s1: rr(L.size), a: 0.95, c: rgb(pick(L.colors)), grav: L.grav, drag: 0.15, fi: 0.02, mode: 2 });
      for (let m = 0; m < E.star; m++) add(hard, { x: x + rr(-0.25, 0.25), y: y + rr(0.05, 0.5), z: rr(-0.1, 0.3), vx: rr(-0.08, 0.08), vy: rr(0.05, 0.22), life: rr(1.8, 2.8), s0: rr(0.03, 0.05), s1: rr(0.022, 0.035), a: 0.95, c: rgb(E.starColor), drag: 0.4, fi: 0.15, mode: 3, tw: rr(3, 6), ph: Math.random() * 6.3 });
    } else if (kind === 'bane') {   // ついた所から輪がいくつも
      if (onTop) for (let m = 0; m < cfg.ring.end; m++) ring(x, cfg.ring.full, m * 0.16, cfg.ring.r[1] * (1 - m * 0.12));
    } else if (kind === 'hayate') {   // ひとふきの風：ついた所から風の筋と葉っぱ
      const G = cfg.wind, E = cfg.end, c = rgb(G.color);
      for (let m = 0; m < E.wind; m++) add(line, { x: x + rr(-0.2, 0.2), y: y + rr(0.05, 0.7), z: rr(-0.1, 0.3), vx: windDir * rr(1.6, 2.6), life: rr(0.7, 1.1), s0: rr(0.4, 0.7), s1: rr(0.6, 0.9), a: G.alpha * 1.4, c, drag: 0.8, fi: 0.05, mode: 0 });
      for (let m = 0; m < E.scrap; m++) scrap(false, x + rr(-0.15, 0.15), y + rr(0.05, 0.4));
    } else if (more.has(kind)) more.end(x, y);
    else {
      const D = cfg.dust, C = cfg.crack;
      for (let m = 0; m < 9; m++) puff(x, y + 0.03, rr(-0.1, 0.25), rr(-0.8, 0.8), rr(0.05, 0.4), rr(-0.2, 0.6), 0.12, rr(0.4, 0.7), D.alpha, pick(D.colors), rr(1.4, 2.4), 2);
      for (let m = 0; m < 12; m++) grain(x, y + 0.02, rr(-0.05, 0.05), rr(-0.7, 0.7), rr(0.6, 1.6), rr(-0.3, 0.3));
      if (onTop) drawStar(top, x, 0, 0.24, 6, C.ink, C.lip, 0.016, 1);
    }
  }

  // 描く前（stage3d の render から）：粒の大きさの倍率・板を GPU へ（変わったときだけ・1秒に15回まで）
  function prerender(renderer, camera) {
    if (!kind) return;
    if (!maxPt) { const gl = renderer.getContext(), r = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE); maxPt = (r && r[1]) || 64; }
    renderer.getDrawingBufferSize(v2);
    const sc = (camera.projectionMatrix.elements[5] * v2.y) / 2;
    for (const p of pools()) { p.mat.uniforms.uScale.value = sc; p.mat.uniforms.uMax.value = maxPt; }
    if (!top) return;
    const now = performance.now();
    for (const fc of [top, side]) if (fc.dirty && !(now - (fc.at || 0) < 66)) { fc.tex.needsUpdate = true; fc.dirty = false; fc.at = now; }
  }

  return {
    air, build, reset, tick, end, prerender,
    setRy(ry) { air.position.y = ride ? 0 : -ry; },
    busy: () => alive() || (!!kind && !!top && (top.dirty || side.dirty || iTop < fTop.length || iSide < fSide.length)),
  };
}
