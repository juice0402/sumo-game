# サーバー（本物の対戦相手・11/29 #33・#34）

設計と決まりはネット副業プロジェクトの claude/sumo-server.md。ここは中身の地図。

- 形：Cloudflare Worker「sumo-api」（https://sumo-api.juice-juice-0402.workers.dev）＋D1「sumo-db」（APAC）。勝敗はゲームと同じ src/sim の runBout で、「勝負」を押した時点にサーバーで決める
- 出す：main にマージしたあと .github/workflows/server.yml（テスト → `wrangler d1 migrations apply --remote` → `wrangler deploy` → /v1/health）。秘密 CLOUDFLARE_API_TOKEN・CLOUDFLARE_ACCOUNT_ID がなければ飛ばす。夜の作業はリモートの D1 とアカウントをさわらない

## ファイル
| ファイル | 役目 |
|---|---|
| server/src/index.js | 入口・API・D1 の読み書き・Cron（古い物を消す cleanup）。CORS は *（合鍵は Authorization ヘッダー） |
| server/src/logic.js | Worker にたよらない所（決まりの数字 LIMIT・相手をさがす幅 RANGES・形のバイト列 packPts/unpackPts・力士の点検 checkRikishi・土俵 stageOk・取組の物 fightOpts・CPU の相手 cpuFoe・Elo rateAfter）。tools/test.mjs も読む |
| server/src/admin.js | 管理ページ /admin（しょーくんだけ・合言葉＝Worker の秘密 ADMIN_KEY）：通報の一覧（形の絵・四股名・件数）→ もどす・消す・部屋ごと止める。D1 の大きさ（3GB をこえたら朱の帯） |
| server/src/cpu-pool.js | 自動で作る（`node tools/cpu-pool.mjs --write`・手で直さない）：CPU の相手の顔ぶれ28。候補（ランダムな形・CPU の形をくずした形・左右反転）を CPU の5つの形と30番取らせて、すぐ負ける形（1.5秒より早い負けが3つ以上）と弱すぎる形（勝ち0.25未満）を外した。物理を変えたら作りなおす（tools/test.mjs が版を見る） |
| server/src/sim.js | Worker の中の物理（import した wasm で Rapier を用意） |
| server/tools/prep.mjs | rapier.cjs の base64 の wasm を server/gen/ の .wasm と .mjs に（Worker はバイト列から wasm を作れない）。gen/ はコミットしない |
| server/migrations/ | D1 の表（0001_init.sql・0002_safety.sql＝通報・ブロック・引き継ぎコード） |
| server/test/run.mjs | 手元の workerd＋手元の D1 で API を通して確かめる（サーバーと node の勝敗が同じかも） |
| server/wrangler.toml | Worker・D1・Cron（毎日 4:17 日本） |
| src/net/api.js | ゲーム側：部屋（ensureRoom）・番付と勝敗（refresh）・3体を送る（syncRikishi）・取組（startBout）・ずれの知らせ・保存を預ける（pushSave）。serverNow＝サーバーの時刻（巡業の土俵の抽選） |
| src/data/net.js | サーバーの場所 API_BASE・待つ長さ・預ける保存の上限・利用規約などのリンク LINKS・同意した版 TERMS_VER（＝docs/kobo/online.json の date）。`?api=http://127.0.0.1:8799` でページから変えられる |
| src/ui/report.js | 通報のシート（形がへん・名前がへん・ブロックだけ）。取組の結果と帳面のリプレイの「通報」から |
| docs/kobo/online.json | 利用規約とプライバシーポリシーの中身（ja・en）。【ios】の ios-kobo が読んで https://juice0402.github.io/ios-kobo/sumo/terms.html・privacy.html を作る。中身を大きく変えたら date と TERMS_VER を上げる（もう一度「同意して始める」） |
| .github/workflows/mihari.yml | 新しい通報の見張り（3時間ごと・数だけ見て issue「【通報】新しい通報 N 件」・0件で閉じる） |

