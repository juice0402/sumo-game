// 設定（11/28・issue #27）：音の大きさ（3段）・演出を短く・権利表記（全文は別のシート・利用規約などはリンク）・引き継ぎ（#34）・データを消す（2回たしかめる）
import { T } from '../data/text.js';
import { VOL, WIPE_WAIT, CONFIRM_GAP } from '../data/settings.js';
import { setVolume, playSfx } from './sound.js';
import { setMusicVolume } from './bgm.js';
import { adPrivacy, openAdPrivacy } from './ad.js';
import { addSub, TL } from './sub.js';
import { tj, curLang, setLang, langForced, LANGS, LANG_NAMES } from '../i18n/index.js';

// c：{ state, save, onWipe（Promise・だめなら理由のひとこと）, issueCode（Promise → コード）, transfer（コード → Promise） }
export function initSettei(c) {
  const { state } = c;
  const $ = (id) => document.getElementById(id);
  const applyVol = () => setVolume(VOL[state.vol]);
  applyVol();
  setMusicVolume(VOL[state.bgm]);   // 曲（11/30・効果音とは別に）

  // 切りかえ（えらんだ物に縦の朱の帯・.vseg）
  function seg(el, words, get, set) {
    const bs = [...el.querySelectorAll('button')];
    bs.forEach((b, i) => { b.textContent = words[i]; });
    const paint = () => bs.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === get())));
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || Number(b.dataset.v) === get()) return;
      set(Number(b.dataset.v));
      paint();
      c.save();
    });
    return paint;
  }
  const paintVol = seg($('st-vol'), T.vol, () => state.vol, (v) => {
    state.vol = v;
    applyVol();
    playSfx('ton', { vol: 0.75 });   // いまの大きさを聞かせる
  });
  const paintBgm = seg($('st-bgm'), T.vol, () => state.bgm, (v) => { state.bgm = v; setMusicVolume(VOL[v]); });
  const paintShort = seg($('st-short'), T.shortOpt, () => (state.short ? 1 : 0), (v) => { state.short = v === 1; });

  // データを消す：押すたびに「ほんとうに消す？」→「もう一度で消す」→ 消す。WIPE_WAIT 秒たつか画面を出なおすと最初にもどる
  const wipeBtn = $('st-wipe'), wipeName = wipeBtn.querySelector('b');
  // 権利表記とデータを消すの字の大きさは、いちばん長い字に合わせてそろえる（押して字が変わっても大きさは同じ）
  const wipeJa = tj('wipe'), nMax = Math.max(...wipeJa.map((w) => Array.from(w).length), Array.from(tj('html.rights')).length);
  for (const b of [wipeName, $('st-rights').querySelector('b'), $('st-lang').querySelector('b')]) b.style.setProperty('--n', String(nMax));
  let step = 0, timer = 0, stepAt = 0;
  // たしかめの次の1回は CONFIRM_GAP 秒あけてから（連打で「データを消す」を通らない・11/30）
  const tooSoon = (at) => performance.now() - at < CONFIRM_GAP * 1000;
  const paintWipe = () => {
    wipeName.textContent = wipeJa[step];
    addSub(wipeName, TL && T.wipe[step], 'in');
    wipeBtn.classList.toggle('on', step > 0);   // たしかめ中は列ごと朱
  };
  const resetWipe = () => { clearTimeout(timer); step = 0; paintWipe(); };
  wipeBtn.addEventListener('click', () => {
    if (step > 0 && tooSoon(stepAt)) return;
    clearTimeout(timer);
    stepAt = performance.now();
    if (step < T.wipe.length - 1) {
      step++;
      paintWipe();
      timer = setTimeout(resetWipe, WIPE_WAIT * 1000);
      return;
    }
    resetWipe();
    // サーバーの分も消す（#34）。つながらないときは、もう一度消すと端末の分だけ消す（app.js）
    Promise.resolve(c.onWipe()).catch((e) => note(String((e && e.message) || ''), true));
  });
  const noteEl = $('st-note'), noteBase = noteEl.textContent;
  function note(t, warn = false) { noteEl.textContent = t || noteBase; noteEl.classList.toggle('warn', !!(t && warn)); }

  // 引き継ぎ（#34）：コードを出す／コードで引き継ぐ（押すたびに「いまの保存が入れかわる」→「もう一度で引き継ぐ」→ 引き継ぐ）
  const hiki = $('s-hiki'), hkCode = $('hk-code'), hkIn = $('hk-input'), hkGo = $('hk-go');
  const hmsg = (id, t, warn = false) => { const el = $(id); el.textContent = t || ''; el.classList.toggle('warn', warn); };
  let hkStep = 0, hkTimer = 0, hkBusy = false, hkAt = 0;
  const paintGo = () => { hkGo.textContent = T.hiki.go[hkStep]; hkGo.classList.toggle('on', hkStep > 0); };
  const resetGo = () => { clearTimeout(hkTimer); hkStep = 0; paintGo(); };
  $('st-hiki').addEventListener('click', () => { resetGo(); hmsg('hk-imsg', ''); hmsg('hk-gmsg', ''); hiki.hidden = false; });
  $('hk-close').addEventListener('click', () => { hiki.hidden = true; resetGo(); });

  // あそび工房のロゴ（12/26・連絡 B8）：設定のいちばん下・ただの絵（押せない）。読めたときだけ出す＝読めなければ何も出さない。
  // SVG を字で読んで blob にしてから img に渡す（置き場所が SVG の種類を伝えなくても出る＝アプリ・点検の道具）。起動のじゃまをしないよう少しあとで読む（設定を開く前に済む＝出たあとで下の段が動かない）
  const kobo = $('st-kobo'), koboUrl = window.SUMO_ASSETS && window.SUMO_ASSETS.brand && window.SUMO_ASSETS.brand['kobo-logo'];
  if (kobo && koboUrl) setTimeout(() => {
    fetch(koboUrl).then((r) => { if (!r.ok && r.status !== 0) throw new Error(r.status); return r.text(); })
      .then((t) => {
        if (!/^\s*<svg[\s>]/.test(t)) return;
        kobo.addEventListener('load', () => { kobo.hidden = false; }, { once: true });
        kobo.src = URL.createObjectURL(new Blob([t], { type: 'image/svg+xml' }));
      }).catch(() => { /* 出さない */ });
  }, 1200);
  $('hk-issue').addEventListener('click', () => {
    if (hkBusy) return;
    hkBusy = true;
    hmsg('hk-imsg', '…');
    c.issueCode().then((code) => { hkCode.textContent = code; hkCode.hidden = false; hmsg('hk-imsg', T.hiki.issued); },
      (e) => hmsg('hk-imsg', (T.net[e && e.code]) || T.net.offline, true)).then(() => { hkBusy = false; });
  });
  hkGo.addEventListener('click', () => {
    if (hkBusy) return;
    const code = String(hkIn.value || '').toUpperCase().replace(/[\s\-ー－]/g, '');
    if (!/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{12}$/.test(code)) { resetGo(); hmsg('hk-gmsg', T.hiki.badCode, true); return; }
    if (hkStep > 0 && tooSoon(hkAt)) return;
    hkAt = performance.now();
    clearTimeout(hkTimer);
    if (hkStep < T.hiki.go.length - 1) { hkStep++; paintGo(); hkTimer = setTimeout(resetGo, WIPE_WAIT * 1000); return; }
    resetGo();
    hkBusy = true;
    hmsg('hk-gmsg', '…');
    c.transfer(code).then(() => hmsg('hk-gmsg', T.hiki.done), (e) => {
      const k = e && e.code;
      hmsg('hk-gmsg', k === 'code' ? T.hiki.noCode : k === 'tries' ? T.hiki.tries : T.net.offline, true);
    }).then(() => { hkBusy = false; });
  });

  // ことば（12/26）：いちばん上＝端末に合わせる（保存は null）・ほかは言語ごとの字で。いまえらんでいる物に朱の印。えらぶと保存して読みなおす
  const lang = $('s-lang'), lgList = $('lg-list');
  $('st-langnow').textContent = LANG_NAMES[curLang()] || curLang();
  for (const l of [null, ...LANGS]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ghost';
    if (l) b.lang = l;
    b.textContent = l ? LANG_NAMES[l] : T.langAuto;
    b.addEventListener('click', () => { if (l === state.lang && !langForced()) lang.hidden = true; else setLang(l); });
    lgList.appendChild(b);
  }
  $('st-lang').addEventListener('click', () => {
    [null, ...LANGS].forEach((l, i) => lgList.children[i].setAttribute('aria-pressed', String(l === state.lang)));
    lang.hidden = false;
  });
  $('lg-close').addEventListener('click', () => { lang.hidden = true; });

  // 利用規約・プライバシーポリシー・お問い合わせは ios-kobo のページへのリンク（a.lnk・場所は data/net.js の LINKS・app.js が入れる）

  // 権利表記と、ライセンスの全文（assets/ の licenses を読む。index.html を軽くするため・ネットの外は読まない）
  const rights = $('s-rights'), lic = $('s-license');
  let rightsDone = false, licText = null;
  $('st-rights').addEventListener('click', () => {
    if (!rightsDone) {
      rightsDone = true;
      const list = $('rt-list');
      for (const [name, use, license] of T.rights) {
        const p = document.createElement('p');
        const b = document.createElement('b');
        b.className = 'brush';
        b.textContent = name;
        const s = document.createElement('span');
        s.textContent = `${use}${T.dot}${license}`;
        p.append(b, s);
        list.appendChild(p);
      }
      $('rt-cred').textContent = (T.credits || []).join('\n');
    }
    $('rt-adprivacy').hidden = !adPrivacy();   // 広告の同意の設定（アプリだけ・要る地域だけ＝ui/ad.js。日本は出ない）
    rights.hidden = false;
  });
  $('rt-close').addEventListener('click', () => { rights.hidden = true; });
  $('rt-adprivacy').addEventListener('click', openAdPrivacy);
  $('rt-full').addEventListener('click', () => {
    lic.hidden = false;
    const pre = $('li-text');
    if (licText) return;
    pre.textContent = T.licenseLoading;
    const url = window.SUMO_ASSETS && window.SUMO_ASSETS.licenses;
    (url ? fetch(url).then((r) => { if (!r.ok && r.status !== 0) throw new Error(r.status); return r.text(); }) : Promise.reject(new Error('no')))
      .then((t) => { licText = t; pre.textContent = t; }, () => { pre.textContent = T.licenseNg; });
  });
  $('li-close').addEventListener('click', () => { lic.hidden = true; });

  return {
    show() { paintBgm(); paintVol(); paintShort(); resetWipe(); note(''); },
    close() { rights.hidden = true; lic.hidden = true; lang.hidden = true; hiki.hidden = true; resetWipe(); resetGo(); note(''); applyVol(); },   // データを消したあとも呼ぶ（音の大きさをいまの state に）
  };
}
