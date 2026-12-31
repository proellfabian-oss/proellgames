import type { ComponentType } from 'react';
import type { ZodType } from 'zod';
import type { Texts } from './i18n.ts';

/** Alles, was die Plattform über einen Mitspieler verrät. */
export interface PlayerInfo {
  id: string;
  name: string;
  /** Gesetzt, wenn der Computer spielt */
  bot?: boolean;
  /** Nur bei Teamspielen: 0 oder 1, vom Gastgeber eingeteilt */
  team?: 0 | 1;
}

export interface GameMeta {
  /** Eindeutig und dauerhaft, z. B. "vier-gewinnt". Muss dem Ordnernamen entsprechen. */
  id: string;
  name: string;
  description: string;
  rules: string[];
  minPlayers: number;
  maxPlayers: number;
  /** Zwei Teams, die der Gastgeber in der Lobby einteilt. min = kleinste Teamgröße */
  teams?: { names: [string, string]; min: number };
}

export const BOT_LEVELS = ['leicht', 'mittel', 'schwer'] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

export interface BotContext {
  random(): number;
  now: number;
  /** Vom Gastgeber eingestellte Spielstärke */
  level: BotLevel;
}

export interface GameContext {
  /** Teilnehmer in Zugreihenfolge. Bei einer Revanche rückt der Startspieler weiter. */
  players: PlayerInfo[];
  /** Zufallszahl 0 <= x < 1. Statt Math.random verwenden, damit Tests vorhersagbar sind. */
  random(): number;
  /** Aktuelle Serverzeit in Millisekunden. */
  now: number;
}

export interface GameResult {
  /** Leer = Unentschieden. */
  winners: string[];
  /** Optionale Rangliste, beste Person zuerst. */
  ranking?: { playerId: string; score: number }[];
}

export type MoveOutcome<State> = { ok: true; state: State } | { ok: false; error: string };

/**
 * Regeln eines Spiels. Läuft ausschließlich auf dem Server.
 * State muss als JSON speicherbar sein (keine Map, Set, Date oder Klassen).
 */
export interface GameDefinition<State, Move, View> {
  meta: GameMeta;
  /** Prüft die Form eines Zuges, bevor applyMove ihn sieht. */
  moveSchema: ZodType<Move>;
  setup(ctx: GameContext): State;
  /** state ist eine Kopie und darf direkt verändert werden (gilt auch für onTimer und onPlayerLeft). */
  applyMove(state: State, move: Move, playerId: string, ctx: GameContext): MoveOutcome<State>;
  /** Was diese Person sehen darf. null = Zuschauer. Geheimes hier weglassen! */
  viewFor(state: State, playerId: string | null): View;
  /** null, solange das Spiel läuft. */
  getResult(state: State): GameResult | null;
  /** Zeitpunkt, zu dem onTimer aufgerufen werden soll, oder null. */
  nextTimer?(state: State): number | null;
  onTimer?(state: State, ctx: GameContext): State;
  /** Jemand hat den Raum verlassen. Ohne diese Funktion wird das Spiel abgebrochen. */
  onPlayerLeft?(state: State, playerId: string, ctx: GameContext): State;
  /** Pause der Bots als Vielfaches der üblichen (rund 0,7 s), z. B. damit Würfel ausrollen und Figuren ankommen. Auch je Spielstand. Standard: 1. */
  botPace?: number | ((state: State) => number);
  /**
   * Zug eines Bots, oder null, wenn er gerade nichts zu tun hat. Ohne diese Funktion gibt es keine Bots.
   * Der Bot bekommt nur seine eigene Ansicht und kann deshalb nicht schummeln.
   */
  bot?(view: View, playerId: string, ctx: BotContext): Move | null;
}

// Die Registry hält Spiele mit unterschiedlichen Typen; die Engine prüft Züge über moveSchema.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGame = GameDefinition<any, any, any>;

export type SoundName = 'place' | 'step' | 'coin' | 'dice' | 'turn' | 'win' | 'lose' | 'draw' | 'error';

/** Eigenschaften, die jede Spieloberfläche von der Plattform erhält. */
export interface GameBoardProps<View, Move> {
  view: View;
  players: PlayerInfo[];
  /** Eigene ID, oder null beim Zuschauen. */
  you: string | null;
  result: GameResult | null;
  sendMove(move: Move): void;
  playSound(name: SoundName): void;
  /** Uhrzeit des Servers in ms. Für Countdowns statt Date.now(), denn Handyuhren gehen oft falsch. */
  serverNow(): number;
}

export interface GameClient {
  thumbnail: string;
  /** Englische und türkische Fassung aller deutschen Texte des Spiels */
  texts: Texts;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  load(): Promise<{ default: ComponentType<GameBoardProps<any, any>> }>;
}
