# サーバー（本物の対戦相手・11/29 #33）

設計と決まりはネット副業プロジェクトの claude/sumo-server.md。ここは中身の地図。

- 形：Cloudflare Worker「sumo-api」（https://sumo-api.juice-juice-0402.workers.dev）＋D1「sumo-db」（APAC）。勝敗はゲームと同じ src/sim の runBout で、「勝負」を押した時点にサーバーで決める
- 出す：main にマージしたあと .github/workflows/server.yml（テスト → `wrangler d1 migrations apply --remote` → `wrangler deploy` → /v1/health）。秘密 CLOUDFLARE_API_TOKEN・CLOUDFLARE_ACCOUNT_ID がなければ飛ばす。夜の作業はリモートの D1 とアカウントをさわらない

## ファイル
| ファイル | 役目 |
|---|---|
| server/src/index.js | 入口・API・D1 の読み書き・Cron（古い物を消す cleanup）。CORS は *（合鍵は Authorization ヘッダー） |
| server/src/logic.js | Worker にたよらない所（決まりの数字 LIMIT・相手をさがす幅 RANGES・形のバイト列 packPts/unpackPts・力士の点検 checkRikishi・土俵 stageOk・取組の物 fightOpts・CPU の相手 cpuFoe・Elo rateAfter）。tools/test.mjs も読む |
| server/src/sim.js | Worker の中の物理（import した wasm で Rapier を用意） |
| server/tools/prep.mjs | rapier.cjs の base64 の wasm を server/gen/ の .wasm と .mjs に（Worker はバイト列から wasm を作れない）。gen/ はコミットしない |
| server/migrations/ | D1 の表（0001_init.sql） |
| server/test/run.mjs | 手元の workerd＋手元の D1 で API を通して確かめる（サーバーと node の勝敗が同じかも） |
| server/wrangler.toml | Worker・D1・Cron（毎日 4:17 日本） |
| src/net/api.js | ゲーム側：部屋（ensureRoom）・番付と勝敗（refresh）・3体を送る（syncRikishi）・取組（startBout）・ずれの知らせ・保存を預ける（pushSave）。serverNow＝サーバーの時刻（巡業の土俵の抽選） |
| src/data/net.js | サーバーの場所 API_BASE・待つ長さ・預ける保存の上限。`?api=http://127.0.0.1:8799` でページから変えられる |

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

相手：本場所はレート ±120 → ±250 → ±500、巡業は ±500 → だれでも。自分・止めた部屋・かくした形・最近の5番の相手は出さない。いなければ CPU（data/cpu-shapes.js＋決まったシードのランダムな形・人と同じ形で返す）。相手の部屋のレートは動かない。

## 表（軽く持つ：id は数字・ハッシュは短い BLOB・日時は秒）
rooms（合鍵のハッシュ16バイト・レート・勝敗・6秒と1日の数）／shapes（点は Int16 の BLOB・ハッシュ12バイト）／rikishi（部屋と枠）／bouts（リプレイなし・90日）／saves（gzip・1部屋1つ）／mismatches（30日）／iplog（その日だけ）。インデックスは rooms(rate)・bouts(room, t)・rooms の合鍵（UNIQUE）だけ。Cron が毎日、90日より古い取組・30日より古いずれ・前の日の IP・使われていない形を消す

## 手元で動かす
1. リポジトリの上で `npm ci`、server で `npm ci`
2. `cd server && npm test`（手元の D1 は一時フォルダ・TEST_MODE では x-test-now で時刻を動かせる）
3. 画面と合わせて見るとき：`node tools/prep.mjs && npx wrangler d1 migrations apply sumo-db --local --persist-to <フォルダ> && npx wrangler dev --local --port 8799 --ip 127.0.0.1 --persist-to <フォルダ>`（バックグラウンド）→ リポジトリで `python3 -m http.server 8123` → http://127.0.0.1:8123/index.html?api=http://127.0.0.1:8799 。2つの部屋はブラウザの保存を2つ（Playwright の context を2つ）
