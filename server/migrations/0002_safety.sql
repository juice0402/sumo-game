-- 通報・ブロック・引き継ぎコード（11/29・夜 #34）。軽く持つ（id は数字・ハッシュは短い BLOB・日時は秒・インデックスは要る物だけ）

-- 引き継ぎコード：1部屋1つ（出し直すと前のは消える）。コードは持たず、SHA-256 の頭16バイトだけ
CREATE TABLE codes (
  room INTEGER PRIMARY KEY,
  hash BLOB NOT NULL UNIQUE,                -- コードで部屋を探す
  created INTEGER NOT NULL
);

-- 通報：1つの部屋から同じ形へは1回だけ（UNIQUE）。済んだら形のハッシュだけ残す（ほかは消す）
CREATE TABLE reports (
  id INTEGER PRIMARY KEY,
  from_room INTEGER,                        -- 通報した部屋（済んだら消す）
  shape BLOB NOT NULL,
  room INTEGER,                             -- 形の持ち主の部屋（CPU は NULL・済んだら消す）
  reason INTEGER NOT NULL,                  -- 1 形がへん・2 名前がへん
  name TEXT,                                -- 通報したときの四股名（管理ページ用・済んだら消す）
  t INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  UNIQUE (from_room, shape)
);

-- ブロック：その部屋の力士はもう相手に出さない
CREATE TABLE blocks (
  room INTEGER NOT NULL,
  blocked INTEGER NOT NULL,
  t INTEGER NOT NULL,
  PRIMARY KEY (room, blocked)
) WITHOUT ROWID;
