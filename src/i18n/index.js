// 言葉（多言語・12/26）。文は言葉の表 src/i18n/<言語>.json（平らなキー → 字。入れかえる所は {name}）。
//   言語を足す：表のファイルを置いて、下の import と TABLES に足す
//   いまの言語：URL の ?lang= → 保存の lang（設定でえらんだ物・null＝自動）→ 端末の言語 → en → ja。表がある言語だけ
//   ためしの言語 ?lang=xx：日本語の約1.5倍の幅のラテン文字（はみ出しを見る用・メニューには出さない）
//   言語は起動のときに1回だけ決まる。かえるときは setLang で保存して読みなおす
import ja from './ja.json' with { type: 'json' };
import en from './en.json' with { type: 'json' };
import de from './de.json' with { type: 'json' };
import fr from './fr.json' with { type: 'json' };
import es from './es.json' with { type: 'json' };
import ptBR from './pt-BR.json' with { type: 'json' };
import ko from './ko.json' with { type: 'json' };
import zhHans from './zh-Hans.json' with { type: 'json' };
import zhHant from './zh-Hant.json' with { type: 'json' };

export const LANGS = ['ja', 'en', 'de', 'fr', 'es', 'pt-BR', 'ko', 'zh-Hans', 'zh-Hant'];
export const TABLES = { ja, en, de, fr, es, 'pt-BR': ptBR, ko, 'zh-Hans': zhHans, 'zh-Hant': zhHant };
const TEST_LANG = 'xx';
// 言語の名前（その言語の字で・訳さない）。設定の「ことば」のならびも LANGS の順
export const LANG_NAMES = { ja: '日本語', en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', 'pt-BR': 'Português (Brasil)', ko: '한국어', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文' };

// 端末の言語（zh-TW など）→ LANGS の言語（なければ null）
export function matchLang(tag) {
  const s = String(tag || '').toLowerCase().replace(/_/g, '-');
  const exact = LANGS.find((l) => l.toLowerCase() === s);
  if (exact) return exact;
  const base = s.split('-')[0];
  if (base === 'zh') return /-(hant|tw|hk|mo)\b/.test(s) && !/-hans\b/.test(s) ? 'zh-Hant' : 'zh-Hans';
  if (base === 'pt') return 'pt-BR';
  return LANGS.find((l) => l === base) || null;
}

// q：URL の ?lang=／saved：保存の lang／device：端末の言語（ならび）／has：表がある言語
export function pickLang({ q, saved, device }, has = Object.keys(TABLES)) {
  if (q === TEST_LANG) return TEST_LANG;
  for (const l of [q, saved, ...(device || [])]) {
    const m = l ? matchLang(l) : null;
    if (m && has.includes(m)) return m;
  }
  return has.includes('en') ? 'en' : 'ja';
}

// ためしの言語の字：日本語1字 → ラテン文字3字。{…}・改行・数字・英字はそのまま
const PUNCT = { '、': ', ', '。': '. ', '・': ' - ', '　': ' ', '：': ': ', '（': ' (', '）': ')', '「': '"', '」': '"', '？': '?', '！': '!', '／': '/', '〜': '-', '＋': '+' };
export function pseudo(v) {
  if (Array.isArray(v)) return v.map(pseudo);
  return String(v).replace(/\{\w+\}|[\u3005\u3041-\u309f\u30a1-\u30fa\u30fc-\u30ff\u3400-\u9fff]+|[\u3000-\uffef]/g, (m) => {
    if (m[0] === '{') return m;
    if (PUNCT[m]) return PUNCT[m];
    let left = Array.from(m).length * 3, out = '';
    while (left > 0) {   // 「Xxxxxx xxxxx」：6字くらいで切る（1字だけの語はのこさない）
      const n = left <= 7 ? left : left === 8 ? 5 : 6;
      out += (out ? ' ' : '') + (out ? 'x' : 'X') + 'x'.repeat(n - 1);
      left -= n + 1;
    }
    return out;
  });
}

// 端末の言語のならび：アプリ（ios-kobo）が渡す window.APP_LANGS（iOS の Locale.preferredLanguages＝['de-DE','en-US',…]。「,」でつないだ字でも読む）が
// あれば、それだけを見る（アプリの中の navigator.languages は1つしか返さないことがあり、当てにしない＝【ios】12/26）。なければ navigator.languages
export function deviceLangs(win, nav) {
  const a = win && win.APP_LANGS, n = nav || {};
  const str = (xs) => xs.filter((s) => typeof s === 'string' && s);
  const app = str(typeof a === 'string' ? a.split(',').map((s) => s.trim()) : Array.isArray(a) ? a : []);
  return app.length ? app : str(n.languages && n.languages.length ? [...n.languages] : [n.language]);
}

function detect() {
  if (typeof document === 'undefined') return 'ja';   // サーバーと点検（Node）は日本語
  let q = null, saved = null, device = [];
  try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { /* */ }
  try { saved = (JSON.parse(localStorage.getItem('sumo-proto-v1') || '{}') || {}).lang; } catch (e) { /* */ }   // 保存は game/save.js（ここが先に動くので、じかに読む）
  try { device = deviceLangs(window, navigator); } catch (e) { /* */ }
  return pickLang({ q, saved, device });
}

