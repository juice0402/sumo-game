# お店（App Store）の文の下書き

ゲームのチャット【sumo】が書き、【ios】が ios-kobo の apps/sumo/store に取りこむ（直すときは、ここを直して【ios】に伝える）。ゲームの index.html には関係しない。

ねらい（12/26 しょーくん）：「自分で最強の形を発明するゲーム」。紙相撲のまま、創造・実験・物理・シュールさを前に出す。

## ファイル（言語ごとのフォルダ：ja・en-US・de-DE・fr-FR・es-MX・pt-BR・ko・zh-Hans・zh-Hant）
- name.txt（30字まで）・subtitle.txt（30字まで）
- keywords.txt（コンマ区切り・100字まで・名前とサブタイトルの言葉は入れない）
- description.txt・promotional_text.txt（170字まで）・release_notes.txt（その版で変わったこと）

## 形（ios-kobo の apps/<アプリ>/store/ja と同じ・12/26 に apps/sumo と apps/imo を見て合わせた）
- 名前は「題：ジャンルの言葉」（全角の「：」）
- 説明は ですます調：はじめの2〜3行 → 「■ 見出し」と文の段を4〜5つ → 【こんな人におすすめ】を3つ → さいごに「課金なし・アカウント登録なし…」の行
- 宣伝文も ですます調。変わったこと（release_notes）は ですます調で1行に1つ・行の頭に記号なし
- ja のほかの8言語は 12/26 に作った（用語は docs/i18n-glossary.md と src/i18n の表にそろえる）。name はしょーくんが決める

## 決まり（いも工場と同じ）
- 絵文字と ★ などの記号なし（■ はよい）
- ゲームの中にない物・できないことを書かない。値段の約束（無料など）をキーワードに入れない
- 福箱の中身は見た目だけ、と書く。広告は「見るかどうかは自由」と書く（「広告なし」とは書かない）
- 実在の力士・団体の名前は入れない

## カテゴリの案
- いま（ios-kobo の app.json）：GAMES_SPORTS・GAMES_STRATEGY → 案：GAMES_CASUAL・GAMES_SIMULATION（決めるのは【ios】としょーくん）

## スクショのならび（場面は `#shot=<名前>`・src/ui/shots.js。字は絵の上に重ねる＝ゲームの画面には入れない）
1. saikyo「どんな形が最強だ？」
2. egaku と dekita「描いた形がそのまま戦う！」
3. masaka「まさか、これが最強！？」
4. minna「みんなの力士に挑め！」
5. yokozuna「目指せ、横綱！」
