import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Db } from '../db/db.ts';

export const SESSION_DAYS = 30;
const MAX_AGE = SESSION_DAYS * 24 * 60 * 60 * 1000;

export interface Session {
  playerId: string;
  name: string;
}

// In der Datenbank liegt nur der Hash. Ein Datenbank-Backup reicht so nicht, um eine Sitzung zu übernehmen.
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export class Sessions {
  private db: Db;
  constructor(db: Db) {
    this.db = db;
  }

  async create(name: string): Promise<{ token: string; session: Session }> {
    const token = randomBytes(32).toString('base64url');
    const session = { playerId: randomUUID(), name };
    await this.db.query('INSERT INTO sessions VALUES ($1, $2, $3, $4)', [
      hash(token), session.playerId, name, Date.now(),
    ]);
    return { token, session };
  }

  async find(token: string | undefined): Promise<Session | null> {
    if (!token) return null;
    const [row] = await this.db.query<{ player_id: string; name: string }>(
      'UPDATE sessions SET last_seen = $2 WHERE token_hash = $1 AND last_seen > $3 RETURNING player_id, name',
      [hash(token), Date.now(), Date.now() - MAX_AGE],
    );
    return row ? { playerId: row.player_id, name: row.name } : null;
  }

  async rename(playerId: string, name: string): Promise<void> {
    await this.db.query('UPDATE sessions SET name = $2 WHERE player_id = $1', [playerId, name]);
  }

  async purge(): Promise<void> {
    await this.db.query('DELETE FROM sessions WHERE last_seen <= $1', [Date.now() - MAX_AGE]);
  }
}
