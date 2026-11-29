-- PAPER SUMO のサーバーの表（11/29・夜 #33）。できるだけ軽く（司令塔の決まり）：
-- id は数字・ハッシュは短いバイト（BLOB）・日時は秒・インデックスは要る物だけ（書きこみの行がふえるため）

-- 部屋（アカウント）。合鍵は持たず、SHA-256 の頭16バイトだけ。勝敗の合計とレートはここの数字で持つ（取組を数えない）
CREATE TABLE rooms (
  id INTEGER PRIMARY KEY,
  key_hash BLOB NOT NULL UNIQUE,            -- 合鍵で部屋を探す（UNIQUE のインデックス）
  rate INTEGER NOT NULL DEFAULT 1500,
  hw INTEGER NOT NULL DEFAULT 0,            -- 本場所の勝ち・負け
  hl INTEGER NOT NULL DEFAULT 0,
  jw INTEGER NOT NULL DEFAULT 0,            -- 巡業の勝ち・負け
  jl INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL,                    -- 最後に取った日時（取組のときだけ書く）
  banned INTEGER NOT NULL DEFAULT 0,        -- 1＝ほかの人の相手に出さない（#34 の管理ページ）
  last_bout INTEGER NOT NULL DEFAULT 0,     -- 取組は6秒に1回まで
  day INTEGER NOT NULL DEFAULT 0,           -- 日本の日付（日の数）と、その日の取組の数（1日600番まで）
  day_bouts INTEGER NOT NULL DEFAULT 0
);
-- 相手えらび（レートの近い部屋）に使う
CREATE INDEX rooms_rate ON rooms(rate);

-- 形：点は Int16 の BLOB（x,y の順・リトルエンディアン）で1回だけ。hash は点のバイト列の SHA-256 の頭12バイト
CREATE TABLE shapes (
  hash BLOB PRIMARY KEY,
  pts BLOB NOT NULL,
  created INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,        -- 1＝みんなに出さない（通報3つ・#34）
  reports INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- 登録の3体（枠 0〜2）。四股名は語の id を「,」でつないだ短い文字
CREATE TABLE rikishi (
  room INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  shape BLOB NOT NULL,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  paper TEXT NOT NULL,
  aura TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (room, slot)
) WITHOUT ROWID;

-- 取組：リプレイは持たない（シード・2つの形・土俵・設定の版で作りなおせる）。90日で消す
CREATE TABLE bouts (
  id INTEGER PRIMARY KEY,
  room INTEGER NOT NULL,
  mode INTEGER NOT NULL,                    -- 0 巡業・1 本場所
  opp INTEGER,                              -- 相手の部屋（CPU は NULL）
  me BLOB NOT NULL,                         -- 自分の形のハッシュ
  foe BLOB NOT NULL,                        -- 相手の形のハッシュ
  stage TEXT NOT NULL,
  seed INTEGER NOT NULL,
  ver INTEGER NOT NULL,
  win INTEGER NOT NULL,                     -- 1 自分の勝ち・0 負け
  r0 INTEGER NOT NULL,                      -- 前とあとのレート
  r1 INTEGER NOT NULL,
  t INTEGER NOT NULL
);
-- 最近の相手（同じ相手を続けない）に使う
CREATE INDEX bouts_room_t ON bouts(room, t);

-- 預けた保存（1部屋1つ・gzip・32KBまで）
CREATE TABLE saves (
  room INTEGER PRIMARY KEY,
  data BLOB NOT NULL,
  t INTEGER NOT NULL
);

-- 手元とサーバーで勝敗がずれたときの知らせ（30日で消す）
CREATE TABLE mismatches (
  bout INTEGER PRIMARY KEY,
  room INTEGER NOT NULL,
  info TEXT NOT NULL,
  t INTEGER NOT NULL
);

-- 部屋を作った数（IP のハッシュ・その日だけ）
CREATE TABLE iplog (
  ip BLOB NOT NULL,
  day INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (ip, day)
) WITHOUT ROWID;
