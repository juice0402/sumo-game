// App Store のスクショの場面の数字（11/30 #64・しくみは ui/shots.js）。見た目だけ・保存しない
// 見本の部屋：力士3人・番付は関脇（会場がにぎやかに見える）。力士の形は お手本・釣鐘・くさび、相手は釣鐘
export const SHOT_SEED = 7;          // Math.random の種（場面のはじめに毎回）
export const SHOT_STEP = 50;         // 作りものの時計の 1こま（ミリ秒）。取組の 1こまの上限 0.05秒と同じ＝何回撮っても同じこまで止まる

export const SHOT_SAVE = {
  slots: [
    { me: 'hito', shikona: ['k_sumi', 't_no2', 's_yama'], title: 'ti_kirie', paper: 'p_asanoha', aura: 'a_hinoko', rec: { w: 41, l: 27, d: 0 } },
    { me: 'kane', shikona: ['k_tsuki', 't_no', 's_umi'], title: 'ti_washi', paper: 'p_ai', aura: 'a_none', rec: { w: 12, l: 10, d: 0 } },
    { me: 'kusabi', shikona: ['k_tako', 't_none', 's_maru'], title: 'ti_nikoniko', paper: 'p_sakura', aura: 'a_sakura', rec: { w: 5, l: 4, d: 0 } },
  ],
  rate: 2203, best: 2203, hon: { w: 33, l: 21, d: 0 }, jun: { w: 25, l: 20, d: 0 },
  koban: 1260, dohyo: 'kinbyobu',
  titles: ['ti_shinsei', 'ti_ippitsu', 'ti_nikoniko', 'ti_kenkyu', 'ti_sekitori', 'ti_sanyaku', 'ti_kirie', 'ti_washi'],
  items: ['p_asanoha', 'p_ai', 'p_sakura', 'a_hinoko', 'a_sakura', 'd_kinbyobu'],
};

// 相手（釣鐘の形）
export const SHOT_FOE = { id: 'kane', shikona: ['k_ookami', 't_ga', 's_mine'], title: 'ti_fudo', paper: 'p_kinpaku', aura: 'a_inazuma', rate: 2251 };

// 場面ごと：止める秒（作りものの時計・場面のはじめから）と取組の種（お手本 対 釣鐘で、種 30 は押し出しで勝つ）。'bout:秒:種' のように hash で変えて調整できる
export const SHOT_SCENES = {
  title: { stop: 3 },
  cut: { stop: 1.5 },
  bout: { stage: 'kori', seed: 7, stop: 7.2 },                                      // 巡業の氷の土俵で激突した瞬間（集中線と墨のしぶき）
  kaijo: { seed: 30, stop: 5.2 },                                                    // 本場所の会場の明かりがついたところ（取組は result と同じ）
  result: { seed: 30, stop: 22, before: 2187, after: 2203, koban: 30, title: 'ti_oshi' },   // 押し出しで勝って関脇に昇進・押しの一手を手に入れた
};
