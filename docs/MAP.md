# 地図（sumo-game）

出口は index.html＋assets/（code-rules.md の D・11/28〜）：遊ぶ人が開くのは index.html、その横の assets/ に絵・効果音・物理の wasm・字（woff2）・ライセンスの全文（名前に中身の印・どちらも自動で作る・読まない・手で直さない）。もとは src/（コード）と media/art・media/sfx（絵と音）。

## ビルドと点検
- はじめに `npm ci`（物理 @dimforge/rapier2d-deterministic-compat 0.21.0 と 3D の three 0.160.1。three は UMD の build/three.min.js をそのまま入れて window.THREE）
- `node tools/build.mjs [--artifact 出力.html]` → index.html（約0.5MB＝コードと CSS〔esbuild で小さく〕・物理の JS と three.js〔gzip＋base64〕）と assets/（絵・効果音・wasm を `<名前>.<sha256の頭8字>.<拡張子>` で置く・いま使うものだけ残す・index.html の window.SUMO_ASSETS に名前 → パス）。--artifact は試しのページの中身と、Artifact の files に渡す一覧（<出力>.files.json）も書く
- 確かめ：assets/ を fetch で読むので file:// では開けない。`python3 -m http.server 8123`（リポジトリで）→ http://127.0.0.1:8123/index.html。試しのページは Artifact の publish に files（files.json の中身・wasm は contentType application/wasm）と root（リポジトリ）をつける
- `node tools/test.mjs` → だめな所だけ出して最後に「OK（指紋 ……）」（字の点検・index.html に道具がないかも見る）
- 道具は試しのページだけ（11/28）：index.html は ui/toolsheet.js を ui/toolsheet-off.js に入れかえ、page.html の `<!--TOOLS-->`〜`<!--/TOOLS-->`（道具のボタンとシート）を外す。--artifact は道具つき
- 字（11/28）：`python3 -I tools/fonts.py`（media/fonts の ttf → ゲームで使う字だけの woff2＋fonts.json）・`node tools/fontcheck.mjs`（src/ の字が入っているか・言葉の表は ja とラテン文字の5言語を数える・韓国語と中国語は端末の字）。出どころは docs/fonts.md
- `node tools/i18n_look.mjs [--langs en,de] [--sizes 360x623,390x844,768x1024] [--states heya] [--shots <フォルダ>] [--jobs 3] [--tate]` → ほかの言語のはみ出し・かさなり・切れ・小さすぎる字を、47場面で数える（12/26・サーバーは要らない・SUMO_PLAYWRIGHT=<playwright-core のフォルダ>・ぜんぶで約20分）。ja にもある形はのぞく
- `node tools/sim-table.mjs [--seeds 6] [--drive hop|push] [--random 5] [--set key=value] [--stage id] [--stages] [--write]` → 相性表（`--write` で docs/balance.md。`--stages` で土俵ごと＝3シード×左右の表と、標準より強くなる形・弱くなる形を足す）
- `node tools/cpu-pool.mjs [--write]` → サーバーの CPU の相手の顔ぶれを物理で測って server/src/cpu-pool.js に（11/29・すぐ負ける形を外す・約3分）。物理を変えたら作りなおす
- `node tools/nodraw.mjs [ランダムの形の数 10] [シード 3]` → 引き分けなしの確かめ（11/29）：巡業の12の土俵で最長の時間・15秒より長い・取り直し・優勢・引き分けを数える（引き分けは0のはず）
- `node tools/bout-sheet.mjs <左id> <右id> [シード] [出力.svg] [--set key=value]` → 1番をこま割りの絵に（物理の調整用。`rsvg-convert` で png に）

## server/（本物の対戦相手・11/29 #33・#34）
- Cloudflare Worker＋D1。地図と API は docs/server.md。巡業・本場所の相手と勝敗はサーバーが決める（app.js の openSelect → onPick で startBout → fight）。稽古は手元の CPU のまま
- はじめて本場所・巡業に入るとき「同意して始める」（シート s-agree・state.agree＝TERMS_VER。同意するまでサーバーに送らない）。設定に「引き継ぎ」（シート s-hiki）、権利表記のシートに利用規約・プライバシーポリシー・お問い合わせのリンク（ios-kobo のページ・中身は docs/kobo/online.json）。データを消すはサーバーの分も

