import { randomInt } from 'node:crypto';
import type { AnyGame, BotLevel, GameContext, GameResult, PlayerInfo } from '@spiele/game-sdk';
import { UserError } from '../errors.ts';

/** Laufendes Spiel. Wird unverändert als JSON gespeichert. */
export interface RunningGame {
  gameId: string;
  round: number;
  players: PlayerInfo[];
  state: unknown;
  result: GameResult | null;
}

/** Führt beliebige Spiele aus und kennt keine einzelnen Spielregeln. */
export class Engine {
  private games: Map<string, AnyGame>;

  constructor(games: AnyGame[]) {
    this.games = new Map(games.map((g) => [g.meta.id, g]));
    if (this.games.size !== games.length) throw new Error('Doppelte Spiel-ID in der Registry.');
  }

  list() {
    return [...this.games.values()].map((g) => ({ ...g.meta, bots: !!g.bot }));
  }

  get(id: string): AnyGame {
    const game = this.games.get(id);
    if (!game) throw new UserError('Dieses Spiel gibt es nicht.');
    return game;
  }

  start(gameId: string, players: PlayerInfo[], round = 1): RunningGame {
    const game = this.get(gameId);
    const { minPlayers, maxPlayers } = game.meta;
    if (players.length < minPlayers || players.length > maxPlayers) {
      const range = minPlayers === maxPlayers ? `genau ${minPlayers}` : `${minPlayers} bis ${maxPlayers}`;
      throw new UserError(`${game.meta.name} braucht ${range} Personen.`);
    }
    return this.finish({ gameId, round, players, state: game.setup(this.context(players)), result: null });
  }

  /** Neue Runde mit denselben Personen; der Startplatz rückt weiter. */
  restart(running: RunningGame): RunningGame {
    if (!running.result) throw new UserError('Die Runde läuft noch.');
    const [first, ...rest] = running.players;
    return this.start(running.gameId, [...rest, first!], running.round + 1);
  }

  move(running: RunningGame, playerId: string, input: unknown): RunningGame {
    if (running.result) throw new UserError('Die Runde ist schon vorbei.');
    if (!running.players.some((p) => p.id === playerId)) throw new UserError('Du schaust bei dieser Runde zu.');
    const game = this.get(running.gameId);
    const parsed = game.moveSchema.safeParse(input);
    if (!parsed.success) throw new UserError('Ungültiger Zug.');
    // Kopie, damit ein abgelehnter Zug den gültigen Zustand nie verändern kann.
    const out = game.applyMove(structuredClone(running.state), parsed.data, playerId, this.context(running.players));
    if (!out.ok) throw new UserError(out.error);
    return this.finish({ ...running, state: out.state });
  }

  /** null = Das Spiel kann ohne diese Person nicht weitergehen. */
  playerLeft(running: RunningGame, playerId: string): RunningGame | null {
    if (running.result || !running.players.some((p) => p.id === playerId)) return running;
    const game = this.get(running.gameId);
    if (!game.onPlayerLeft) return null;
    const state = game.onPlayerLeft(structuredClone(running.state), playerId, this.context(running.players));
    return this.finish({ ...running, state });
  }

  nextTimer(running: RunningGame): number | null {
    return running.result ? null : (this.get(running.gameId).nextTimer?.(running.state) ?? null);
  }

  timer(running: RunningGame): RunningGame {
    const game = this.get(running.gameId);
    if (running.result || !game.onTimer) return running;
    return this.finish({
      ...running,
      state: game.onTimer(structuredClone(running.state), this.context(running.players)),
    });
  }

  botPace(running: RunningGame): number {
    const pace = this.get(running.gameId).botPace ?? 1;
    return typeof pace === 'function' ? pace(running.state) : pace;
  }

  /** null = Der Bot hat gerade nichts zu tun. */
  botMove(running: RunningGame, botId: string, level: BotLevel): unknown {
    const { random, now } = this.context(running.players);
    return this.get(running.gameId).bot?.(this.view(running, botId) as never, botId, { random, now, level }) ?? null;
  }

  view(running: RunningGame, viewerId: string): unknown {
    const isPlayer = running.players.some((p) => p.id === viewerId);
    return this.get(running.gameId).viewFor(running.state, isPlayer ? viewerId : null);
  }

  private finish(running: RunningGame): RunningGame {
    return { ...running, result: this.get(running.gameId).getResult(running.state) };
  }

  private context(players: PlayerInfo[]): GameContext {
    return { players, now: Date.now(), random: () => randomInt(2 ** 32) / 2 ** 32 };
  }
}
