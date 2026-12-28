import { createHash, randomBytes } from 'node:crypto';
import type { AdminStats } from '@spiele/shared';
import type { Db } from '../db/db.ts';
import type { RunningGame } from '../engine/engine.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Wer so lange nicht da war, verschwindet aus der Spielerstatistik. */
const FORGET_MS = 365 * DAY_MS;
const FLUSH_MS = 5_000;
const MAX_PLAYERS = 200;

const vienna = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
/** Tag und Stunde nach Wiener Zeit */
export function clock(at: number): { day: string; hour: string } {
  const [day, hour] = vienna.format(at).split(/[ T]/) as [string, string];
  return { day, hour: hour.slice(0, 2) };
}
/** iPads geben sich meist als Mac aus und zählen dann als Computer. */
export const deviceOf = (agent: string) => (/iPad|Tablet|Android(?!.*Mobile)/i.test(agent) ? 'tablet' : /Mobi|iPhone/i.test(agent) ? 'phone' : 'desktop');

interface Tally { games: number; wins: number }
interface PlayerDelta extends Tally { name: string; seen: number; byGame: Record<string, Tally> }

/**
 * Zählt Besuche und Spiele. Alles wird gesammelt und gebündelt geschrieben.
 * Reine Seitenabrufe lösen kein Schreiben aus, damit die Datenbank zwischendurch schlafen kann.
 * IP-Adressen werden nie gespeichert, nur ein Tages-Fingerabdruck, der am nächsten Tag gelöscht wird.
 */
export class Stats {
  private db: Db;
  private counts = new Map<string, number>();
  private players = new Map<string, PlayerDelta>();
  private salt: { day: string; value: string } | null = null;
  private timer: NodeJS.Timeout | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(db: Db) {
    this.db = db;
  }

  count(key: string, n = 1): void {
    const id = `${clock(Date.now()).day} ${key}`;
    this.counts.set(id, (this.counts.get(id) ?? 0) + n);
  }

  request(status: number, bytes: number): void {
    this.count('requests');
    this.count('bytes', bytes);
    if (status >= 500) this.count('errors');
  }

  async visit(ip: string, agent: string): Promise<void> {
    const { day, hour } = clock(Date.now());
    this.count('visits');
    this.count(`hour:${hour}`);
    this.count(`device:${deviceOf(agent)}`);
    this.schedule();
    const print = createHash('sha256').update(`${await this.saltFor(day)} ${ip} ${agent}`).digest('hex');
    const fresh = await this.db.query('INSERT INTO visitors VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING day', [day, print]);
    if (fresh.length) this.count('visitors');
  }

  seen(playerId: string, name: string): void {
    this.player(playerId, name);
    this.schedule();
  }

  async login(playerId: string, name: string): Promise<void> {
    await this.db.query(
      `INSERT INTO player_names VALUES ($1, $2, 1, $3, $3)
       ON CONFLICT (player_id, name) DO UPDATE SET times = player_names.times + 1, last_used = excluded.last_used`,
      [playerId, name, Date.now()],
    );
  }

  started(game: RunningGame): void {
    this.count('started');
    this.count(`started:${game.gameId}`);
    this.schedule();
  }

  finished(game: RunningGame): void {
    this.count('finished');
    this.count(`finished:${game.gameId}`);
    for (const { id, name, bot } of game.players) {
      if (bot) continue;
      const won = game.result!.winners.includes(id) ? 1 : 0;
      const p = this.player(id, name);
      const g = (p.byGame[game.gameId] ??= { games: 0, wins: 0 });
      p.games++;
      g.games++;
      p.wins += won;
      g.wins += won;
    }
    this.schedule();
  }