## src/
| ファイル | 役目 |
|---|---|
| data/config.js | まだ決まっていない数字ぜんぶ（紙・点検・物理・相性表）。変えたら CONFIG_VERSION を上げる |
| data/cpu-shapes.js | CPU の形5つ（釣鐘・タコ・くさび・フック・振り子）＋お手本の人の形 OTEHON（CPU には入れない）。紙の座標 300×420・y 下向き・右が正面 |
| （小判・福箱・実績の数字） | data/fukubako.js の KOBAN・RARITY と data/titles.js の TITLE_NUM。なぜその数字か・1日／1週間／1か月で何がそろうかは docs/economy.md（11/29 #49） |
| i18n/index.js・i18n/ja.json | 言葉（多言語・12/26）：表 `<言語>.json`（平らなキー → 字・入れかえは {name}）。t(キー, {…})＝いまの言語 → en → ja。いまの言語＝?lang= → 保存の lang → 端末（アプリの window.APP_LANGS → navigator.languages）（表 TABLES がある言語だけ）。setLang（保存して読みなおす）・applyText（page.html の data-t を入れかえ・ja は何もしない）・ためしの言語 `?lang=xx`（約1.5倍の幅・はみ出し見）。言語を足す＝表を置いて import と TABLES に足す。過不足は test.mjs が見る。名前のデータ（称号・土俵・紙質・気・番付など）もこの表＝キーの形は docs/i18n-glossary.md。tj(キー)＝いつも日本語・KEEP_JA＝大きい筆文字を日本語のまま出すキー（applyText は書きかえず、訳を data-sub につける・ボタンは訳す）。LANG_NAMES＝言語の名前。keyOf(種類, 字)＝どの言語の字からでもキーをさがす（字で残っている記録用）。日本語のほかは html に .tl と lang |
| data/text.js | 画面の文字の形 T（呼ぶ側は T.…・文は i18n/ の表）。懸賞旗 kensho の名前（どの言語でも日本語）と道具だけの字は、ここに日本語のまま |
| data/bgm.js | BGM の数字（11/30）：場面ごとの大きさ vol と shuffle（取組・福箱は毎回ランダム・ほかは日ごとに2本を交代して、もどったら続きから）・画面 → 場面 SCENE_OF（s-bout は入れない）・切りかえ BGM_FADE・取組の流れ BGM_BOUT（旋回と名乗りで前の曲をおさえる → 「勝負」で取組の曲 → 決着で小さく → 結果で消す）。曲の一覧は data/bgm-tracks.js（tools/bgm_import.py が作る・手で直さない） |
| data/settings.js | 設定の数字：音の大きさ VOL（消す0・小さい0.5・ふつう1＝曲と効果音の両方）・データを消すの待ち WIPE_WAIT・たしかめの次の1回をあける CONFIRM_GAP（データを消す・引退・引き継ぐ）・連打の守り TAP_GUARD（ui/tapguard.js）・ほかのアプリからもどったときの鳴らしなおし AUDIO_WAKE（ui/sound.js）・帳面の取組記録の数 LOG_MAX（30） |
| data/dohyo.js | 土俵の見た目（名前は言葉の表の dohyo.<id>・えらぶ列の短い名前は dohyoShort。1つの土俵＝1項目：紙の箱・氷の箱・激震の箱＋福箱の土俵スキン7つ＝本場所で使う。項目を足せば別の土俵）。fx（'kori'・'gekishin'・'tsuki'・'bane'・'hayate'・'omoishi'・'nukarumi'・'kokizami'・'oouneri'・'oshi'・'kyosho'）＝取組の演出（ui/dohyofx.js・残りの6つは ui/dohyofx-more.js）。スキンは top.img・side.img に Codex の絵（ui/papertex.js の loadPaperTextures がタイトルの間に読む → stage3d の上の面・横の面と fuku.js の小さな見本が使う）。巡業の土俵の絵はタイトルでは読まず、勝負の画面・巡業の見本・力士選出（bout.warm の2つめ）で loadDohyoTextures |
| data/dohyofx.js | 巡業の特殊土俵の演出の数字（11/29・ui/dohyofx.js が読む・見た目だけ＝CONFIG_VERSION は上げない）：ride（粒を土俵の座標で・氷も激震も）・DFX_LAND（落ちた粒が薄れる秒）／氷＝霜（張る時刻・枝の数・長さ・色）・冷気（数・大きさ・濃さ・流れ・落ち方・トンのたびの数）・氷のかけら・細氷／激震＝砂ぼこり（トンの強さに比例）・はねる砂・ひび（のびる回数・長さ・太さ・横の面の割合・枝わかれ）・低い「ゴン」／月 mote・land・end／ばね ring／疾風 wind・scrap・lunge・end／11/29 夜 #47：重石 land・dust・stone・hit・end／ぬかるみ land・slip・drop・splash・end／小刻み sand・end／大うねり wave・land・spray・end／押し kick・end／狭小 edge・end（暗い紙は和紙寄りの色をまぜる）。どの土俵で使うかは data/dohyo.js の fx |
| data/stages.js | 土俵の種類（名前と説明は言葉の表の stage.<id>.name・.note）＝物理の上書き（標準＋巡業の特殊土俵11：氷・激震・月・重石・ばね・ぬかるみ・小刻み・大うねり・押し・疾風・狭小。11/28 夜 #19）＋本場所の土俵＋土俵巡業（2時間ごと・2つ・24時間先まで）。スキンは dohyo.js、物理は ここ。狭小は ringHalf・tawara・startX も変える＝箱・輪・カメラ（stage3d の setDohyo(look, phys)・look.js の viewFollow）と見本（fuku.js の drawDohyoSwatch の3つめ）もその数で。phys だけなら CONFIG_VERSION は上げない |
| data/shikona.js | 四股名の語（上の句・つなぎ・下の句・「id:字」）。はじめから持っている語 SHIKONA_START（かけだしの上の句5・山 川 海 里 富士・つなぎ全部）・相手に使わないなかま SHIKONA_FOE_SKIP。実在の四股名になる字は入れない（test の NG で確かめる） |
| data/shikona-yomi.js | 四股名の語のローマ字の読み（id → 読み・小文字の ASCII）。語を足したらここにも（test が過不足を見る） |
| data/titles.js | 称号（id だけ・27こ・名前は言葉の表の title.<id>）と手に入れ方：はじめから TITLE_START・実績 TITLE_ACH（12こ・文は titleHow.<id>・数字 TITLE_NUM・番付 TITLE_RANK）・のこり14こは福箱（data/fukubako.js の FUKU_TIERS.title） |
| data/banzuke.js | 番付の帯とレート（仮：1500 で序ノ口・100 ごと・2400 で横綱・Elo K=32） |
| data/foelook.js | CPU の相手の見た目の数字（番付ごと：はじめの語・新弟子の割合・ふつうの紙と気の割合・段の重み・番付の称号の段）。見た目だけ（強さは server/src/logic.js の CPU_PICK） |
| data/fukubako.js | 福箱の決まりと数字（小判：勝ち30・負け10・その日の初勝利+100・箱300／段：並70・上20・特上9・極1／称号・紙質・気・土俵の段・語の段）。中身は見た目だけ・小判や箱は入れない |
| data/papers.js | 力士の紙質（地の色・すじ・もよう・tex＝Codex のテクスチャの名前と texSpan）。PAPER_DEFAULT＝和紙 |
| data/fukuart.js | 福箱の絵（Codex）の名前と寸法（上の面のかど・結び目・本体とふたの位置・紐と房の倍率） |
| data/auras.js | 気（オーラ）の種類と色。AURA_DEFAULT＝なし・AURA_BOUT＝取組の中だけ粒を大きく・多く・こく（種類ごとの倍率） |
| data/look.js | 演出の数字（旋回・カメラ・紙の厚み・スロー）。物理にさわらないので CONFIG_VERSION は上げない。取り直しで止める秒 retakeHold（ui/bout.js の retakeShow・retakeGo が「取り直し」と2回目の「勝負」を出す） |
| data/venue.js | 本場所の会場（見た目だけ）：番付ごとの数 VENUE（奥の観客 back・手前の観客 front・屋根 roof・垂れ幕 tare・提灯 lamp・懸賞旗 kensho・明かり light・金雲 kumo・金の飾り kin・紙吹雪 conf・ざわめき zawa・歓声 roar）と、置き場所・時間・色 VL（湧く・降りる・パッの秒は VL.t・ゆれ sway・ちり chiri〔chiri.from の番付から〕・金雲 kumo・金の飾り kin・紙吹雪 conf・座布団 zabuton・観客の席のくじ seatJitter・seatMid〔一番ごとに埋まる席・ずれ・絵をくじびき〕） |
| data/kaijoart.js | 会場の Codex の絵（media/art/kaijo-*）の部品の四角と合わせる所（tools/kaijo_cut.py が書く）。ない絵はコードの切り絵 |
| data/kimarite.js | 決まり手（取組の記録から決める・見た目だけ）。数字は KIMARITE |
| data/shots.js | App Store のスクショの場面の数字（11/30 #64）：見本の部屋 SHOT_SAVE（力士3人・関脇）・相手 SHOT_FOE・場面ごとの止める秒と取組の種 SHOT_SCENES（お手本 対 釣鐘・種30＝押し出しで勝つ）・種 SHOT_SEED・作りものの時計の1こま SHOT_STEP。ストアの絵の6場面（12/26）の形 SHOT_SHAPES（タコの線・大ばさみ・くわがた・ひよこ・大きな体）と力士 SHOT_CAST も。物理や形を変えたら masaka・yokozuna の種をさがし直す（自分が勝つ種） |
| geom/poly.js | 多角形の基本（面積・自己交差・帯で切る・反転） |
| geom/stroke.js | 指の線 → 整数の輪郭（等間隔→なめらか→間引く→整数） |
| geom/check.js | 形の点検（自己交差・小ささ・上中下の面積・足もとの幅・凸に分けられるか） |
| geom/decompose.js | くぼんだ形 → 凸の形（耳切り＋Hertel–Mehlhorn） |
| geom/random.js | ランダムな形（道具用） |
| sim/battle.js | 取組の物理。createBout（1こまずつ・記録あり）・runBout（最後まで）・toLocal・hashText。場外＝重心が土俵の上の面より下・下の地面にふれた・俵（phys.tawara）より外で土俵にふれた（outside・ふれた所を at に）。引き分けなし（v7・11/29）：15秒から10秒ごとにゆれが一段強く（stallStep）・同体は取り直し retake()（result.retakes＝もどしたあとのはじめのこま・立ち合いの勢いを retakeJitter でずらす）・念のための上限 maxTime 90秒と取り直しの上限で優勢 yusei() |
| sim/runner.js | たくさんの取組を少しずつ進める（画面を止めない） |
| sim/table.js | 相性表の集計 |
| sim/bench.js | 指紋用の決まった3番 |
| sim/rng.js | シードつき乱数・FNV-1a |
| game/save.js | 保存（キー `sumo-proto-v1` のまま中身を足す：lang＝えらんだ言語（null＝自動）・best＝本場所のレートのいちばん高かった数（#64・Game Center）・音の大きさ vol（0〜2・前の mute:true は 0・vol 0 のとき mute:true も書く）・力士3枠 slots・active・rate・hon・jun・words＝手に入れた語（前からいる力士の語は持っていることにする）・koban・kobanDay・items（福箱の紙質・気・土俵）・dohyo（本場所の土俵）・力士ごとの paper・aura・titles＝手に入れた称号（前からいる力士の称号は持っていることにする）・streak・keikoWon・mizu〔力水・12/26〕・log〔帳面の取組記録・game/log.js・#28。名前・称号・番付は字のほかに id（ids・ti・ri・cpu）でも残し、logWho がいまの言語の字にする・前の記録は字から keyOf でさがす〕・unlockAll〔道具の「ぜんぶ持っている」・はじめは入〕。試作①②の shape は1枠目へ）。道具の「はじめての流れを見る」用に、いまの保存を `sumo-proto-v1-bak` へ1つだけ取っておく（stashSave・unstashSave）。設定の「データを消す」は wipeSave（両方を消す） |
| game/log.js | 帳面の取組記録（#28）：logEntry（リプレイに要る物ぜんぶ＝両方の形・紙質・気・四股名・称号・番付・土俵の id・シード・動かし方・CONFIG_VERSION・土俵の物理の印 sp・結果と決まり手・日時）・addLog（新しい順・LOG_MAX まで）・cleanLog（読みこみ）・canReplay（版と土俵の物理が今と同じ）・replayBoutOpts（createBout にわたす物＝bout.js と tools/test.mjs で同じ） |
| game/names.js | 四股名と称号（id → 字・ランダム・正しいか）。randomShikona(rng, has)：has＝持っている語の Set → その中から（自分）／なし → 相手用。ownedWords(state.words)。shikonaRomaji(ids)＝ローマ字の読み（Korekara no Botchan）・wordRomaji(id)・shikonaIds(字)＝字 → id |
| game/rating.js | 番付（rankOf・nextRank）・Elo（eloDelta）・仮の相手のレート |
| game/jungyo.js | 土俵巡業の予定（時刻 → 枠 → 2つの土俵・世界で同じ）・取組前の抽選 |
| game/foe.js | CPU の相手（形＋四股名・称号・紙・気・近いレート）。見た目は相手の番付で育つ（序ノ口ははじめの語と新弟子が多い → 上がるほど手に入れた語・称号・紙・気）。makeFoe(rng, レート, 形の顔ぶれ, 自分の四股名)＝サーバーの CPU も使う（11/29 から巡業・本場所の相手はサーバー） |
| game/titles.js | 実績の称号（11/26）：afterBout(state, { mode, winner, kima, foeId, hour }) → 新しく手に入れた称号の id（連勝 streak・稽古で勝った CPU keikoWon も数える）・ownedTitles・achProgress（帳面の実績の、いまの進み） |
| game/fukubako.js | 福箱のしくみ：FUKU_ITEMS（出る物ぜんぶ）・fukuOdds（いまの確率・そろった段は割りなおす）・drawFuku（持っていない物だけ）・addItem・ownedPapers/Auras/Dohyo（2つめの引数で持ち物の Set を渡せる）・kobanFor（取組の小判）・shownItems（道具の「ぜんぶ持っている」＝state.unlockAll のとき、えらぶ画面だけぜんぶ持っていることに。福箱と保存は本当の持ち物） |
| game/gamecenter.js | Game Center（11/30 #64・アプリだけ＝window.APP_* があるときだけ）：gcTitles（実績の称号を手に入れた瞬間＝ti_ → sumo_）・gcHonbasho（本場所のあと・保存の best＝いちばん高かったレート → APP_SCORE）・initGameCenter（開いたときと app-gamecenter で、持っている実績と最高記録を送りなおす）。ID と名前は docs/kobo/gamecenter.json（バッジ docs/kobo/achievements/） |
| data/mizu.js・game/mizu.js | 力水（ちからみず・12/26）：本場所と巡業（サーバーを使う取組）で負けると1つ減り、待てば回復する。数字 MIZU（いっぱい 10・1つ 10分）／しくみ mizuNow（いまの数まで進める・次の1つまでとぜんぶ回復までの ms）・mizuCan・mizuLose・mizuFill・cleanMizu。保存は state.mizu＝{ n, at }（ない人はいっぱいから・時計がもどったらそこから数えなおす）。稽古・力士・福箱・帳面には使わない。決まりはネット副業プロジェクトの claude/code-rules.md の J |
| ui/mizu.js | 力水の見た目：部屋（小判のとなり #home-mizu）と力士選出（#sel-mizu）の数字 → 押すとシート s-mizu（数・ひしゃくの印・回復までの時間）。initMizu → can（app.js の openSelect と選出の onPick が見る＝0 ならシートを出して取組に出さない）・lose（app.js の fight がサーバーの勝敗 res.win==='b' で、取組の前に減らす＝とちゅうで閉じても同じ・結果のひとことに「力水 -1」）・open・paint・set（道具）。開いている間は1秒ごと、部屋と選出は MIZU.tickMs ごとに見なおす |
| ui/ad.js | ごほうび動画の橋（アプリだけ・ios-kobo が window に用意）：adAvailable（APP_AD_REWARD が関数のときだけボタンを出す＝Web と広告なしのアプリは出ない）・adReady（APP_AD_READY）・showRewardAd（'rewarded'・'closed'・'unavailable'・2つ同時に出さない）・initAd（'app-ad' でぬりなおす・'app-ad-open'／'app-ad-close' で sound.js の adAudio＝音を止めてもどす）・adPrivacy／openAdPrivacy（APP_AD_PRIVACY が true の地域だけ、権利表記のシートに「広告の同意の設定」）。見るのは自分で押したときだけ・出せないときも待てば回復 |
| net/api.js | サーバーとのやりとり（#33・#34・くわしくは docs/server.md）：ensureRoom・refresh・syncRikishi・startBout・reportMismatch・pushSave・serverNow・report・block・issueCode・transfer・deleteRoom。つながらないときは NetError（code）→ app.js が力士選出の下のひとこと（T.net）で知らせる |
| data/net.js | サーバーの場所 API_BASE（ページの ?api= で変えられる）・待つ長さ・預ける保存の上限 |
| ui/app.js | はじまり（物理の用意・画面のつなぎ・もどる）：タイトル → 相撲部屋 →「勝負」→ 巡業／本場所／稽古 → 力士選出 → 取組。はじめての流れ（startIntro）：空の部屋 → お手本つきで切る → 初土俵（釣鐘・戦績に数えない）→ 四股名をさずかる（s-meimei）→ 部屋 |
| ui/heya.js | タイトル・相撲部屋（小判・メニュー：勝負・力士・福箱・帳面・設定。番付は 勝負 → 本場所 の中）・勝負（巡業／本場所／稽古）。土俵巡業の予定は 勝負 → 巡業 で見る。部屋の自作力士がときどきぴょこっと跳ねる（hopLater・たまに2回）。まわりに気（auraPreview） |
| ui/tapguard.js | 連打の守り（11/30）：画面・シート・取組の結果 #result・福箱の中身 #fk-reveal が出た／消えた瞬間から、人のタップ（click）をしばらく受けない（連打が続くあいだはのばす・出てから max まで）＝連打で次の画面の同じ所のボタンを押さない。app.js の boot が initTapGuard。なぞる・旋回を飛ばす（pointerdown）とコードからの click はそのまま |
| ui/choose.js | えらんだ瞬間の動き（部屋と勝負のメニュー）：朱の筆の帯をベタッと＋太鼓「ドドン」（taiko を2回）→ ほかの列は下へ抜けて消える → 次の画面。もとにもどすのは app.js の enter（reset）。演出を短く・動きを減らす設定では短く |
| ui/roster.js | 部屋の力士（3枠のカード renderSlots）・力士の編集（ページは「名前」＝上の句・つなぎ・下の句／「称号」＝称号と「称号の手に入れ方」／「見た目」。くるくるで選ぶ・まわすと名前がそのまま変わる・保存は止まって0.3秒後・おまかせはスロットのようにまわる・切り直す・引退は2回押す）。見た目＝紙質と気のくるくる（持っている物だけ）。編集の名前は字の大きさを変えない（paintEdName・--n は ED_NAME_COL＝いちばん長い「上の句＋つなぎ」と「下の句」の長いほう）。1列で入らないときだけ2列に（はかるのは ResizeObserver で見えたとき・折る所は edNameBreak＝2列の長さが近いほう）・名前は上ぞろえ |
| ui/sub.js・ui/fit.js | ほかの言語の見た目（案 A・12/26・日本語では何もしない）。sub.js：TL（日本語でない）・addSub(要素, 訳)＝そばに小さい訳 `small.tr`・subOf(キー)・nameParts(名前)＝{ big, sub, say }（四股名＝漢字＋ローマ字・文の中はローマ字）・pairOf（称号・番付）・textLen（字の長さ・ラテン文字は幅で）・SEP。putPairs(要素, [[prefix, 字], …])＝「日本語 訳 · 日本語 訳」を1まとまりずつ .np でつつむ（折るときは日本語と訳の間）。訳が大きい字と同じなら出さない（部屋のメニューだけ場所をのこす .tr.same）。取組の結果で右の列が2つ（昇進＋称号など）のときは .ttl-gain.dense＝訳は金の小さい字と同じ行（bout.js の showTitles・clearKima）。結果のまま画面の大きさが変わったら、止まって 0.15秒で寸法と訳の左右を決めなおす（bout.js の refitSoon・もらう処理はしない）。訳を出さない見出しは h1.notr（訳のぶんの高さを引かない）。韓国語と中国語の字は、縦書きの送りが正しい端末の字を名前で先に（system-ui だけにしない）。大きく出す字は tj(キー)。fit.js：画面が出た・字が変わったときに、入らない字を小さく（10px まで・だめなら折る .fold）。見た目は style.css のいちばん下の `.tl …`。画面に大きい字を足すときは、tj＋addSub と fit.js の RULES に1行 |
| ui/tate.js | 縦の送りがない端末（#78・ko と zh だけ）：字が読みこまれたあとに縦書きで2字の送りをはかり（noAdvance）、字の半分より小さければ html に .tsumi。そのときだけ fit.js の run の頭で stackTate が、縦書きで端末の字の所を1字ずつ bdi.tsu（幅が1字ぶんの横書き）にして積む（ローマ字と数字は横倒しのまま・筆文字はさわらない）。結果の画面は寸法をはかる前に bout.js が自分でよぶ。まねは i18n_look.mjs の --tate |
| （縦の字の大きさ） | 番付表の縦の字は、入れ物（見出し h1・主役 .hero・列 .cols>*・土俵巡業の札 に container-type:size）の高さ 100cqh と字の数 --n から大きさを決める＝どの画面の高さでも1列に収まる。字を入れるときは roster.js の fitText・setN・headText（見出し）で --n を。ならんだ物（力士の札・福箱の帯・取組の上の名前・カットインの東西・くるくるの列）は、いちばん長いものに合わせて同じ大きさ（roster.js の sameSize など・11/26「統一感」） |
| （画面の倍率 --u・#46） | iPad の縦などで全体を同じ比率で大きく：page.html のいちばん上の script が --u＝min（帯の幅÷390, 高さ÷844）を 1〜1.4 で決める。tools/build.mjs の scalePx が style.css の px をぜんぶ calc(Npx*var(--u)) にする（@media の条件・/*u0*/ の行・0px はそのまま）。JS で px を決めるとき（ui/roller.js の --fit など）は --u をかける。transform・zoom は使わない（指の位置と 3D の大きさの計算がずれない） |
| ui/roller.js | くるくる（たての一覧を指でまわし、真ん中の行に止める＝scroll-snap）。createRoller(列, onPick) → set(語, いまの id)・roll(id)。真ん中は横いっぱいの朱の帯（style.css「くるくる」） |
| ui/fuku.js | 福箱の画面（箱は ui/fukubox.js → 中身の札は ui/fukureveal.js）と「出る物と確率」・土俵の小さな見本 drawDohyoSwatch（取組と同じ四角い箱を正面の少し上から・巡業の開催中と土俵えらびも使う） |
| ui/fukureveal.js | 福箱の中身の見せ方（11/27・版58）：札（和紙の短冊・裏は漆に金の「福」）が舞い上がってくるっと表へ → 名前を筆で → 段の判子をドン。段ごとの飾りは TIER（並＝生成りの紙吹雪すこし／上＝藍の罫と紙吹雪／特上＝朱の罫と帯・紙吹雪・金雲・ゆれ・拍手／極＝金箔の札・金屏風・金雲・金箔・きらめき・ゆれ・歓声と拍手）。時間は REVEAL_TIME（CSS の --fk-*）。うしろの canvas #fk-back（屏風・金雲・紙吹雪の半分）と前の #fk-front（紙吹雪の半分・極の金雲1つ・金箔・きらめき）。絵は気の紙吹雪・箱の金箔ときらめき・会場の金雲・紙質の和紙と金箔を使いまわす |
| ui/fukubox.js | 福箱の箱（11/26・Codex の絵）：金の漆の箱に紫の組紐（まっすぐな紐の絵を箱の面に沿った線に並べ、箱の形で切る）。play：ゆれる → 結び目がゆるむ → 紐が結び目へ引かれて落ちる → ふたが抜ける → 光の筋・煙・金箔・きらめき（PERIOD の end で中身・fxEnd で止まる）。段では変えない |
| ui/chomen.js | 帳面（s-chomen・#28）：切りかえ（取組記録・実績・図鑑＝力士の編集と同じ .rl-tabs）・中は番付表の列を右から横にすべらせる（.chlist＝grid の列・direction:rtl）。取組記録＝押すと app.js の replay（保存から同じ取組を作りなおす・bout の opt.replay＝「帳面へ」だけ・記録にさわらない）・見られない取組は「見られない」。実績＝？？？＋条件＋いまの進み。図鑑＝種類ごと（紙質・気・土俵・称号・四股名の語）・持っていない物は？？？＋手に入れ方（福箱は段だけ）・見本は見えている列だけ描く（IntersectionObserver・気は見えている間だけ動かす）。そろえたごほうびはない |
| ui/titlelist.js | 称号の手に入れ方（編集の「称号の手に入れ方」から・シート s-titles）：持っている＝名前、持っていない＝？？？。取組の実績は条件、福箱は段だけ |
| ui/art.js | 絵（script の art-<名前>）を使うときに1枚ずつ blob URL の画像に・decode でほどいてから渡す（artImage・artImages） |
| ui/match.js | 土俵巡業の予定・番付（本場所）・土俵えらび（initDohyoPick：番付の「土俵：○○」から・挿し絵つき・本場所の土俵スキン）・力士選出（相手は取組まで「？」・上に部屋の番付・レート・勝敗） |
| ui/cut.js | 切る画面（show(形, { demo }) で、はじめての人に人の形 OTEHON を型抜きの点線で出す。描いている間も消さない・はじまりは朱の丸と「ここから」・向きの矢じるし） |
| ui/pick.js | 稽古：相手をえらぶ画面（CPU 5体・全員と取る ●○） |
| ui/bout.js | 取組の画面（記録を再生）：墨 → 旋回 → 真横 → 勝負 → 取組 → 決まり手。タップで旋回を飛ばす。start(…, opt) の opt で土俵・名前・結果のひとこと（番付の増減）・動かし方 drive・リプレイ replay（「帳面へ」homeLabel・onHome だけ）。onResult(結果, 決まり手, { seed, drive })＝3つめは帳面の取組記録に入れる物。巡業は旋回のあいだに土俵の名前を右に縦書きで（#stagename・snAt〜snOutAt）。本場所は旋回のはじめに対戦のカットイン（#vs・vsAt〜vsEnd・長さは look.js の vsSec／演出を短くでは vsShortSec ぶん「勝負」をおくらせる・タップで消える・東西の名前は vsFit で斜めの切れ目にかからない大きさに）。onResult が { text, titles } を返したら、称号を結果の右に縦書きで（#r-title）。結果の決まり手は画面のどまんなか・勝敗の判子はそのすぐ左（.verdict は3列の grid）。結果のボタンはいちばん下に「部屋へ｜次の取組（稽古はもう一番）」を同じ幅で横に（.r-pair・初土俵は部屋へを visibility で隠して場所は残す）・稽古だけその上に相手をかえる・切り直す（#r-sub） |
| （結果の画面・#48） | ui/bout.js の fitKima：結果が出たら、カメラを上げる高さと引く倍率（data/look.js の resultLift・resultFar が上限）をいくつかためし、決まり手のたての列に入る力士の紙のいちばん上（と土俵の奥のへり・11/30）が決まり手の下より下・土俵の箱の下がボタンより上になる、いちばん動きの小さい組をえらぶ（resultSec でなめらかに）。どれでも足りないときは決まり手の字を小さく（kimaMin×--u まで）。巡業の和紙の帯2本は幅をそろえる（evenBands）・本場所の会場では字に墨のにじみ（#s-bout.kaijo）・トンの線は決着で消す・特殊土俵の名乗りは力士がかかりはじめたら引く（snHit・LOOK.snMin） |
| （決まりの文・11/30） | ui/bout.js の measureKind・fitKind：「〜の体が土俵についた」は1行。横の面の幅に入らないときは字を小さく（data/look.js の kindMinPx まで）・それでも入らないときだけ2行（.wrap）。字の幅は結果が出たときに1回だけはかる |
| ui/stage3d.js | 2.5D（Three.js）：紙の箱の土俵（setDohyo で切りかえ・前の床と絵は外す）・紙の力士（厚み・影）・カメラ（旋回と真横）・project（描く座標→画面） |
| ui/venue.js | 本場所の会場の書き割り buildVenue(THREE, 番付の順)：真横のカメラから見る奥と手前だけ。旋回のあいだは土俵だけ（暗い）→ 観客が下から湧く（段ごとに1つの形・湧くあいだだけ形を書きかえる）→ 屋根と幕（小結から金の飾り：房飾り・大関でしめ縄・横綱で扇）・垂れ幕・提灯が上からストン → 明かりがパッ（time(秒) が明かりを返し、stage3d の lights が日の光とスポットを変える）・横綱は懸賞旗が旋回のあいだ回る。layout が真横の画面の上のはしに屋根と提灯を合わせる。絵は loadVenueArt（タイトルの間に読む）。空気感（11/27）：tick(秒)＝毎こま（観客のゆれ・金雲が流れる・光の中のちり・紙吹雪・座布団／動いている演出があれば true）・cheer('clash'｜'end', {win, conf, zabuton})＝沸く・reset・cues＝幕のストン・明かりのパッの音の秒（bout が鳴らす） |
| ui/dohyofx.js | 巡業の特殊土俵の演出（11/29・氷と激震／夜に月・ばね・疾風＝ひかえめ：月＝立ちのぼる月の砂・着地（足が上の面から浮いて、またふれた）でふわっと舞う砂・決着で星くず／ばね＝着地に墨の輪〔土俵の上の面の RingGeometry を6つ使いまわす〕／疾風＝風の筋〔lineSprite〕と葉っぱ〔mode 5 ひらひら〕・飛びこみのうしろに風の筋。どれもトンでは出さない・音は足さない・霜とひびの板は氷と激震だけ）。stage3d が作る（stage.dfx）・bout が reset（start）・tick（毎こま）・end（決着）・busy（描くのを休んでよいか）をよぶ。物理にはさわらない：記録の前のこま〜今のこまを読んで、トン（上の面の y が上がりはじめ・強さ＝ふつうのトンの何倍か）・ぶつかり・すべり（足＝いちばん下の点が上の面にふれて速く動く）を見つける。土俵の面に重ねる透明の板（上の面 1024×512・横の面4つで1枚・canvas に描きためて、変わったときだけ GPU へ・1秒に15回まで）と、粒（THREE.Points の shader・丸いもや／横に長いもや／かけらの3たば・床と同じ座標＝air を -ry ずらす。data の ride（氷・激震）は土俵の座標＝トンでゆれない。落ちた砂・かけらは止まって DFX_LAND 秒で薄れる・演出のある土俵は床が深さを書かない＝床の近くのもやが切れない）。氷：霜が張る（旋回のあいだ・横の面の上のふちから羽の形）・冷気（ふちから流れて落ち、床で広がる）・すべると氷のかけら・ぶつかると氷がはじける・細氷・決着で氷のかけら（割れ・ひびは入れない＝11/29 しょーくん）。激震：トンのたびに下から砂ぼこり・上の面の砂がはねる・ひび（横の面が多め・ふちが欠ける）・強いトンで低い「ゴン」・決着で砂ぼこりとひびの星。冷気と細氷は決着で止める（消えたら描くのを休む） |
| ui/dohyofx-more.js | 巡業の特殊土俵の演出・残りの6つ（11/29 夜 #47・ひかえめに）：ui/dohyofx.js が createFxMore(窓) で作って、reset・play（記録のこま）・touch・land（着地は dohyofx.js の lands）・stream（決着の前だけ）・end・endLoser（ついた所のない決着＝負けた力士の足もと）・stop をよぶ。重石＝着地とぶつかりで低い砂けむり（横に長いもや）＋小石がはねてすぐ落ちる／ぬかるみ＝足が面にふれたまま体が速く動く（すべる・ふんばる）と泥のしずく・着地で泥のはね／小刻み＝上の面のふちから砂がさらさら（トンに合わせない）／大うねり＝奥に波の筋（waveSprite・たば wave・向きは取組ごとにくじ・決着で止めて薄れる＝粒の fo）・高い着地で白いしぶき／押し＝体どうしがふれて足が面にあるあいだ、足のうしろに土の粒／狭小＝足が俵にかかると、ふちから砂がぱらっと。どれもトンでは出さない・音は足さない・物理にさわらない |
| ui/dohyofx-paint.js | ui/dohyofx.js の描きかた：面の板 makeFace（m で描く）・霜の羽 frostSegs／drawFrost（いまは data の top・side＝0 で出さない・11/29）・ひび drawCrack（ぎざぎざ・下にだけ明るいふち）・欠け drawNotch・割れの星 drawStar・粒の絵（丸いもや・横に長いもや・かけら・風の筋 lineSprite・波の筋 waveSprite） |
| ui/fx.js | 上にのせる2Dの演出：はじまりの墨の筆・墨のしぶき・集中線・トンの合図・体がついた所 |
| ui/unpack.js | 重いもの（lib-rapier・lib-wasm・lib-three）を base64 → gzip からもどす。unpackLib(id)・gunzip（古いブラウザ用・tools/test.mjs で zlib とくらべる） |
| ui/sound.js | 効果音（Web Audio）。unlockAudio（最初のタップ）・playSfx・loopSfx（鳴らしつづける・会場のざわめき・vol/stop）・setVolume（効果音の大きさ・0＝鳴らさない）・audioCtx と onAudio（BGM が同じ ctx を使う）・ほかのアプリ（プライバシーポリシーの Safari など）からもどったら、間をあけて何回か鳴らしなおす・鳴っているのに時間が進まなければ止めてから鳴らしなおす（AUDIO_WAKE・12/1）・電話や Siri のあと止まったままなら次のタップで鳴らしなおす・adAudio（ごほうび動画の画面のあいだは止めて、鳴らしなおしもしない・12/26） |
| ui/bgm.js | BGM（11/30）。forScreen（app.js の show が画面ごとに）・play（場面）・duck（いまの曲を k 倍へ）・fadeOut・prefetch（勝負前の曲が鳴りはじめて 1.5秒あとに次の取組の曲を読む）・まだデコードしていない曲は画面の札が入り終わってから読む（BGM_FADE.wait）・setMusicVolume（設定の「曲」）。曲は使うときに1曲ずつ fetch してデコード（2曲まで持つ）・つなぎ目のないループを loopEnd＝samples÷44100 で・mp3 の頭のすき間は頭の無音を数えて飛ばす。取組の流れは bout.js の start・「勝負」・ending・showResult から呼ぶ |
| ui/report.js | 通報のシート s-report（#34）：形がへん・名前がへん・ブロックだけ。取組の結果（r-sub の「通報」）と帳面のリプレイから。オンラインの取組は帳面の sid（サーバーの取組の id）を持つ |
| ui/settei.js | 設定（部屋のメニューの「設定」・s-settei）：番付表の列＝音（曲と効果音の2行・.setcol.two・縦の切りかえ .vseg・保存の bgm と vol）・演出（短く）・ことば（シート s-lang＝言語の一覧・いちばん上は端末に合わせる＝保存 null・えらぶと setLang で読みなおす）・権利表記（シート s-rights → 全文 s-license＝assets/ の licenses を fetch）・データを消す（押すたびに字が変わり3回めで消す → タイトルから＝はじめての流れ）。いちばん下にあそび工房のロゴ（#st-kobo・12/26 連絡 B8）：和紙の札にのせる（style.css の .kobo-logo・高さ 54px・背の低い画面は 44px）・押せない・SVG を字で読んで blob で渡し、読めたときだけ出す。**`#st-hiki` の id・class・type と `#s-settei` の id は変えない**（工房の取りこみの目じるし・工房は `#st-hiki` のすぐ後ろに「ゲーム工房にもどる」を足す＝ロゴは footer の外に置いてあるので、その下に来る） |
| ui/toolsheet.js・toolsheet-off.js | 道具のシートのつなぎ（ぜんぶ持っている・小判・本場所の会場〔会場を見る＝その番付の会場で取組〕・決着の演出・巡業の土俵＝氷・激震・月・ばね・疾風・重石・ぬかるみ・小刻み・大うねり・押し・狭小の取組を見る〔app.js の demoBout・記録にさわらない〕・はじめての流れを見る・力水の数をかえる／「動画のまね」＝アプリの橋のにせもので 見終わった・閉じた・出せない をためす〔12/26〕）。index.html は off（試しの切りかえを切る） |
| ui/shots.js | App Store のスクショの場面（11/30 #64）：navigator.webdriver のときだけ `location.hash='shot=<名前>'`（読みこみと hashchange）で title・cut・bout（氷の土俵の激突）・kaijo（本場所の会場の明かり）・result（押し出し・昇進・称号）。場面のあいだ（window.__sumoShot）は保存・サーバー・称号・Game Center なし。Math.random を種で固定し、performance.now と requestAnimationFrame を作りものの時計（1こま50ms）にして決まった秒で止める＝何回撮っても同じ絵。`bout:7.4:9` のように秒と種をかえて調整。ストアの絵の6場面（12/26）：saikyo（激突）・egaku（指でなぞって切る。`egaku:4.25` で切り終わり）・dekita（その形の力士がいる部屋）・masaka（ひよこが大きな体に勝つ）・minna（対戦のカットイン）・yokozuna（横綱に昇進）。止まったら window.__sumoShotEnd に名前が入る |
| ui/tools.js | 道具（指紋・相性表）。試しのページだけ（toolsheet.js から） |
| ui/ink.js | 墨・和紙の描きかた |
| ui/papertex.js | 紙質と土俵のもようのタイル（paperFill・patternFill）。紙質に tex があれば Codex のテクスチャ（loadPaperTextures でタイトルの間に読む）、なければ・読む前はコードのもよう。見た目だけ |
| ui/aura.js | 気を描く（createAura：取組の fx の上・auraPreview：部屋・編集・福箱の見本）。粒の半分ほどは力士のうしろ（draw の mask＝見本は力士の絵の canvas・取組はふたりの紙の形を画面に写した polys で切りぬく＝相手のうしろにもかくれる）。稲妻は頭より上から落ちる・左右と高さと長さは毎回ちがう。粒は Codex の絵（ki-*・fx-wisp・fx-leaf・fx-glint・墨のけむりは白い絵を墨の色にそめる）、読みこむ前はコードの線と四角。見た目だけ |
| ui/btnart.js | ボタンの絵（朱の筆の帯・和紙の筆の帯・字の下の筆の線・筆の輪）を SVG で作って CSS の変数 --b-… に入れる。ピルの形にしない |
| ui/obi.js | 広い画面（iPad・パソコン）で遊ぶ帯 #app の左右にあまる所の地（12/26）：墨で染めた和紙のせんいを SVG のタイルで作り、CSS の変数 --obi に入れる（style.css の body・#app は墨の地＋二重の罫を box-shadow で）。スマホでは見えない。スマホを横にしたとき（横長で高さ 500px まで・幅 560px から）は page.html の #yoko（#app の外・画面いっぱい）で「縦にしてね」だけ出す＝出す・出さないは style.css の @media だけ（JS なし・字を打っている間は出さない）。字は html.tate・html.yoko |
| ui/page.html・ui/style.css | 画面のもと・見た目。字は日本語のまま書き、`data-t`（中の字）・`data-t-aria`・`data-t-ph` に言葉の表のキー（字を直すときは i18n/ja.json も同じに。筆の絵の字〔紙一重・東西・勝負など〕はキーなし）。編集と帳面の切りかえは `data-tab`。部屋などの画面は案A「番付表」（`.screen.v`＝右に縦の見出し・`.hero`・`.frame2`＝二重の罫・`.cols`＝右から縦の列・`.fit`＝字の数で大きさを合わせる・いまの／主＝縦の朱の帯）。動き：画面を開くと app.js の enter が `--i` をふって、列が右から順にシュッと入る（筆の音つき）・選出は朱の判子「出」 |

