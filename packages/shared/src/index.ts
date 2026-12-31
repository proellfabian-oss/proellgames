import { BOT_LEVELS, type BotLevel, type GameMeta, type GameResult, type PlayerInfo } from '@spiele/game-sdk';
import { z } from 'zod';

// Zod würde sonst probeweise Code erzeugen, was unsere Content-Security-Policy verbietet.
z.config({ jitless: true });

export const MAX_MEMBERS = 10;
export const MAX_MESSAGE_LENGTH = 500;
export const CODE_LENGTH = 6;
/** Ohne verwechselbare Zeichen (0/O, 1/I/L). */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

// eslint-disable-next-line no-control-regex
const invisible = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
const oneLine = (s: string) => s.replace(invisible, ' ').replace(/\s+/g, ' ').trim();

export const nameSchema = z
  .string()
  .max(100)
  .transform(oneLine)
  .pipe(z.string().min(1, 'Bitte gib einen Namen ein.').max(20, 'Höchstens 20 Zeichen.'));

export const codeSchema = z
  .string()
  .max(20)
  .transform((s) => s.toUpperCase().replace(/[\s-]/g, ''))
  .pipe(z.string().regex(new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`), 'Dieser Code ist ungültig.'));

const id = z.string().min(1).max(64);

/** Alle Nachrichten vom Browser an den Server, mit Prüfregel. */
export const clientEvents = {
  'room:create': z.object({ withBot: z.boolean().optional() }),
  'room:add-bot': z.object({}),
  'room:bot-level': z.object({ level: z.enum(BOT_LEVELS) }),
  /** Vollständige Einteilung für Teamspiele: Personen-ID -> Team */
  'room:teams': z.object({ teams: z.record(id, z.union([z.literal(0), z.literal(1)])).refine((t) => Object.keys(t).length <= MAX_MEMBERS) }),
  'room:enter': z.object({ code: codeSchema }),
  'room:leave': z.object({}),
  'room:kick': z.object({ playerId: id }),
  'room:close': z.object({}),
  'room:reset-scores': z.object({}),
  'game:select': z.object({ gameId: id }),
  'game:start': z.object({ playerIds: z.array(id).min(1).max(MAX_MEMBERS) }),
  'game:move': z.object({ move: z.unknown() }),
  'game:restart': z.object({}),
  'game:end': z.object({}),
  'chat:send': z.object({
    text: z
      .string()
      .max(2000)
      .transform(oneLine)
      .pipe(z.string().min(1).max(MAX_MESSAGE_LENGTH, `Höchstens ${MAX_MESSAGE_LENGTH} Zeichen.`)),
  }),
} as const;

export type ClientEvent = keyof typeof clientEvents;
export type ClientPayload<E extends ClientEvent> = z.input<(typeof clientEvents)[E]>;

export type Ack<T = unknown> = { ok: true; data: T } | { ok: false; error: string; temporary?: boolean };

export type Teams = Record<string, 0 | 1>;
/** Wer noch nicht eingeteilt ist, kommt der Reihe nach ins kleinere Team. Lobby und Server rechnen damit gleich. */
export function splitTeams(playerIds: string[], fixed: Teams): Teams {
  const teams: Teams = {};
  const size = [0, 0];
  const put = (id: string, team: 0 | 1) => {
    teams[id] = team;
    size[team]!++;
  };
  for (const id of playerIds) if (fixed[id] !== undefined) put(id, fixed[id]);
  for (const id of playerIds) if (teams[id] === undefined) put(id, size[1]! < size[0]! ? 1 : 0);
  return teams;
}

/** Punkte für die Rangliste des Raums */
export const ROOM_POINTS = { win: 3, draw: 1 };

export interface ScoreView {
  id: string;
  name: string;
  points: number;
  wins: number;
  games: number;
}

export interface MemberView extends PlayerInfo {
  online: boolean;
  bot: boolean;
}

export interface GameInfo extends GameMeta {
  /** Kann mit Bots gespielt werden. */
  bots: boolean;
}

export interface RoomView {
  serverTime: number;
  code: string;
  you: string;
  hostId: string;
  members: MemberView[];
  /** Rangliste über alle Spiele, beste Person zuerst. Enthält nur, wer schon gespielt hat. */
  scores: ScoreView[];
  botLevel: BotLevel;
  /** Vom Gastgeber eingeteilt; der Rest wird mit splitTeams aufgefüllt */
  teams: Teams;
  selectedGameId: string | null;
  game: {
    gameId: string;
    round: number;
    players: PlayerInfo[];
    view: unknown;
    result: GameResult | null;
  } | null;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
}

/** Auswertung für das Admin-Panel */
export interface AdminStats {
  live: { online: number; rooms: number; games: number; startedAt: number; memoryMb: number };
  /** Erster Tag mit Aufzeichnung */
  since: string | null;
  /** Ältester Tag zuerst, Tage nach Wiener Zeit */
  days: { day: string; visits: number; visitors: number; rooms: number; games: number; messages: number; requests: number; bytes: number; errors: number }[];
  /** Besuche je Stunde des Tages */
  hours: number[];
  devices: { phone: number; tablet: number; desktop: number };
  games: { gameId: string; started: number; finished: number }[];
  /** Je Person alle Namen, mit denen sie sich angemeldet hat, der neueste zuerst */
  logins: { id: string; names: string[]; times: number; first: number; last: number }[];
  players: { id: string; name: string; games: number; wins: number; first: number; last: number; byGame: { gameId: string; games: number; wins: number }[] }[];
}

export interface ServerEvents {
  'room:state': (room: RoomView) => void;
  'room:closed': (info: { reason: string }) => void;
  'chat:history': (messages: ChatMessage[]) => void;
  'chat:message': (message: ChatMessage) => void;
}

export { BOT_LEVELS };
export type { BotLevel, GameMeta, GameResult, PlayerInfo };
