// 画面の文字の形（呼ぶ側は T.… で読む）。文は言葉の表 src/i18n/<言語>.json にあり、t() がいまの言語で出す（言語は起動のときに1回決まる）。
// ここに日本語のまま残す物：懸賞旗 kensho の名前（どの言語でも日本語）・道具だけの字（venueView・demoLine・fp…）
import { t } from '../i18n/index.js';

export const T = {
  cutHint: t('cutHint'),
  cutDrawing: t('cutDrawing'),
  cutOk: t('cutOk'),
  problem: {
    open: t('problem.open'),
    short: t('problem.short'),
    cross: t('problem.cross'),
    small: t('problem.small'),
    'zone:top': t('problem.zone:top'),
    'zone:mid': t('problem.zone:mid'),
    'zone:bot': t('problem.zone:bot'),
    'ground:wide': t('problem.ground:wide'),
    'ground:narrow': t('problem.ground:narrow'),
    complex: t('problem.complex'),
  },
  zone: { top: t('zone.top'), mid: t('zone.mid'), bot: t('zone.bot') },
  ground: t('ground'),
  you: t('you'),
  yourShape: t('yourShape'),
  all: t('all'),
  allRunning: t('allRunning'),
  allAgain: t('allAgain'),
  win: t('win'),
  lose: t('lose'),
  draw: t('draw'),
  kind: {
    touch: (who) => t('kind.touch', { who }),
    fall: (who) => t('kind.fall', { who }),
    out: (who) => t('kind.out', { who }),
    time: () => t('kind.time'),
    both: () => t('kind.both'),
    yusei: (who) => t('kind.yusei', { who }),
  },
  retake: t('retake'),   // 同体のとき（11/29）
  retakeSub: t('retakeSub'),
  kimarite: { oshidashi: t('kima.oshidashi'), tsukidashi: t('kima.tsukidashi'), isamiashi: t('kima.isamiashi'), fumidashi: t('kima.fumidashi'), tsukiotoshi: t('kima.tsukiotoshi'), oshitaoshi: t('kima.oshitaoshi'), koshikudake: t('kima.koshikudake'), dotai: t('kima.dotai'), hikiwake: t('kima.hikiwake'), yusei: t('kima.yusei') },
  credits: [t('credits.sfx'), '"Oculus Audio Pack 01" by Oculus VR, LLC (https://developers.meta.com/vr/downloads/package/oculus-audio-pack-1/), licensed under CC BY 4.0'],
  noWasm: t('noWasm'),
  venueView: (name) => `会場：${name || '番付どおり'}`,   // 道具の「本場所の会場」（試しだけ）
  // 懸賞旗の名前（横綱の本場所・作りものの店の名前。本物の会社や商品の名前は入れない）
  kensho: ['切り絵の紙屋', 'はさみ一番', '和紙問屋', 'のりしろ堂', '折り鶴本舗', '墨と筆の店', '紙ずもう茶屋', 'ちゃんこ紙鍋', '朱印堂', '和紙の里', '千代紙屋', '紙ふうせん'],
  noGL: t('noGL'),
  // 部屋・力士・巡業・本場所（11/25：レートマッチ＝本場所・おきらくマッチ＝巡業・部屋のボタンは「勝負」。言葉を変えるときはここだけ）
  mode: { jungyo: t('mode.jungyo'), honbasho: t('mode.honbasho'), keiko: t('mode.keiko') },
  slotEmpty: t('slotEmpty'),
  slotCut: t('slotCut'),
  rec: (r) => t(r && r.d ? 'rec.wld' : 'rec.wl', { w: (r && r.w) | 0, l: (r && r.l) | 0, d: r && r.d }),   // まだ取っていなくても 0勝0敗
  rollNone: t('rollNone'),   // つなぎの「なし」（くるくるの中）
  // 小判・福箱（11/26）
  kobanGain: (n, first) => t(first ? 'kobanGain.first' : 'kobanGain.n', { n }),
  koban: (n) => t('koban', { n }),
  fukuOpen: (price) => t('fukuOpen', { price }),
  fukuShort: t('fukuShort'),
  fukuDone: t('fukuDone'),
  fukuOdds: t('fukuOdds'),
  fukuNew: t('fukuNew'),
  dohyoPick: (name) => t('dohyoPick', { name }),
  lockedLook: () => t('lockedLook'),   // いくつあるかは出さない（11/26）
  look: { name: t('look.name'), mise: t('look.mise') },
  titleGain: t('titleGain'),
  promoGain: t('promoGain'),   // 本場所で番付の帯が上がったとき、結果の右に縦書きで（11/29 夜）
  // 称号の手に入れ方（ui/titlelist.js）
  titleList: t('titleList'),
  titleUnknown: t('titleUnknown'),
  titleByBout: t('titleByBout'),
  titleByFuku: t('titleByFuku'),
  titleByStart: t('titleByStart'),
  titleStartHow: t('titleStartHow'),
  linkNone: t('linkNone'),
  retire: t('retire'),
  retireAgain: t('retireAgain'),
  needRikishi: t('needRikishi'),
  cutDemo: t('cutDemo'),
  cutHere: t('cutHere'),
  nextBout: t('nextBout'),
  toMeimei: t('toMeimei'),
  shodohyo: t('shodohyo'),
  jungyoLeft: (min) => { const h = Math.floor(min / 60), m = min % 60; return t(h ? 'jungyoLeft.hm' : 'jungyoLeft.m', { h, m }); },
  jungyoDraw: (name) => t('jungyoDraw', { name }),
  rateLine: (rank, rate) => t('rateLine', { rank, rate }),
  rateGain: (rank, rate, d) => t('rateGain', { rank, rate, d: (d >= 0 ? '+' : '') + d }),
  promote: (rank) => t('promote', { rank }),
  demote: (rank) => t('demote', { rank }),
  toNext: (rank, n) => t('toNext', { rank, n }),
  top: t('top'),
  honNote: t('honNote'),   // 本場所の画面の下のひとこと（11/29 #51：オンラインになったので前の「オンラインになってから」をやめた）
  bzTitle: t('bzTitle'),
  part: { kami: t('part.kami'), shimo: t('part.shimo') },
  fukuTierSub: (n, p) => t('fukuTierSub', { n, p }),   // 出る物と確率の段の下
  stageLine: (name, note) => t('stageLine', { name, note }),
  // 設定（11/28・issue #27）。画面の字は page.html、切りかえや確かめの字はここ
  vol: t('vol'),   // 音の大きさ（0〜2・大きさの数は data/settings.js の VOL）
  shortOpt: t('shortOpt'),         // 演出を短く：切・入
  wipe: t('wipe'),   // 押すたびに次へ。3つめで消す
  // 権利表記（設定 → 権利表記）。[名前, 使う所, ライセンス]。全文は assets/ の licenses（ビルドが作る）
  langAuto: t('langAuto'),   // 設定の「ことば」のいちばん上（言語の名前は i18n/index.js の LANG_NAMES）
  rights: [
    ['Yuji Syuku', t('rights.fude'), 'SIL Open Font License 1.1'],
    ['Zen Kaku Gothic New', t('rights.gothic'), 'SIL Open Font License 1.1'],
    ['Rapier', t('rights.physics'), 'Apache License 2.0'],
    ['three.js', t('rights.solid'), 'MIT License'],
    ['Wyzowl SFX Kit', t('rights.sfx'), 'CC0'],
    ['Oculus Audio Pack 01', t('rights.anvil'), 'CC BY 4.0'],
  ],
  licenseLoading: t('licenseLoading'),
  licenseNg: t('licenseNg'),
  // 帳面（#28・ui/chomen.js）。切りかえの字は page.html
  chNote: { log: t('chNote.log'), ach: t('chNote.ach'), zukan: t('chNote.zukan') },
  logNone: t('logNone'),
  logOld: t('logOld'),   // 保存したときと物理の版がちがう（再生のボタンは出さない）
  logVs: (name) => t('logVs', { name }),
  logWhen: (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; },
  toChomen: t('toChomen'),   // リプレイの結果のボタン
  demoLine: '道具の取組　記録には入らない',   // 道具の「巡業の土俵」の結果のひとこと（試しだけ）
  replayLine: (when) => t('replayLine', { when }),   // リプレイの結果のひとこと（小判・番付は動かない）
  achGot: t('achGot'),
  achNow: (n, of) => t('achNow', { n, of }),
  achRank: (name) => t('achRank', { name }),
  zkStart: t('zkStart'),
  zkFuku: t('zkFuku'),
  zkBout: t('zkBout'),
  fpSame: 'パソコンと同じ',
  fpDiff: 'パソコンとちがう',
  fpRef: (fp) => `パソコン：${fp}`,
  // オンライン（本場所・巡業の本物の相手・11/29 #33）：力士選出の下のひとこと
  selNote: t('selNote'),
  // 字と字のつなぎ（・と全角の空き）・時刻「12:00〜」
  dot: t('dot'),
  gap: t('gap'),
  from: (time) => t('from', { time }),
  net: {
    offline: t('net.offline'),
    version: t('net.version'),
    wait: t('net.wait'),
    day: t('net.day'),
    stage: t('net.stage'),
    rikishi: t('net.rikishi'),
    wipeFail: t('net.wipeFail'),
  },
  // 通報（#34）：CPU の相手でも同じ返事（CPU だとわからないように）
  rep: {
    shape: t('rep.shape'),
    block: t('rep.block'),
    fail: t('rep.fail'),
  },
  // 引き継ぎ（#34）
  hiki: {
    issued: t('hiki.issued'),
    go: t('hiki.go'),   // 押すたびに次へ。3つめで引き継ぐ
    badCode: t('hiki.badCode'),
    noCode: t('hiki.noCode'),
    tries: t('hiki.tries'),
    done: t('hiki.done'),
  },
  // 力水（12/26・数字は data/mizu.js）：本場所と巡業で負けると1つ減り、待てば回復する。アプリだけ、ごほうび動画でぜんぶ回復（ui/mizu.js・ui/ad.js）
  mizu: {
    label: (n) => t('mizu.label', { n }),
    count: (n, max) => t('mizu.count', { n, max }),
    lose: t('mizu.lose'),   // 取組の結果のひとこと（負けたとき）
    full: t('mizu.full'),
    next: (time) => t('mizu.next', { time }),
    all: (time) => t('mizu.all', { time }),
    hm: (h, m) => t(h ? 'mizu.hm' : 'mizu.m', { h, m }),
    empty: t('mizu.empty'),
    rule: (min) => t('mizu.rule', { min }),
    ad: t('mizu.ad'),
    adNote: t('mizu.adNote'),
    adWait: t('mizu.adWait'),
    adNone: t('mizu.adNone'),
    adClosed: t('mizu.adClosed'),
    adDone: t('mizu.adDone'),
  },
  // オンラインのはじめ（#34）：本場所・巡業にはじめて入るとき（中身の全文は ios-kobo のページ＝docs/kobo/online.json から作られる）
  agree: t('agree'),
};
