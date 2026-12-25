CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  nama          VARCHAR(120) NOT NULL,
  email         VARCHAR(160) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  rumah         VARCHAR(120) DEFAULT 'Rumah Utama',
  target_hemat  BIGINT DEFAULT 0,
  daya_listrik  INTEGER DEFAULT 2200,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);

CREATE TABLE IF NOT EXISTS riwayat_optimasi (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER REFERENCES users(id) ON DELETE CASCADE,
  anggaran        BIGINT NOT NULL,
  hemat           BIGINT NOT NULL,
  perangkat_nyala INTEGER NOT NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_riwayat_user ON riwayat_optimasi (user_id, created_at DESC);