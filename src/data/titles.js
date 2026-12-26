// 称号（力士の四股名の上に小さく出る）。見た目だけで、強さにはさわらない（要件 11）。
// ここは id だけ（保存とサーバーで使う共通の ID）。名前は言葉の表の title.<id>、実績の手に入れ方の文は titleHow.<id>（src/i18n/）。
// 手に入れ方（11/26 しょーくん「C」＝取組の実績と福箱で半分ずつ）：
//   はじめから＝TITLE_START だけ／実績＝TITLE_ACH（条件の中身は game/titles.js）／福箱＝data/fukubako.js の FUKU_TIERS.title
//   前からいる力士がつけている称号は、持っていることにする（game/save.js）。相手（CPU）の称号は全部から
import { t } from '../i18n/index.js';
const LIST = [
  'shindeshi', 'shinsei', 'kamihitoe', 'ippitsu', 'oshi',
  'fudo', 'shijin', 'yurayura', 'sumiko', 'kirie',
  'nimaigoshi', 'okiagari', 'hasami', 'washi', 'kazeni',
  'kenkyu', 'nikoniko', 'yofukashi', 'tawara', 'ichimai',
  'fubuki', 'harimaru', 'senmai', 'origami',
  'sekitori', 'sanyaku', 'itadaki',
];

export const TITLES = LIST.map((w) => ({ id: 'ti_' + w, t: t('title.ti_' + w) }));
export const TITLE_START = 'ti_shindeshi';

// 実績の称号：id → 手に入れ方（帳面の実績と称号の手に入れ方のシートに出す。文の中の数は下の TITLE_NUM と合わせる）
export const TITLE_ACH = Object.fromEntries([
  'ti_shinsei', 'ti_oshi', 'ti_tawara', 'ti_kamihitoe', 'ti_fudo', 'ti_nikoniko',
  'ti_kenkyu', 'ti_ippitsu', 'ti_yofukashi', 'ti_sekitori', 'ti_sanyaku', 'ti_itadaki',
].map((id) => [id, t('titleHow.' + id)]));
// 実績の数字（連勝・負けの数は巡業と本場所だけで数える）。11/29 夜 #49 本決め：はじめの日＝はじめて勝つ・5回負ける・3人そろえる・稽古で5体／
// 1週間＝5連勝（勝率5割でふつう約60番）・決まり手の3つ／1か月より先＝十両・小結・横綱（番付）
export const TITLE_NUM = { streak: 5, loses: 5, nightFrom: 0, nightTo: 4 };
// 番付で手に入る称号 → その番付（data/banzuke.js の id）
export const TITLE_RANK = { ti_sekitori: 'juryo', ti_sanyaku: 'komusubi', ti_itadaki: 'yokozuna' };
