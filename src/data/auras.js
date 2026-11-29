// 力士のオーラ（気）（11/26 しょーくん：福箱から出る・見た目だけ）。取組の上に描くだけで、物理にはさわらない。
// 描くのは ui/aura.js。粒の絵は Codex の部品（A・media/art/ki-*・11/26）、読みこむ前はコードの線と四角（C）。光る輪・グラデーションは使わない。
//   kind：wisp 立ちのぼる筋／petal 花びら／confetti 紙ふぶき／spark 火の粉／bolt 稲妻の筆／wind 風の筋／gold 金の粉と箔
export const AURAS = {
  a_none: { name: 'なし' },
  a_yuge: { name: '湯気', kind: 'wisp', color: '#EEE9DE' },
  a_kemuri: { name: '墨のけむり', kind: 'wisp', color: '#7d7466' },
  a_sakura: { name: '桜吹雪', kind: 'petal', color: '#F0C3C8' },
  a_kamifubuki: { name: '紙吹雪', kind: 'confetti', colors: ['#AB392F', '#3E5A78', '#B79A53', '#3D6B4F', '#EEE9DE'] },
  a_hinoko: { name: '火の粉', kind: 'spark', color: '#E0643C' },
  a_inazuma: { name: '稲妻', kind: 'bolt', color: '#EEE9DE' },
  a_shippu: { name: '疾風', kind: 'wind', color: '#CFC8B8' },
  a_kin: { name: '金の気', kind: 'gold', color: '#D9B95E' },
};
export const AURA_DEFAULT = 'a_none';

// 取組の中だけの倍率（11/29「取組の中の気の見え方がまぁまぁ」）：取組では力士が小さく写るので、粒を大きく・多く・こく。
// 部屋・編集・福箱の見本は今のまま。size：粒の大きさ・rate：出る数・alpha：こさ（湯気・稲妻のパチッ・疾風だけ）・out：体のふちから外へ出す（力士の高さを1）
export const AURA_BOUT = {
  wisp: { size: 1.15, rate: 1.2, alpha: 1.2 },
  petal: { size: 1.35, rate: 1.3 },
  confetti: { size: 1.6, rate: 1.6 },
  spark: { size: 1.6, rate: 1.5, out: 0.12 },
  bolt: { size: 1.6, rate: 2, alpha: 1.5, out: 0.08 },
  wind: { size: 1.5, rate: 1.6, alpha: 1.3 },
  gold: { size: 1.2, rate: 1.1 },
};
