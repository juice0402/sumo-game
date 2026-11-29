// 巡業の特殊土俵の演出（ui/dohyofx.js）の描きかた：土俵の面に重ねる透明の板（canvas）と、粒の絵。見た目だけ。
// 面の座標は m：上の面＝x（左右）と z（奥 -・手前 +）、横の面＝x と v（上のふち 0 から下へ）。

// 面の板：canvas に m で描く（setTransform で m → 画素）。dirty が立ったら dohyofx が GPU へ送る
export function makeFace(THREE, pxW, pxH, w, h) {
  const c = document.createElement('canvas');
  c.width = pxW; c.height = pxH;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const face = {
    c, g, tex, w, h, dirty: false,
    // 面のまん中が原点（上の面）か、上のふちのまん中が原点（横の面＝oy 0）
    begin(oy) { g.setTransform(pxW / w, 0, 0, pxH / h, pxW / 2, oy === 0 ? 0 : pxH / 2); g.lineCap = 'round'; g.lineJoin = 'round'; },
    clear() { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, pxW, pxH); face.dirty = true; },
    free() { tex.dispose(); },
  };
  return face;
}

// 霜の枝（窓につく霜のような羽：まがった幹の両がわに、先へ向いた短い枝・まわりに小さな結晶）。seeds：[{ x, y, a（のびる向き）, L（長さ） }]
// 返す：[{ x0, y0, x1, y1, w, t, d（0 幹・1 枝）, tip（幹の先） }]（t＝張りはじめから何割の時刻に現れるか・0〜1・t の順）
export function frostSegs(seeds, rnd) {
  const out = [], STEP = 0.012;
  for (const s of seeds) {
    const t0 = rnd() * 0.3, n = Math.max(2, Math.round(s.L / STEP)), span = (1 - t0) * 0.85, curve = (rnd() - 0.5) * 3, w = s.w || 0.008;
    let px = s.x, py = s.y, ang = s.a;
    for (let i = 0; i < n; i++) {
      ang += curve * STEP + (rnd() - 0.5) * 0.08;
      const nx = px + Math.cos(ang) * STEP, ny = py + Math.sin(ang) * STEP, u = (i + 1) / n, t = t0 + span * u;
      out.push({ x0: px, y0: py, x1: nx, y1: ny, w: w * (1 - 0.6 * u), t, d: 0, tip: i === n - 1 });
      const bl = s.L * 0.3 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), 0.8) * (0.7 + rnd() * 0.5);
      if (bl > 0.008) {
        for (const sd of [-1, 1]) {
          if (rnd() < 0.15) continue;
          const ba = ang + sd * (0.75 + rnd() * 0.3), mx = nx + Math.cos(ba) * bl * 0.55, my = ny + Math.sin(ba) * bl * 0.55;
          const bb = ba - sd * 0.25;
          out.push({ x0: nx, y0: ny, x1: mx, y1: my, w: w * 0.45, t: t + 0.03, d: 1 });
          out.push({ x0: mx, y0: my, x1: mx + Math.cos(bb) * bl * 0.45, y1: my + Math.sin(bb) * bl * 0.45, w: w * 0.3, t: t + 0.06, d: 1 });
        }
      }
      if (rnd() < 0.18) {   // 小さな結晶（六方の星）
        const r = 0.005 + rnd() * 0.008, off = (rnd() - 0.5) * s.L * 0.5, cx = nx + Math.cos(ang + Math.PI / 2) * off, cy = ny + Math.sin(ang + Math.PI / 2) * off, a0 = rnd();
        for (let k = 0; k < 3; k++) {
          const a = a0 + (k * Math.PI) / 3;
          out.push({ x0: cx - Math.cos(a) * r, y0: cy - Math.sin(a) * r, x1: cx + Math.cos(a) * r, y1: cy + Math.sin(a) * r, w: 0.0025, t: t + 0.05, d: 1 });
        }
      }
      px = nx; py = ny;
    }
  }
  out.sort((p, q) => p.t - q.t);
  return out;
}