  /** Schreibt alles Gesammelte. Schlägt das fehl, bleibt es für den nächsten Versuch erhalten. */
  flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.queue = this.queue.then(async () => {
      const { counts, players } = this;
      if (!counts.size && !players.size) return;
      this.counts = new Map();
      this.players = new Map();
      const rows = {
        counts: [...counts].map(([id, n]) => ({ day: id.slice(0, 10), key: id.slice(11), n })),
        players: [...players].map(([id, p]) => ({ id, name: p.name, games: p.games, wins: p.wins, seen: p.seen })),
        by_game: [...players].flatMap(([id, p]) => Object.entries(p.byGame).map(([game, g]) => ({ id, game, ...g }))),
      };
      try {
        // Eine Anweisung, also ganz oder gar nicht: Nichts wird doppelt gezählt.
        await this.db.query(
          `WITH input AS (SELECT $1::text::jsonb AS j),
          a AS (
            INSERT INTO daily_counts SELECT x.day, x.key, x.n FROM input, jsonb_to_recordset(j->'counts') AS x(day text, key text, n bigint)
            ON CONFLICT (day, key) DO UPDATE SET n = daily_counts.n + excluded.n
          ), b AS (
            INSERT INTO player_stats SELECT x.id, x.name, x.games, x.wins, x.seen, x.seen FROM input, jsonb_to_recordset(j->'players') AS x(id text, name text, games int, wins int, seen bigint)
            ON CONFLICT (player_id) DO UPDATE SET name = excluded.name, games = player_stats.games + excluded.games,
              wins = player_stats.wins + excluded.wins, last_seen = greatest(player_stats.last_seen, excluded.last_seen)
          )
          INSERT INTO player_games SELECT x.id, x.game, x.games, x.wins FROM input, jsonb_to_recordset(j->'by_game') AS x(id text, game text, games int, wins int)
          ON CONFLICT (player_id, game_id) DO UPDATE SET games = player_games.games + excluded.games, wins = player_games.wins + excluded.wins`,
          [JSON.stringify(rows)],
        );
      } catch (err) {
        console.error('Statistik nicht gespeichert, neuer Versuch folgt:', (err as Error).message);
        for (const [id, n] of counts) this.counts.set(id, (this.counts.get(id) ?? 0) + n);
        for (const [id, old] of players) this.merge(id, old);
        this.schedule(30_000);
      }
    });
    return this.queue;
  }

  async purge(): Promise<void> {
    await this.db.query('DELETE FROM visitors WHERE day < $1', [clock(Date.now()).day]);
    await this.db.query('DELETE FROM player_games WHERE player_id IN (SELECT player_id FROM player_stats WHERE last_seen < $1)', [Date.now() - FORGET_MS]);
    await this.db.query('DELETE FROM player_names WHERE last_used < $1', [Date.now() - FORGET_MS]);
    await this.db.query('DELETE FROM player_stats WHERE last_seen < $1', [Date.now() - FORGET_MS]);
  }

  async report(days: number, live: AdminStats['live']): Promise<AdminStats> {
    await this.flush();
    const now = Date.now();
    const list = Array.from({ length: days }, (_, i) => clock(now - (days - 1 - i) * DAY_MS).day);
    const rows = await this.db.query<{ day: string; key: string; n: number }>('SELECT day, key, n::float8 AS n FROM daily_counts WHERE day >= $1', [list[0]]);
    const perDay = new Map<string, Record<string, number>>();
    const sums: Record<string, number> = {};
    for (const { day, key, n } of rows) {
      perDay.set(day, { ...perDay.get(day), [key]: n });
      sums[key] = (sums[key] ?? 0) + n;
    }
    const group = (prefix: string) => Object.entries(sums).filter(([k]) => k.startsWith(`${prefix}:`)).map(([k, n]) => [k.slice(prefix.length + 1), n] as const);
    const finished = Object.fromEntries(group('finished'));
    const players = await this.db.query<{ id: string; name: string; games: number; wins: number; first: number; last: number }>(
      `SELECT player_id AS id, name, games, wins, first_seen::float8 AS first, last_seen::float8 AS last FROM player_stats
       WHERE last_seen >= $1 ORDER BY games DESC, wins DESC, last_seen DESC LIMIT ${MAX_PLAYERS}`,
      [now - days * DAY_MS],
    );
    const byGame = await this.db.query<{ id: string; game: string; games: number; wins: number }>(
      'SELECT player_id AS id, game_id AS game, games, wins FROM player_games WHERE player_id IN (SELECT jsonb_array_elements_text($1::text::jsonb)) ORDER BY games DESC, game_id',
      [JSON.stringify(players.map((p) => p.id))],
    );
    const logins = await this.db.query<AdminStats['logins'][number]>(
      `SELECT player_id AS id, array_agg(name ORDER BY last_used DESC, name) AS names, sum(times)::int AS times,
         min(first_used)::float8 AS first, max(last_used)::float8 AS last
       FROM player_names GROUP BY player_id HAVING max(last_used) >= $1 ORDER BY max(last_used) DESC LIMIT ${MAX_PLAYERS}`,
      [now - days * DAY_MS],
    );
    const [since] = await this.db.query<{ day: string | null }>('SELECT min(day) AS day FROM daily_counts');
    const num = (r: Record<string, number> | undefined, key: string) => r?.[key] ?? 0;
    return {
      live,
      since: since?.day ?? null,
      days: list.map((day) => {
        const r = perDay.get(day);
        return { day, visits: num(r, 'visits'), visitors: num(r, 'visitors'), rooms: num(r, 'rooms'), games: num(r, 'started'), messages: num(r, 'messages'), requests: num(r, 'requests'), bytes: num(r, 'bytes'), errors: num(r, 'errors') };
      }),
      hours: Array.from({ length: 24 }, (_, h) => sums[`hour:${String(h).padStart(2, '0')}`] ?? 0),
      devices: { phone: num(sums, 'device:phone'), tablet: num(sums, 'device:tablet'), desktop: num(sums, 'device:desktop') },
      games: group('started').map(([gameId, started]) => ({ gameId, started, finished: finished[gameId] ?? 0 })).sort((a, b) => b.started - a.started),
      logins,
      players: players.map((p) => ({ ...p, byGame: byGame.filter((g) => g.id === p.id).map(({ game, games, wins }) => ({ gameId: game, games, wins })) })),
    };
  }

  /** Beim Beenden aufrufen */
  async close(): Promise<void> {
    await this.flush();
    if (this.timer) clearTimeout(this.timer);
  }

  private player(id: string, name: string): PlayerDelta {
    const p = this.players.get(id) ?? { name, games: 0, wins: 0, seen: 0, byGame: {} };
    p.name = name;
    p.seen = Date.now();
    this.players.set(id, p);
    return p;
  }

  private merge(id: string, old: PlayerDelta): void {
    const p = this.players.get(id);
    if (!p) return void this.players.set(id, old);
    p.games += old.games;
    p.wins += old.wins;
    for (const [game, g] of Object.entries(old.byGame)) {
      const now = (p.byGame[game] ??= { games: 0, wins: 0 });
      now.games += g.games;
      now.wins += g.wins;
    }
  }

  private schedule(ms = FLUSH_MS): void {
    this.timer ??= setTimeout(() => void this.flush(), ms).unref();
  }

  /** Zufallswert des Tages. Liegt in der Datenbank, damit ein Neustart niemanden doppelt zählt. */
  private async saltFor(day: string): Promise<string> {
    if (this.salt?.day === day) return this.salt.value;
    await this.db.query("INSERT INTO visitors SELECT $1, $2 WHERE NOT EXISTS (SELECT 1 FROM visitors WHERE day = $1 AND print LIKE 'salt:%')", [day, `salt:${randomBytes(16).toString('hex')}`]);
    const [row] = await this.db.query<{ print: string }>("SELECT print FROM visitors WHERE day = $1 AND print LIKE 'salt:%' ORDER BY print LIMIT 1", [day]);
    this.salt = { day, value: row!.print };
    return this.salt.value;
  }
}
