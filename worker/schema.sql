-- セーブの表。1 人で遊ぶので行は 'main' の 1 つだけ。rev は書くたびに 1 つ増える番号。
CREATE TABLE IF NOT EXISTS saves (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, t INTEGER NOT NULL, dev TEXT NOT NULL, data TEXT NOT NULL) WITHOUT ROWID;