// 霜の枝を描く（from〜to の番号だけ・前に描いた物に重ねていく）。幹のまわりに白いくもり → 影を少しずらして下に → 上に白 → 幹の先に六方の星
export function drawFrost(face, segs, from, to, white, shade, oy) {
  if (to <= from) return;
  const g = face.g;
  face.begin(oy);
  g.fillStyle = 'rgba(255,255,255,0.13)';
  for (let i = from; i < to; i++) {
    const s = segs[i];
    if (s.d) continue;
    g.beginPath(); g.arc(s.x1, s.y1, 0.02 + s.w, 0, Math.PI * 2); g.fill();
  }
  for (const [col, dx, dy] of [[shade, 0.002, 0.003], [white, 0, 0]]) {
    g.strokeStyle = col;
    for (let i = from; i < to; i++) {
      const s = segs[i];
      g.lineWidth = s.w;
      g.beginPath(); g.moveTo(s.x0 + dx, s.y0 + dy); g.lineTo(s.x1 + dx, s.y1 + dy); g.stroke();
    }
  }
  g.strokeStyle = white;
  g.lineWidth = 0.004;
  for (let i = from; i < to; i++) {
    const s = segs[i];
    if (!s.tip) continue;
    g.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3 + 0.3, r = 0.016;
      g.moveTo(s.x1 - Math.cos(a) * r, s.y1 - Math.sin(a) * r); g.lineTo(s.x1 + Math.cos(a) * r, s.y1 + Math.sin(a) * r);
    }
    g.stroke();
  }
  face.dirty = true;
}

// ひびの1区間：ぎざぎざに2つに折って、下がわにだけ細く明るいふち（割れ目の口が光を受ける）・上に墨。太さも少しずつ変える
export function drawCrack(face, x0, y0, x1, y1, w, ink, lip, oy) {
  const g = face.g, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const k = (Math.random() - 0.5) * 0.5 * L, mx = (x0 + x1) / 2 + nx * k, my = (y0 + y1) / 2 + ny * k;
  face.begin(oy);
  g.strokeStyle = lip; g.lineWidth = w * 0.7;
  g.beginPath(); g.moveTo(x0, y0 + w * 0.85); g.lineTo(mx, my + w * 0.85); g.lineTo(x1, y1 + w * 0.85); g.stroke();
  g.strokeStyle = ink;
  g.lineWidth = w * (0.85 + Math.random() * 0.3);
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(mx, my); g.stroke();
  g.lineWidth = w * (0.75 + Math.random() * 0.3);
  g.beginPath(); g.moveTo(mx, my); g.lineTo(x1, y1); g.stroke();
  face.dirty = true;
}

// 欠け：ひびのはじまり（ふち）に小さな三角の墨。a＝ひびの向き
export function drawNotch(face, x, y, a, r, ink, oy) {
  const g = face.g;
  face.begin(oy);
  g.fillStyle = ink;
  g.beginPath();
  g.moveTo(x - Math.sin(a) * r, y + Math.cos(a) * r);
  g.lineTo(x + Math.cos(a) * r * 1.4, y + Math.sin(a) * r * 1.4);
  g.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r);
  g.closePath(); g.fill();
  face.dirty = true;
}

// 割れの星（決着でついた所から放射状に）。返すのは描いた線の数
export function drawStar(face, x, y, r, n, ink, lip, w, oy) {
  for (let i = 0; i < n; i++) {
    let a = (i / n) * Math.PI * 2 + Math.random() * 0.5, px = x, py = y;
    const L = r * (0.5 + Math.random() * 0.6), steps = 4;
    for (let k = 0; k < steps; k++) {
      a += (Math.random() - 0.5) * 0.6;
      const nx = px + Math.cos(a) * (L / steps), ny = py + Math.sin(a) * (L / steps);
      drawCrack(face, px, py, nx, ny, w * (1 - k / (steps + 1)), ink, lip, oy);
      px = nx; py = ny;
    }
  }
}

