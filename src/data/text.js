// 画面の文字（あとで翻訳を足すときは、ここを言語ごとに）。筆文字の「勝負」などは日本語のまま。
export const T = {
  cutHint: '一筆で、力士の形を描こう',
  cutDrawing: 'はじめの点までもどると、閉じるよ',
  cutOk: 'この形で取る？',
  problem: {
    open: 'はじめの点までもどってね',
    short: 'もう少し大きく描いてね',
    cross: '線が交わっている',
    small: '小さすぎる',
    'zone:top': '上が足りない',
    'zone:mid': '真ん中が足りない',
    'zone:bot': '下が足りない',
    'ground:wide': '足もとが広すぎる',
    'ground:narrow': '足もとがせますぎる',
    complex: '形がこみいりすぎ',
  },
  zone: { top: '上', mid: '中', bot: '下' },
  ground: '足もと',
  you: 'あなた',
  yourShape: 'あなたの力士',
  all: '全員と取る',
  allRunning: '取っています…',
  allAgain: 'もう一度',
  win: '勝',
  lose: '負',
  draw: '引分',
  kind: {
    touch: (who) => `${who}の体が土俵についた`,
    fall: (who) => `${who}がたおれた`,
    out: (who) => `${who}が土俵の外へ`,
    time: () => '時間切れ',
    both: () => '同体',
    yusei: (who) => `${who}が土俵のはしに寄っていた`,
  },
  retake: '取り直し',   // 同体のとき（11/29）
  retakeSub: '同体',
  kimarite: { oshidashi: '押し出し', tsukidashi: '突き出し', isamiashi: '勇み足', fumidashi: '踏み出し', tsukiotoshi: '突き落とし', oshitaoshi: '押し倒し', koshikudake: '腰砕け', dotai: '同体', hikiwake: '引き分け', yusei: '優勢' },
  credits: ['効果音：Wyzowl SFX Kit（CC0）・Python で作った音', '"Oculus Audio Pack 01" by Oculus VR, LLC (https://developers.meta.com/vr/downloads/package/oculus-audio-pack-1/), licensed under CC BY 4.0'],
  noWasm: 'この画面では物理が動きませんでした。別のブラウザで開いてみてね。',
  venueView: (name) => `会場：${name || '番付どおり'}`,   // 道具の「本場所の会場」（試しだけ）
  // 懸賞旗の名前（横綱の本場所・作りものの店の名前。本物の会社や商品の名前は入れない）
  kensho: ['切り絵の紙屋', 'はさみ一番', '和紙問屋', 'のりしろ堂', '折り鶴本舗', '墨と筆の店', '紙ずもう茶屋', 'ちゃんこ紙鍋', '朱印堂', '和紙の里', '千代紙屋', '紙ふうせん'],
  noGL: 'この画面では立体の土俵を描けませんでした。別のブラウザで開いてみてね。',
  // 部屋・力士・巡業・本場所（11/25：レートマッチ＝本場所・おきらくマッチ＝巡業・部屋のボタンは「勝負」。言葉を変えるときはここだけ）
  mode: { jungyo: '巡業', honbasho: '本場所', keiko: '稽古' },
  slotEmpty: '空き',
  slotCut: '紙を切って力士をつくる',
  rec: (r) => `${(r && r.w) | 0}勝${(r && r.l) | 0}敗${r && r.d ? r.d + '分' : ''}`,   // まだ取っていなくても 0勝0敗
  rollNone: 'なし',   // つなぎの「なし」（くるくるの中）
  // 小判・福箱（11/26）
  kobanGain: (n, first) => `小判 +${n}${first ? '（初勝利）' : ''}`,
  koban: (n) => `小判 ${n}`,
  fukuOpen: (price) => `開ける　${price}`,
  fukuShort: '小判が足りない',
  fukuDone: 'ぜんぶ持っている',
  fukuOdds: '出る物と確率',
  fukuNew: '手に入れた',
  dohyoPick: (name) => `土俵：${name}`,
  lockedLook: () => '見た目は福箱から出る',   // いくつあるかは出さない（11/26）
  look: { name: '名前', mise: '見た目' },
  titleGain: '称号を手に入れた',
  promoGain: '番付が上がった',   // 本場所で番付の帯が上がったとき、結果の右に縦書きで（11/29 夜）
  // 称号の手に入れ方（ui/titlelist.js）
  titleList: '称号の手に入れ方',
  titleUnknown: '？？？',
  titleByBout: '取組で手に入る',
  titleByFuku: '福箱から出る',
  titleByStart: 'はじめから',
  titleStartHow: 'さいしょから持っている',
  linkNone: '（なし）',
  retire: '引退',
  retireAgain: 'もう一度で引退',
  needRikishi: 'まず力士をつくろう',
  cutDemo: '点線にそって、一筆で切りぬこう',
  cutHere: 'ここから',
  nextBout: '次の取組',
  toMeimei: '四股名をさずかる',
  shodohyo: '初土俵',
  jungyoLeft: (min) => `あと${Math.floor(min / 60) ? Math.floor(min / 60) + '時間' : ''}${min % 60}分`,
  jungyoDraw: (name) => `${name}に決まった`,
  rateLine: (rank, rate) => `${rank}　${rate}`,
  rateGain: (rank, rate, d) => `${rank}　${rate}（${d >= 0 ? '+' : ''}${d}）`,
  promote: (rank) => `${rank}に昇進`,
  demote: (rank) => `${rank}に陥落`,
  toNext: (rank, n) => `${rank}まで あと${n}`,
  top: '最高位',
  honNote: 'ほかの部屋の力士と、番付をかけて取る',   // 本場所の画面の下のひとこと（11/29 #51：オンラインになったので前の「オンラインになってから」をやめた）
  bzTitle: '番付',
  part: { kami: '上の句', shimo: '下の句' },
  fukuTierSub: (n, p) => `${n}種・1つ ${p}`,   // 出る物と確率の段の下
  stageLine: (name, note) => `${name}・${note}`,
  // 設定（11/28・issue #27）。画面の字は page.html、切りかえや確かめの字はここ
  vol: ['消す', '小さい', 'ふつう'],   // 音の大きさ（0〜2・大きさの数は data/settings.js の VOL）
  shortOpt: ['ふつう', '短く'],         // 演出を短く：切・入
  wipe: ['データを消す', 'ほんとうに消す？', 'もう一度で消す'],   // 押すたびに次へ。3つめで消す
  // 権利表記（設定 → 権利表記）。[名前, 使う所, ライセンス]。全文は assets/ の licenses（ビルドが作る）
  rights: [
    ['Yuji Syuku', '筆の字', 'SIL Open Font License 1.1'],
    ['Zen Kaku Gothic New', 'ゴシックの字', 'SIL Open Font License 1.1'],
    ['Rapier', '物理', 'Apache License 2.0'],
    ['three.js', '立体', 'MIT License'],
    ['Wyzowl SFX Kit', '効果音', 'CC0'],
    ['Oculus Audio Pack 01', '効果音（金床）', 'CC BY 4.0'],
  ],
  licenseLoading: '読みこんでいます…',
  licenseNg: '読みこめませんでした',
  // 帳面（#28・ui/chomen.js）。切りかえの字は page.html
  chNote: { log: '押すと、もう一度見られる', ach: '称号は見た目だけ・強さは変わらない', zukan: '見た目は福箱から出る・強さは変わらない' },
  logNone: 'まだ取組がない',
  logOld: '見られない',   // 保存したときと物理の版がちがう（再生のボタンは出さない）
  logVs: (name) => `対 ${name}`,
  logWhen: (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; },
  toChomen: '帳面へ',   // リプレイの結果のボタン
  demoLine: '道具の取組　記録には入らない',   // 道具の「巡業の土俵」の結果のひとこと（試しだけ）
  replayLine: (when) => `帳面の取組　${when}`,   // リプレイの結果のひとこと（小判・番付は動かない）
  achGot: '手に入れた',
  achNow: (n, of) => `いま ${n}／${of}`,
  achRank: (name) => `いま ${name}`,
  zkStart: 'はじめから',
  zkFuku: '福箱から出る',
  zkBout: '取組で手に入る',
  fpSame: 'パソコンと同じ',
  fpDiff: 'パソコンとちがう',
  fpRef: (fp) => `パソコン：${fp}`,
  // オンライン（本場所・巡業の本物の相手・11/29 #33）：力士選出の下のひとこと
  selNote: '出す力士をえらぶ',
  net: {
    offline: 'つながっていない　稽古ならいつでも取れるよ',
    version: '新しい版がある　アップデートしてね',
    wait: '少し待ってから、もう一度',
    day: '今日の取組はここまで　また明日',
    stage: '巡業の土俵が変わった',
    rikishi: 'この力士は、いまのきまりに合わない　切り直してね',
    wipeFail: 'つながらないので、サーバーの分を消せなかった　もう一度で、この端末の分だけ消す',
  },
  // 通報（#34）：CPU の相手でも同じ返事（CPU だとわからないように）
  rep: {
    shape: '通報した　この部屋の力士とは、もう当たらない',
    block: 'ブロックした　この部屋の力士とは、もう当たらない',
    fail: 'つながっていない　あとでもう一度',
  },
  // 引き継ぎ（#34）
  hiki: {
    issued: 'メモかスクショしてね',
    go: ['引き継ぐ', 'いまの保存が入れかわる', 'もう一度で引き継ぐ'],   // 押すたびに次へ。3つめで引き継ぐ
    badCode: 'コードの形がちがうよ（4字ずつ3つで12字）',
    noCode: 'このコードは使えない（出し直したか、もう使ったコード）',
    tries: '今日はここまで　また明日ためしてね',
    done: '引き継いだ',
  },
  // 力水（12/26・数字は data/mizu.js）：本場所と巡業で負けると1つ減り、待てば回復する。アプリだけ、ごほうび動画でぜんぶ回復（ui/mizu.js・ui/ad.js）
  mizu: {
    label: (n) => `力水 ${n}`,
    count: (n, max) => `${n}／${max}`,
    lose: '力水 -1',   // 取組の結果のひとこと（負けたとき）
    full: 'いっぱい',
    next: (t) => `あと ${t} で1つ回復`,
    all: (t) => `ぜんぶ回復まで ${t}`,
    hm: (h, m) => (h ? `${h}時間${m}分` : `${m}分`),
    empty: '力水がなくなった　待てば回復するよ',
    rule: (min) => `本場所と巡業で負けると、1つ減る。\n${min}分で1つ回復する。\n勝ったときと稽古では減らない。`,
    ad: '動画を見てぜんぶ回復',
    adNote: '見るかどうかは自由。見終わると、ぜんぶ回復する。',
    adWait: '動画のしたく中　待っていても回復するよ',
    adNone: 'いまは動画を出せない　待てば回復するよ',
    adClosed: 'とちゅうで閉じたので、回復しなかった',
    adDone: 'ぜんぶ回復した',
  },
  // オンラインのはじめ（#34）：本場所・巡業にはじめて入るとき（中身の全文は ios-kobo のページ＝docs/kobo/online.json から作られる）
  agree: '本場所と巡業では、ほかの人が作った力士と取組をする。あなたの力士の形と四股名も、ほかの人の相手に出る。\n人がいやな気持ちになる形や名前は作らないでね。へんな形や名前は、取組の結果から通報できる。\n利用規約とプライバシーポリシーを読んで、同意したら始めよう。',
};