## API（ぜんぶ JSON・合鍵は `Authorization: Bearer <key>`）
| | 中身 |
|---|---|
| GET /v1/health | { ok, ver } |
| POST /v1/room | 部屋を作る（1つの IP から1日20まで）→ { id, key, now, rate, hon, jun } |
| GET /v1/me | { id, now, rate, hon:{w,l}, jun:{w,l} } |
| PUT /v1/rikishi | { slots: [力士か null ×3] }（力士＝{ pts, name:[上,つなぎ,下], title, paper, aura }）→ { ok, rejected:[{ slot, why }] } |
| POST /v1/bout | { mode:'honbasho'・'jungyo', slot, stage, ver（CONFIG_VERSION）, sp（土俵の物理の印）, rikishi } → { id, seed, stage, ver, drive:'hop', foe:{ pts, name, title, paper, aura, rate }, win:'a'・'b', kind, retakes, hash, rate:{ before, after }, room }。版がちがうと 409 version・6秒に1回と1日600番（429 wait・day）・開催していない土俵は 400 stage |
| POST /v1/bout/:id/mismatch | 手元の勝敗がちがったとき { win, hash }（30日） |
| PUT /v1/save・GET /v1/save | 預けた保存（gzip のバイト列のまま・32KBまで・5分に1回） |
| POST /v1/report | { bout, reason:'shape'・'name' }。自分の取組の相手だけ。通報した部屋はブロックも。通報が1つでもあった人の形はすぐみんなに出さない（管理ページの「もどす」まで・CPU の形は数えるだけ）。CPU でも同じ返事 |
| POST /v1/block | { bout }。その部屋の力士はもう出さない（CPU でも同じ返事） |
| GET /v1/reports/pending | { n }（まだ見ていない通報の形の数だけ・合鍵なし） |
| POST /v1/code | 引き継ぎコードを出す → { code:'XXXX-XXXX-XXXX' }（31字から12字・出し直すと前のは消える） |
| POST /v1/transfer | { code } → { id, key, now, save:預けた保存があるか, rate, hon, jun }。前の端末の合鍵は切れる・1つの IP から1日30回まで |
| DELETE /v1/room | データを消す（その部屋の行をぜんぶ・通報の記録は形のハッシュだけ残す） |
| /admin・/admin/api/reports・/admin/api/action | 管理ページ（x-admin-key） |

相手：本場所はレート ±120 → ±250 → ±500、巡業は ±500 → だれでも。自分・止めた部屋・かくした形・最近の5番の相手は出さない。いなければ CPU（server/src/cpu-pool.js の顔ぶれ・人と同じ形で返す）。CPU の強さは番付で変わる（レート1500で0.40・100ごとに+0.05・0.30〜0.85。近い6つからくじ＝logic.js の CPU_PICK）。CPU の見た目も番付で育つ（序ノ口ははじめの語・新弟子・ふつうの紙が多く、上がるほど手に入れた語・称号・紙・気＝src/data/foelook.js・番付より上の称号はつけない・取る人と同じ四股名にしない）。相手の部屋のレートは動かない。

## 表（軽く持つ：id は数字・ハッシュは短い BLOB・日時は秒）
rooms（合鍵のハッシュ16バイト・レート・勝敗・6秒と1日の数・止めた）／shapes（点は Int16 の BLOB・ハッシュ12バイト・かくした 1＝通報・2＝消した）／rikishi（部屋と枠）／bouts（リプレイなし・90日）／saves（gzip・1部屋1つ）／mismatches（30日）／iplog（その日だけ）／codes（1部屋1つ・ハッシュ）／reports（1つの部屋から同じ形へ1回・済んだら形のハッシュだけ）／blocks。インデックスは rooms(rate)・bouts(room, t)・合鍵とコードの UNIQUE・reports(from_room, shape) の UNIQUE だけ。Cron が毎日、90日より古い取組・30日より古いずれ・前の日の IP・使われていない形（力士・取組・通報のどれにもない）を消し、済んだ通報を形のハッシュだけにする

## 手元で動かす
1. リポジトリの上で `npm ci`、server で `npm ci`
2. `cd server && npm test`（手元の D1 は一時フォルダ・TEST_MODE では x-test-now で時刻を動かせる）
3. 画面と合わせて見るとき：`node tools/prep.mjs && npx wrangler d1 migrations apply sumo-db --local --persist-to <フォルダ> && npx wrangler dev --local --port 8799 --ip 127.0.0.1 --persist-to <フォルダ>`（バックグラウンド）→ リポジトリで `python3 -m http.server 8123` → http://127.0.0.1:8123/index.html?api=http://127.0.0.1:8799 。2つの部屋はブラウザの保存を2つ（Playwright の context を2つ）

## 出したあとに（しょーくん）
- 管理ページの合言葉：Cloudflare の Workers & Pages →「sumo-api」→ 設定 → 変数とシークレット → 追加（種類「シークレット」・名前 ADMIN_KEY・値は自分で決めた長い合言葉）。https://sumo-api.juice-juice-0402.workers.dev/admin で使う