// 粒の絵：やわらかいもや（白・いくつかのかたまりを重ねて、ふちはぼかす）
export function softSprite(THREE) {
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2, d = rnd() * N * 0.2, x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d, r = N * (0.14 + rnd() * 0.16);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, N, N);
  }
  g.globalCompositeOperation = 'destination-in';   // 四角いふちが見えないよう、外がわを消す
  const m = g.createRadialGradient(N / 2, N / 2, N * 0.18, N / 2, N / 2, N / 2);
  m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, N, N);
  return spriteTex(THREE, c);
}

// 粒の絵：横に長いもや（床をはう冷気・土俵の下から出る砂ぼこり）。softSprite と同じ作りで、たてをつぶす
export function fogSprite(THREE) {
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.setTransform(1, 0, 0, 0.42, 0, N * 0.29);
  for (let i = 0; i < 18; i++) {
    const a = rnd() * Math.PI * 2, d = rnd() * N * 0.24, x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d * 0.6, r = N * (0.13 + rnd() * 0.15);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, N, N / 0.42);
  }
  g.globalCompositeOperation = 'destination-in';
  const m = g.createRadialGradient(N / 2, N / 2, N * 0.16, N / 2, N / 2, N / 2);
  m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, -N, N, N * 4);
  return spriteTex(THREE, c);
}

// 粒の絵：かけら（白い小さな多角形・ふちに少し影）。色は粒ごとにかける
export function chipSprite(THREE) {
  const N = 32, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.beginPath();
  [[0.5, 0.12], [0.86, 0.38], [0.74, 0.84], [0.3, 0.9], [0.12, 0.46]].forEach(([x, y], i) => (i ? g.lineTo(x * N, y * N) : g.moveTo(x * N, y * N)));
  g.closePath();
  g.fillStyle = '#ffffff'; g.fill();
  g.strokeStyle = 'rgba(150,165,170,0.9)'; g.lineWidth = 2; g.stroke();
  return spriteTex(THREE, c);
}

// 粒の絵：風の筋（筆の払いのような細い線・まん中より少し前が太く、両はしは細く薄く）。疾風の土俵
export function lineSprite(THREE) {
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), x0 = 4, x1 = N - 4, y = N / 2, n = 24;
  const w = (t) => 3.2 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9);
  g.beginPath();
  for (let i = 0; i <= n; i++) { const t = i / n; g.lineTo(x0 + (x1 - x0) * t, y - w(t)); }
  for (let i = n; i >= 0; i--) { const t = i / n; g.lineTo(x0 + (x1 - x0) * t, y + w(t) * 0.55); }
  g.closePath();
  const gr = g.createLinearGradient(x0, 0, x1, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fill();
  return spriteTex(THREE, c);
}

// 波の筋（大うねり・11/29 夜 #47）：ゆるい弧の細い線（まん中が少し上・両はしは細く消える）
export function waveSprite(THREE) {
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), x0 = 4, x1 = N - 4, n = 32;
  const yc = (t) => N / 2 + 9 - 18 * Math.sin(Math.PI * t), w = (t) => 2.2 * Math.pow(Math.sin(Math.PI * t), 0.8);
  g.beginPath();
  for (let i = 0; i <= n; i++) { const t = i / n; g.lineTo(x0 + (x1 - x0) * t, yc(t) - w(t)); }
  for (let i = n; i >= 0; i--) { const t = i / n; g.lineTo(x0 + (x1 - x0) * t, yc(t) + w(t) * 0.7); }
  g.closePath();
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.fill();
  return spriteTex(THREE, c);
}

function spriteTex(THREE, c) {   // 色の変換はしない（粒の shader は色をそのまま書く）
  return new THREE.CanvasTexture(c);
}
