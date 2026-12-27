import type { ChatMessage } from '@spiele/shared';
import type { Db } from '../db/db.ts';
import type { Room } from './rooms.ts';

/** Speichert Räume und Nachrichten der Reihe nach, damit nie ein alter Stand einen neueren überschreibt. */
export class RoomStore {
  private db: Db;
  private pending = new Map<string, Room>();
  private deleted = new WeakSet<Room>();
  private queue: Promise<void> = Promise.resolve();

  private retryMs: number;

  constructor(db: Db, retryMs = 3000) {
    this.db = db;
    this.retryMs = retryMs;
  }

  async loadAll(): Promise<Room[]> {
    return (await this.db.query<{ data: Room }>('SELECT data FROM rooms')).map((r) => r.data);
  }

  async history(roomId: string, limit = 200): Promise<ChatMessage[]> {
    await this.queue;
    const rows = await this.db.query<{ id: string; player_id: string; name: string; text: string; created_at: string }>(
      'SELECT id, player_id, name, text, created_at FROM messages WHERE room_id = $1 ORDER BY seq DESC LIMIT $2',
      [roomId, limit],
    );
    return rows
      .reverse()
      .map((r) => ({ id: r.id, playerId: r.player_id, name: r.name, text: r.text, at: Number(r.created_at) }));
  }

  save(room: Room): void {
    if (this.deleted.has(room)) return;
    const waiting = this.pending.has(room.id);
    this.pending.set(room.id, room);
    if (waiting) return; // Der wartende Auftrag nimmt automatisch den neuesten Stand.
    this.enqueue(async () => {
      const latest = this.pending.get(room.id);
      this.pending.delete(room.id);
      if (!latest) return;
      try {
        await this.db.query(
        `INSERT INTO rooms VALUES ($1, $2, $3::text::jsonb, $4)
         ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
        [latest.id, latest.code, JSON.stringify(latest), latest.lastActivity],
        );
      } catch (err) {
        // Datenbank kurz weg: Das Spiel läuft im Speicher weiter, der Stand wird nachgereicht.
        console.error('Raum nicht gespeichert, neuer Versuch folgt:', (err as Error).message);
        setTimeout(() => this.save(latest), this.retryMs).unref();
      }
    });
  }

  addMessage(roomId: string, m: ChatMessage): void {
    this.enqueue(async () => {
      await this.db.query(
        `INSERT INTO messages (id, room_id, player_id, name, text, created_at)
         SELECT $1, $2, $3, $4, $5, $6 WHERE EXISTS (SELECT 1 FROM rooms WHERE id = $2)`,
        [m.id, roomId, m.playerId, m.name, m.text, m.at],
      );
    });
  }

  delete(room: Room): void {
    this.deleted.add(room);
    this.pending.delete(room.id);
    this.enqueue(async () => {
      await this.db.query('DELETE FROM rooms WHERE id = $1', [room.id]);
    });
  }

  /** Wartet, bis alles geschrieben ist. */
  flush(): Promise<void> {
    return this.queue;
  }

  private enqueue(job: () => Promise<void>): void {
    this.queue = this.queue.then(job).catch((err) => console.error('Speichern fehlgeschlagen:', err));
  }
}
