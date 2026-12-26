// 番付とレート（本場所＝レートマッチ）。レートは中の数字で、見せるのは番付（11/25 しょーくん）。
// まだ仮の数字：はじめは 1500 で序ノ口・100 ごとに1つ上・2400 で横綱。Elo（K=32）。オンラインで決めなおす（要件 6-2）。
import { t } from '../i18n/index.js';

export const RATE = {
  start: 1500,
  k: 32,            // 1番で動く大きさ
  foeSpread: 120,   // 相手のレートを自分の前後どれくらいから選ぶか（仮・CPU の相手）
};

// 名前は言葉の表の rank.<id>（src/i18n/）
export const BANZUKE = [
  { id: 'jonokuchi', min: -Infinity },
  { id: 'jonidan', min: 1600 },
  { id: 'sandanme', min: 1700 },
  { id: 'makushita', min: 1800 },
  { id: 'juryo', min: 1900 },
  { id: 'maegashira', min: 2000 },
  { id: 'komusubi', min: 2100 },
  { id: 'sekiwake', min: 2200 },
  { id: 'ozeki', min: 2300 },
  { id: 'yokozuna', min: 2400 },
].map((b) => ({ id: b.id, name: t('rank.' + b.id), min: b.min }));