## 決まり（物理）
- 決定論版の Rapier。時間きざみ固定（1/120秒）・作る順番固定・シードつき乱数
- 勝敗にかかわる計算は四則演算だけ（Math.sin・Math.cos・Math.sqrt を使わない）。見た目・形を作るときだけ使ってよい
- 輪郭は整数の座標が正。対戦・保存・サーバーはそれだけを使う
- 勝敗：体（紙の bodyLine＝下のエリアのはじまりより上）が土俵についた・場外（重心が土俵の面より下 or 下の地面にふれた）・念のための転倒（約137°を0.5秒）・同時は引き分け・時間切れは引き分け。凸の形は bodyLine で「体」と「足」に切って当てる
- 画面のカメラは土俵にくっつける（描くときの y＝物理の y − 土俵の上の面の y。土俵のトンで画面をゆらさない＝画面酔い対策）。画面のゆれ・フラッシュは入れない
- 突進は2種類：hop（トンのたびに前へぴょこっと・ふだん）／push（足の踏ん張りに比例して押しつづける）

## media/（もとの絵と音。ビルドが assets/ に名前の印つきで置く）
- sfx/*.mp3：効果音10こ（koe-irai の sfx/ の7つ＋カットインの kin〔Oculus・CC BY＝クレジットに1行〕＋コードで作った don〔えらんだとき・決定のボタン＝choose.js の DON_VOL〕と shu〔画面の札が入る＝app.js の enter〕・作り直しは `python3 -I tools/sfx_synth.py`＋コードで作った fude〔名前を筆で書く・`python3 -I tools/fude_synth.py`〕・切る画面の線は pen（koe-irai）・出どころは docs/sounds.md）。本場所の会場の音6つ（zawa・doyo・kansei・pa はコード、hakushu・suton は koe-irai）は `python3 -I tools/kaijo_sfx.py --koe <koe-irai>`
- art/*.webp：Codex の絵（福箱の箱・紐・開ける演出・紙質のテクスチャ）。一覧と出どころは docs/art.md。切り方 `python3 -I tools/art_cut.py <PNG> <型> <名前…>`（型：row3・himo・fx・tex）

- brand/kobo-logo.svg：あそび工房のロゴ（顔と字だけ -compact）。asobi-talk の public/img/brand/asobi-kobo-logo-compact.svg をそのまま写した物（形・色・比は変えない・直すときは写しなおす。決まりは asobi-talk の docs/brand/README.md）。ビルドが assets/kobo-logo.<印>.svg に置き、window.SUMO_ASSETS.brand に書く

- fonts/：字のもと（ttf・OFL）としぼった woff2・fonts.json（tools/fonts.py が作る）。出どころは docs/fonts.md

- bgm/*.mp3：BGM 21曲（11/30・koe-irai の Lyria の曲のつなぎ目のないループをそのまま・部屋2・勝負前2・取組12・力士2・福箱3＝場面-番号）。取りこみは `python3 -I tools/bgm_import.py --koe <koe-irai>`（どの曲かは中の PICK・大きさをはかって data/bgm-tracks.js を書く）。出どころは docs/sounds.md の「BGM」

## 自動で作るファイル（読まない）
- index.html・assets/（ビルドが作る・中身の印つきの名前）・docs/balance.md・node_modules/・package-lock.json

## 軽さの記録（code-rules C・CPU ×4 の headless Chrome・3回の中ほど）
- 11/30 BGM（#59）と音の軽さ：index.html 0.61MB・assets 13.86MB（曲 21・7.2MB＝使うときに1曲ずつ読む）。タイトルまで（約0.65秒）・取組のこま（中央 33ms）は曲なしと同じ。1分の曲のデコードで手が 55〜70ms 止まる → まだ読んでいない曲は画面の札が入り終わってから読む（BGM_FADE.wait 0.55秒・部屋へは約0.8秒・勝負へは約1.3秒のところ）。デコードした曲のメモリは1分のステレオで約23MB（2曲まで持つ）。モノラルにすれば半分（音の広がりは減る・まだしない）
- 11/29 夜 #47 残りの6つの演出（ui/dohyofx-more.js）：index.html 0.59MB のまま（絵の足しなし）。取組 9秒の JS（CPU ×4・旋回のあと9秒・4回）：重石 0.6〜1.56・ぬかるみ 0.64〜1.61・小刻み 0.56〜1.36・大うねり 0.6〜1.26・押し 0.98〜1.47・狭小 1.29〜1.44 秒（疾風 0.86〜1.2）。ばらつきは取組の長さ。演出を外して押し・ぬかるみをはかっても同じくらい（0.46〜1.54）＝演出の重さは目に見えない
- 11/30 #52 の最終点検：index.html 0.586 → 0.605MB・assets 6.68MB のまま・タイトル（CPU ×4）約0.8〜1.0秒・取組5番のあとのメモリ 6.8MB（もれなし）・止まった画面は 0〜10ms/秒（くわしくは docs/debug.md）
- 11/29 氷と激震の演出（ui/dohyofx.js）：index.html 0.56 → 0.58MB（絵の足しなし）。取組 9秒の JS（CPU ×4）：標準 約0.9秒・氷 約1.45秒・激震 約1.2秒。土俵を作りかえたあとの1こま目 約130 → 約210ms（氷・粒の shader と板を GPU へ送る。巡業は力士選出の warm で先にすむ）。tick は1こまふつう 3ms より短い
- 11/29 帳面（issue #28）：index.html 0.518 → 0.532MB・assets/ 6.57 → 6.59MB（字の足し）。タイトルまで・取組の longtask は前と同じくらい（ばらつきの中）。帳面を開く longtask 1回 約80ms・四股名の語（132列）1回 約90ms・ほかの切りかえは 0。保存は30番で約26KB
- 11/28 設定・字の同梱（issue #27）：index.html 0.52MB のまま・assets/ 5.35 → 6.57MB（字 1.21MB・ライセンス 21KB）。タイトルまで 約1.6 → 約1.1秒・物理と3Dまで 約1.8 → 約1.2秒（Google Fonts を待たない）。取組の longtask は同じくらい（headless は SwiftShader でばらつく）
- 11/28 出口を index.html＋assets/ に（D）：index.html 5.63MB → 0.52MB・assets/ 110こ 5.35MB（絵 92・効果音 17・wasm 1）。2回目からは assets/ がキャッシュから読まれる
- 11/26 福箱の絵（Codex 17枚）を足して index.html 1.84 → 2.51MB → 同じ日の軽量化で 2.28MB：絵を品質74〜76・すけ具合70で入れなおし、結び目・房・紐は描く大きさに合わせて小さく（490 → 316KB）・テクスチャは 448px 品質70。絵は1枚ずつの script（大きな JSON を読まない・画像にしたら消す）・decode してから描く・福箱は待ちの箱を先に、開ける演出の絵はあとから読む・福箱の canvas は細かさ2倍まで。開ける動き（CPU ×4）：1こま 約28 → 約20ms・固まり 2〜9回（最大110ms）→ 2回（最大70ms）・JS のメモリ 22 → 21MB
- 11/26 紙質のテクスチャを13種ぜんぶに（10種・約0.15MB）→ index.html 2.45MB・気の粒の絵16（約83KB）→ 2.56MB
- 中身の内わけ（2.28MB のとき）：物理の wasm 1.23MB・絵 0.42MB・ゲームのコード 0.26MB・three 0.22MB・効果音 0.07MB・物理の JS 0.05MB・CSS 0.04MB（wasm を別ファイルにするかは工房に入れる前に司令塔と相談）
- 11/25 軽量化：index.html 4.39 → 1.75MB／タイトルが出るまで 約1000 → 約650ms／物理と3Dの用意まで 約1050 → 約850ms／いちばん長い固まり 約220 → 約140ms／メモリ 17 → 11MB／旋回中の1こまの描画 22 → 12回（影は物が動いたときだけ）／結果が出てからの描画 毎秒約240回 → 0（大きさが変わったら1こまだけ）
- fps は headless だと画面描きがソフト（SwiftShader）なので目安にならない。くらべるのは描画の回数と固まりの長さ
