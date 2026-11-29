// BGM の数字（11/30・しょーくん「①ホーム・選択 ②取組 ③力士を切り取る ④福箱」「有料でしっかりと作り込みたい」）。
// 曲は koe-irai の Lyria で作ったつなぎ目のないループ（media/bgm/・出どころ docs/sounds.md）。曲の一覧（長さと大きさ）は
// data/bgm-tracks.js（tools/bgm_import.py が作る・手で直さない）。鳴らすのは ui/bgm.js。見た目・音だけなので CONFIG_VERSION は上げない
import { TRACKS } from './bgm-tracks.js';

// 場面：vol＝曲の大きさ（効果音より下に・曲ごとの大きさは bgm-tracks.js の gain で -14 LUFS にそろえてある）・
// shuffle＝毎回ランダム（すぐ前の曲はさける）／なしは日ごとに交代して、もどったら続きから
export const BGM = {
  heya: { vol: 0.3, shuffle: false, tracks: TRACKS.heya },   // ① 部屋（タイトル・部屋・帳面・設定）：和楽器＋やさしいビート
  mae: { vol: 0.32, shuffle: false, tracks: TRACKS.mae },    // ① 勝負を選んでから（勝負・巡業／本場所／稽古・力士えらび）：三味線の速いリフ
  tori: { vol: 0.34, shuffle: true, tracks: TRACKS.tori },   // ② 取組（「勝負」から決着まで）：和楽器×ロック 12曲
  kiri: { vol: 0.32, shuffle: false, tracks: TRACKS.kiri },  // ③ 力士・名前・称号・見た目・切る：琴と尺八の二重奏
  fuku: { vol: 0.32, shuffle: true, tracks: TRACKS.fuku },   // ④ 福箱：お祭り 3曲
};

// 画面 → 場面（app.js の show）。取組の画面 s-bout は入れない（bout.js が「勝負」で取組の曲にし、結果で止める）。シートは画面を変えない
export const SCENE_OF = {
  's-title': 'heya', 's-home': 'heya', 's-chomen': 'heya', 's-settei': 'heya',
  's-mode': 'mae', 's-jungyo': 'mae', 's-banzuke': 'mae', 's-dohyo': 'mae', 's-select': 'mae', 's-pick': 'mae',
  's-roster': 'kiri', 's-edit': 'kiri', 's-meimei': 'kiri', 's-cut': 'kiri',
  's-fuku': 'fuku',
};

// 切りかえ（秒）：新しい曲はふわっと入り、前の曲は少しかけて消える。wait＝まだ読んでいない曲は、画面の札が入り終わってから
// 読む（デコードで手が止まるのを、札の動きとかさねない）・prefetch＝勝負前の曲が鳴りはじめてから、次の取組の曲を読むまで
export const BGM_FADE = { in: 0.8, out: 0.6, wait: 0.55, prefetch: 1.5 };

// 取組：旋回と名乗りのあいだは前の曲をおさえる（introDuck 倍へ introSec 秒）→「勝負」で取組の曲（goIn 秒で入る）→
// 決着ですっと小さく（endDuck 倍へ endSec 秒・判子と歓声が主役）→ 結果が出たら resultOut 秒で消す
export const BGM_BOUT = { introDuck: 0.45, introSec: 0.8, goIn: 0.12, endDuck: 0.35, endSec: 0.3, resultOut: 1.6 };
