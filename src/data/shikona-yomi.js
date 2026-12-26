// 四股名の語のローマ字の読み（語の id → 読み・game/names.js の shikonaRomaji）。字は data/shikona.js。
// ヘボン式・長音の記号なし・小文字の ASCII だけ。つなぎの「なし」は空。語を足したらここにも足す（tools/test.mjs が過不足を見る）。
// 「洋」は id は hiro だが、「〜の洋」は四股名では「なだ」と読むので nada（灘と同じ読み）
export const SHIKONA_YOMI = {
  k_korekara: 'korekara', k_kakedashi: 'kakedashi', k_saisho: 'saisho', k_imakara: 'imakara', k_hiyokko: 'hiyokko',
  k_seki: 'seki', k_dohyo: 'dohyo', k_shiko: 'shiko', k_mawashi: 'mawashi', k_tsuna: 'tsuna', k_gyoji: 'gyoji',
  k_yama: 'yama', k_umi: 'umi', k_arashi: 'arashi', k_kaminari: 'kaminari', k_yuki: 'yuki', k_tsuki: 'tsuki', k_hoshi: 'hoshi', k_kaze: 'kaze', k_kiri: 'kiri', k_sakura: 'sakura', k_momiji: 'momiji', k_nami: 'nami',
  k_taka: 'taka', k_tora: 'tora', k_ookami: 'okami', k_kame: 'kame', k_kuma: 'kuma', k_neko: 'neko', k_inu: 'inu', k_kitsune: 'kitsune', k_tanuki: 'tanuki', k_kujira: 'kujira', k_tako: 'tako', k_kaeru: 'kaeru',
  k_tofu: 'tofu', k_mochi: 'mochi', k_dango: 'dango', k_onigiri: 'onigiri', k_daikon: 'daikon', k_miso: 'miso', k_natto: 'natto', k_yuzu: 'yuzu', k_senbei: 'senbei', k_udon: 'udon',
  k_ogon: 'ogon', k_densetsu: 'densetsu', k_shippu: 'shippu', k_jinrai: 'jinrai', k_muso: 'muso', k_fudo: 'fudo', k_guren: 'guren', k_shikkoku: 'shikkoku', k_gekiryu: 'gekiryu', k_senko: 'senko',
  k_saijaku: 'saijaku', k_shinya: 'shinya', k_getsuyo: 'getsuyo', k_neoki: 'neoki', k_maigo: 'maigo', k_kinniku: 'kinniku', k_kyushoku: 'kyushoku', k_hangaku: 'hangaku', k_teiji: 'teiji', k_kimagure: 'kimagure',
  k_kami: 'kami', k_raijin: 'raijin', k_fujin: 'fujin', k_tengu: 'tengu', k_kappa: 'kappa', k_kitsunebi: 'kitsunebi',
  k_samurai: 'samurai', k_ninja: 'ninja', k_shogun: 'shogun', k_cha: 'cha', k_fude: 'fude', k_sumi: 'sumi', k_kami2: 'kami', k_orizuru: 'orizuru', k_chochin: 'chochin', k_furin: 'furin',
  t_no: 'no', t_no2: 'no', t_no3: 'no', t_no4: 'no', t_ga: 'ga', t_none: '',
  s_yama: 'yama', s_kawa: 'kawa', s_umi: 'umi', s_sato: 'sato', s_fuji: 'fuji', s_zeki: 'zeki', s_hiro: 'nada', s_nada: 'nada',
  s_mine: 'mine', s_sora: 'sora', s_kumo: 'kumo', s_iwa: 'iwa', s_taki: 'taki', s_fuji2: 'fuji', s_matsu: 'matsu',
  s_washi: 'washi', s_shishi: 'shishi', s_kujira: 'kujira', s_kitsune: 'kitsune', s_tanuki: 'tanuki', s_tora: 'tora', s_tako: 'tako',
  s_tofu: 'tofu', s_daifuku: 'daifuku', s_manju: 'manju', s_tenpura: 'tenpura', s_nabe: 'nabe', s_oden: 'oden', s_mochi: 'mochi',
  s_o: 'o', s_mikado: 'mikado', s_hasha: 'hasha', s_tamashii: 'tamashii', s_tsurugi: 'tsurugi', s_kiba: 'kiba',
  s_teishoku: 'teishoku', s_kakaricho: 'kakaricho', s_minarai: 'minarai', s_nigo: 'nigo', s_kibun: 'kibun', s_bocchan: 'botchan', s_omori: 'omori',
  s_kami: 'kami', s_oni: 'oni', s_sennin: 'sennin', s_tengu: 'tengu',
  s_ninja: 'ninja', s_maru: 'maru', s_emon: 'emon', s_nosuke: 'nosuke', s_tono: 'tono',
};