const cur = detect();
const table = (lang) => (lang === TEST_LANG ? Object.fromEntries(Object.entries(ja).map(([k, v]) => [k, pseudo(v)])) : TABLES[lang]);
const warned = new Set();
export function curLang() { return cur; }

// 表のならび（はじめにある物を使う）から1つ。vars の {name} を入れかえる
export function lookup(tables, key, vars) {
  for (const tb of tables) {
    if (!tb || !Object.prototype.hasOwnProperty.call(tb, key)) continue;
    const v = tb[key];
    return vars && typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k]))) : v;
  }
  if (!warned.has(key)) { warned.add(key); console.warn('i18n: ' + key); }
  return key;
}
const chain = [table(cur), TABLES.en, ja];
export function t(key, vars) { return lookup(chain, key, vars); }
// 名前の字 → キー（どの言語の字でも）。前の取組記録など、字で残っている物を、いまの言語で出すため。prefix：'title.' など
const back = {};
export function keyOf(prefix, text) {
  if (!text) return null;
  const m = back[prefix] || (back[prefix] = new Map());
  if (!m.size) for (const tb of [table(cur), ...Object.values(TABLES)]) for (const [k, v] of Object.entries(tb)) if (k.startsWith(prefix) && typeof v === 'string' && !m.has(v)) m.set(v, k);
  return m.get(text) || null;
}
// いつも日本語の字（大きい筆文字用）
export function tj(key, vars) { return lookup([ja], key, vars); }

// 大きい筆文字を、どの言語でも日本語のまま出すキー（docs/i18n-glossary.md の案 A）。訳は同じキーに入れて、そばに小さくそえる
export const KEEP_JA = new Set([
  // 画面とシートの見出し（page.html の h1。見出しを足したらここにも）
  'html.heya', 'html.shobu', 'html.roster', 'html.edit', 'html.dohyoJungyo', 'bzTitle', 'html.dohyo', 'html.chomen', 'html.settei',
  'html.select', 'html.shikona', 'html.cut', 'mode.keiko', 'html.fuku', 'fukuOdds', 'titleList', 'html.rights', 'html.report',
  'html.hiki', 'html.agree', 'html.mizu', 'html.license', 'html.lang',
  'html.rikishi',                     // 部屋のメニュー（のこりの4つは見出しと同じキー）。「勝負」の掛け声も html.shobu
  'mode.jungyo', 'mode.honbasho',     // 勝負の札（稽古は見出しと同じキー）
  'win', 'lose', 'draw', 'retake',    // 判子・取り直し
  // 決まり手・称号・番付と、大きい筆で出す名前（紙質・気・土俵・CPU の形・福箱の段）
  ...Object.keys(ja).filter((k) => /^(kima|title|rank|paper|aura|dohyo|cpu|tier)\.|^stage\.\w+\.name$/.test(k)),
]);

// 画面のもと（page.html）の字を入れかえる：data-t＝中の字・data-t-aria＝aria-label・data-t-ph＝placeholder。
// 日本語のときは何もしない（HTML の字のまま）。絵（svg）や <small> がある所は、じかの字だけかえる。表が配列なら1つめ。
// KEEP_JA のキーは日本語のまま残し、訳を data-sub につける（ふつうのボタン〔<button data-t>・通報など〕は見出しと同じキーでも訳す）
export function applyText(root) {
  if (cur === 'ja') return;
  document.documentElement.lang = cur;
  document.documentElement.classList.add('tl');   // 日本語のほかの言語（見た目は ui/style.css のいちばん下）
  const get = (el, at) => { const v = t(el.getAttribute(at)); return Array.isArray(v) ? v[0] : v; };
  for (const el of root.querySelectorAll('[data-t]')) {
    if (KEEP_JA.has(el.getAttribute('data-t')) && el.tagName !== 'BUTTON') { el.dataset.sub = get(el, 'data-t'); continue; }
    const node = [...el.childNodes].find((n) => n.nodeType === 3 && n.data.trim());
    if (node) node.data = get(el, 'data-t'); else el.append(get(el, 'data-t'));
  }
  for (const el of root.querySelectorAll('[data-t-aria]')) el.setAttribute('aria-label', get(el, 'data-t-aria'));
  for (const el of root.querySelectorAll('[data-t-ph]')) el.placeholder = get(el, 'data-t-ph');
}

// URL の ?lang= で開いているか（このときは、同じ言語や「自動」をえらんでも setLang で外す）
export function langForced() { return new URLSearchParams(location.search).has('lang'); }
// 言語をえらぶ（null＝自動）：保存して読みなおす。保存のしかたは app.js が onSetLang で渡す
let store = null;
export function onSetLang(fn) { store = fn; }
export function setLang(lang) {
  if (store) store(LANGS.includes(lang) ? lang : null);
  const u = new URL(location.href);
  if (!u.searchParams.has('lang')) { location.reload(); return; }
  u.searchParams.delete('lang');   // ?lang= がのこると、えらんだ言語より強いので外す
  location.replace(u.href);
}
