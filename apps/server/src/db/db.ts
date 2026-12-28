export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

/** PostgreSQL, oder ohne URL eine eingebettete PostgreSQL-Variante (PGlite) für Entwicklung und Tests. */
export async function openDb(url: string | undefined, devDir?: string): Promise<Db> {
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 10 });
    pool.on('error', (err) => console.error('Datenbankverbindung verloren:', err.message));
    return migrated({
      query: async (sql, params) => (await pool.query(sql, params)).rows,
      close: () => pool.end(),
    });
  }
  if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL fehlt.');
  const { PGlite } = await import('@electric-sql/pglite');
  const lite = await PGlite.create(devDir);
  return migrated({
    query: async <T>(sql: string, params?: unknown[]) => (await lite.query<T>(sql, params)).rows,
    close: () => lite.close(),
  });
}

/** Nur anhängen, nie bestehende Einträge ändern. */
const migrations: string[][] = [
  [
    `CREATE TABLE sessions (
      token_hash text PRIMARY KEY,
      player_id text NOT NULL UNIQUE,
      name text NOT NULL,
      last_seen bigint NOT NULL
    )`,
    `CREATE TABLE rooms (
      id text PRIMARY KEY,
      code text NOT NULL UNIQUE,
      data jsonb NOT NULL,
      updated_at bigint NOT NULL
    )`,
    `CREATE TABLE messages (
      seq bigserial PRIMARY KEY,
      id text NOT NULL UNIQUE,
      room_id text NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      player_id text NOT NULL,
      name text NOT NULL,
      text text NOT NULL,
      created_at bigint NOT NULL
    )`,
    `CREATE INDEX messages_room ON messages (room_id, seq)`,
  ],
  [
    // Statistik für das Admin-Panel
    `CREATE TABLE daily_counts (day text NOT NULL, key text NOT NULL, n bigint NOT NULL, PRIMARY KEY (day, key))`,
    `CREATE TABLE visitors (day text NOT NULL, print text NOT NULL, PRIMARY KEY (day, print))`,
    `CREATE TABLE player_stats (
      player_id text PRIMARY KEY,
      name text NOT NULL,
      games int NOT NULL,
      wins int NOT NULL,
      first_seen bigint NOT NULL,
      last_seen bigint NOT NULL
    )`,
    `CREATE TABLE player_games (player_id text NOT NULL, game_id text NOT NULL, games int NOT NULL, wins int NOT NULL, PRIMARY KEY (player_id, game_id))`,
  ],
  [
    // Mit welchen Namen sich jemand angemeldet hat. Die noch gültigen Anmeldungen werden übernommen.
    `CREATE TABLE player_names (
      player_id text NOT NULL,
      name text NOT NULL,
      times int NOT NULL,
      first_used bigint NOT NULL,
      last_used bigint NOT NULL,
      PRIMARY KEY (player_id, name)
    )`,
    `INSERT INTO player_names SELECT player_id, name, 1, last_seen, last_seen FROM sessions`,
  ],
];

async function migrated(db: Db): Promise<Db> {
  await db.query('CREATE TABLE IF NOT EXISTS migrations (version int PRIMARY KEY)');
  const [row] = await db.query<{ v: number }>('SELECT coalesce(max(version), 0)::int AS v FROM migrations');
  for (let v = row!.v; v < migrations.length; v++) {
    // Eine einzige Anweisung läuft als Ganzes oder gar nicht.
    await db.query(`DO $migration$ BEGIN
      ${migrations[v]!.join(';\n')};
      INSERT INTO migrations VALUES (${v + 1});
    END $migration$`);
  }
  return db;
}
