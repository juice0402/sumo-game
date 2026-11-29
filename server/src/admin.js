// 管理ページ（しょーくんだけ・#34）：/admin。合言葉（Worker の秘密 ADMIN_KEY）は、この端末のこのタブの間だけ覚える
// 通報の一覧（形の絵・四股名・件数・日時）→「もどす」「消す」「部屋ごと止める」。D1 の大きさ（3GB をこえたら朱の帯）
export const ADMIN_HTML = `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>PAPER SUMO 管理</title>
<style>
:root{--sumi:#201E1B;--washi:#EEE9DE;--washi2:#cfc8b8;--dim:#9c9587;--shu:#AB392F;--kin:#B79A53;--line:#4a4640}
*{box-sizing:border-box}body{margin:0;background:var(--sumi);color:var(--washi);font:14px/1.6 system-ui,sans-serif;padding:16px;max-width:760px;margin:0 auto}
h1{font-size:22px;margin:4px 0 12px;letter-spacing:.1em}h1 small{font-size:12px;color:var(--kin);margin-left:8px;letter-spacing:0}
.box{border-top:5px double var(--washi2);padding-top:10px;margin-bottom:14px}
input{background:var(--washi);color:var(--sumi);border:0;border-radius:4px;padding:10px;font:inherit;width:100%}
button{background:none;color:var(--washi);border:0;border-bottom:2px solid var(--washi2);padding:6px 8px;font:inherit;cursor:pointer}
button.shu{color:var(--washi);background:var(--shu);border:0;border-radius:3px}button:disabled{opacity:.4}
.size{font-size:13px;color:var(--washi2)}.size.warn{background:var(--shu);color:var(--washi);padding:6px 10px}
.rep{display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px dashed var(--line)}
.rep svg{flex:0 0 60px;height:84px;background:#2b2925}.rep .w{flex:1;min-width:0}.rep b{font-size:17px}
.rep small{display:block;color:var(--dim);font-size:12px}.rep .acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:4px}
.tag{font-size:11px;color:var(--kin);border:1px solid var(--kin);padding:0 4px;margin-left:6px}
.msg{color:var(--kin);min-height:1.6em}
</style></head><body>
<h1>PAPER SUMO 管理<small>通報とデータの大きさ</small></h1>
<div class="box" id="login"><p>合言葉（Cloudflare の Worker「sumo-api」の秘密 ADMIN_KEY）</p><input id="key" type="password" autocomplete="current-password"><p><button class="shu" id="go">見る</button></p></div>
<div id="main" hidden>
  <p class="size" id="size"></p>
  <p class="msg" id="msg"></p>
  <div class="box"><div id="list"></div></div>
  <p><button id="reload">読みなおす</button> <button id="out">合言葉を忘れる</button></p>
</div>
<script>
const $ = (id) => document.getElementById(id);
let key = '';
try { key = sessionStorage.getItem('sumo-admin') || ''; } catch (e) {}
const api = (p, o = {}) => fetch(p, Object.assign({}, o, { headers: Object.assign({ 'x-admin-key': key, 'content-type': 'application/json' }, o.headers || {}) })).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j; });
const gb = (b) => (b / 1024 ** 3).toFixed(3) + ' GB';
const when = (t) => new Date(t * 1000).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
function shapeSvg(pts) {
  if (!pts) return '<svg viewBox="0 0 300 420"></svg>';
  return '<svg viewBox="-10 -10 320 440"><polygon points="' + pts.map((p) => p.join(',')).join(' ') + '" fill="#EEE9DE" stroke="#201E1B" stroke-width="3"/></svg>';
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function load() {
  $('msg').textContent = '';
  try {
    const j = await api('/admin/api/reports');
    $('login').hidden = true; $('main').hidden = false;
    try { sessionStorage.setItem('sumo-admin', key); } catch (e) {}
    const s = $('size');
    s.textContent = 'D1：' + gb(j.d1) + '（目安 ' + gb(j.warn) + '・料金の中は5GB）・部屋 ' + j.rooms;
    s.classList.toggle('warn', j.d1 > j.warn);
    const list = $('list');
    list.innerHTML = j.reports.length ? '' : '<p>まだ通報はないよ</p>';
    for (const r of j.reports) {
      const d = document.createElement('div');
      d.className = 'rep';
      const st = r.hidden === 2 ? '消した' : r.hidden === 1 ? 'かくれている' : '出ている';
      d.innerHTML = shapeSvg(r.pts) + '<div class="w"><b>' + esc(r.name || '（名前なし）') + '</b>' + (r.cpu ? '<span class="tag">CPU</span>' : '') +
        '<small>通報 ' + r.n + '（形 ' + r.nShape + '・名前 ' + r.nName + '）・' + st + '・' + when(r.t) + '</small><div class="acts"></div></div>';
      const acts = d.querySelector('.acts');
      const add = (label, act, shu) => { const b = document.createElement('button'); b.textContent = label; if (shu) b.className = 'shu'; b.onclick = () => doAct(r.shape, act, b); acts.appendChild(b); };
      add('もどす', 'restore');
      if (!r.cpu) { add('消す', 'remove', true); add('部屋ごと止める', 'ban', true); }
      list.appendChild(d);
    }
  } catch (e) {
    $('login').hidden = false; $('main').hidden = true;
    $('msg').textContent = '';
    if (key) alert(e.message === 'no-admin-key' ? '合言葉がまだ Worker に入っていないよ' : '合言葉がちがうか、つながらないよ（' + e.message + '）');
  }
}
async function doAct(shape, act, btn) {
  btn.disabled = true;
  try { await api('/admin/api/action', { method: 'POST', body: JSON.stringify({ shape, act }) }); $('msg').textContent = 'できたよ'; await load(); }
  catch (e) { btn.disabled = false; $('msg').textContent = 'できなかった（' + e.message + '）'; }
}
$('go').onclick = () => { key = $('key').value.trim(); load(); };
$('key').onkeydown = (e) => { if (e.key === 'Enter') $('go').onclick(); };
$('reload').onclick = load;
$('out').onclick = () => { key = ''; try { sessionStorage.removeItem('sumo-admin'); } catch (e) {} location.reload(); };
if (key) load();
</script></body></html>`;
