import { randomInt, randomUUID } from 'node:crypto';
import { type BotLevel, CODE_ALPHABET, CODE_LENGTH, MAX_MEMBERS, ROOM_POINTS, type RoomView, type ScoreView, splitTeams, type Teams } from '@spiele/shared';
import type { Engine, RunningGame } from '../engine/engine.ts';
import { UserError } from '../errors.ts';
import type { Session } from '../sessions/sessions.ts';
import type { RoomStore } from './store.ts';

export const HOST_GRACE_MS = 2 * 60 * 1000;
export const ROOM_IDLE_MS = 24 * 60 * 60 * 1000;

const BOT_NAMES = ['Ada', 'Bruno', 'Cleo', 'Dino', 'Emmi', 'Falk', 'Gitti', 'Hugo', 'Ines'];
/** So oft wird nachgesehen, ob ein wartender Bot etwas zu tun hat. */
const BOT_POLL_MS = 1500;

export interface Member {
  id: string;
  name: string;
  offlineSince: number | null;
  bot?: boolean;
}

const isOnlineHuman = (m: Member) => !m.bot && m.offlineSince === null;

/** Wird als JSON gespeichert. */
export interface Room {
  id: string;
  code: string;
  hostId: string;
  members: Member[];
  /** Entfernte Personen dürfen nicht zurückkommen. */
  banned: string[];
  botLevel: BotLevel;
  /** Einteilung des Gastgebers für Teamspiele */
  teams: Teams;
  selectedGameId: string | null;
  game: RunningGame | null;
  /** Rangliste über alle Spiele des Raums, nach Personen-ID. */
  scores: Record<string, Omit<ScoreView, 'id'>>;
  lastActivity: number;
}

export interface RoomEvents {
  changed(room: Room): void;
  /** Diese Personen gehören nicht mehr zum Raum. */
  removed(room: Room, playerIds: string[], reason: string): void;
  /** Nur für die Statistik */
  created?(room: Room): void;
  started?(game: RunningGame): void;
  finished?(game: RunningGame): void;
}

/** Raumverwaltung. Kennt weder Sockets noch einzelne Spiele. */
export class Rooms {
  private rooms = new Map<string, Room>();
  private byCode = new Map<string, string>();
  private timers = new Map<string, NodeJS.Timeout>();
  private botTimers = new Map<string, NodeJS.Timeout>();
  private botDelayMs: number;
  private store: RoomStore;
  private engine: Engine;
  private events: RoomEvents;

  constructor(store: RoomStore, engine: Engine, events: RoomEvents, botDelayMs = 700) {
    this.botDelayMs = botDelayMs;
    this.store = store;
    this.engine = engine;
    this.events = events;
  }

  async load(): Promise<void> {
    const known = new Set(this.engine.list().map((g) => g.id));
    for (const room of await this.store.loadAll()) {
      for (const m of room.members) if (!m.bot) m.offlineSince ??= Date.now();
      room.botLevel ??= 'mittel'; // Räume von vor Einführung der Stufen
      room.scores ??= {}; // … und der Rangliste
      room.teams ??= {}; // … und der Teams
      // Ein inzwischen entferntes Spiel darf den Raum nicht unbrauchbar machen.
      if (room.game && !known.has(room.game.gameId)) room.game = null;
      this.gameView(room, ''); // beendet Spielstände, die das Modul nach einem Update nicht mehr versteht
      if (room.selectedGameId && !known.has(room.selectedGameId)) room.selectedGameId = null;
      this.rooms.set(room.id, room);
      this.byCode.set(room.code, room.id);
      this.scheduleTimer(room);
    }
  }

  create(session: Session, withBot = false): Room {
    let code: string;
    do {
      code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    } while (this.byCode.has(code));
    const room: Room = {
      id: randomUUID(),
      code,
      hostId: session.playerId,
      // Online erst beim Betreten, sonst würde ein nie betretener Raum nie ablaufen.
      members: [{ id: session.playerId, name: session.name, offlineSince: Date.now() }],
      banned: [],
      botLevel: 'mittel',
      teams: {},
      selectedGameId: this.engine.list()[0]?.id ?? null,
      game: null,
      scores: {},
      lastActivity: Date.now(),
    };
    this.rooms.set(room.id, room);
    this.byCode.set(code, room.id);
    if (withBot) this.pushBot(room);
    this.commit(room);
    this.events.created?.(room);
    return room;
  }

  addBot(room: Room, hostId: string): void {
    this.assertHost(room, hostId);
    this.assertLobby(room);
    if (room.members.length >= MAX_MEMBERS) throw new UserError('Dieser Raum ist voll.');
    this.pushBot(room);
    this.commit(room);
  }

  setBotLevel(room: Room, hostId: string, level: BotLevel): void {
    this.assertHost(room, hostId);
    this.assertLobby(room);
    room.botLevel = level;
    this.commit(room);
  }

  setTeams(room: Room, hostId: string, teams: Teams): void {
    this.assertHost(room, hostId);
    this.assertLobby(room);
    room.teams = Object.fromEntries(room.members.flatMap(({ id }) => (Object.hasOwn(teams, id) ? [[id, teams[id]!]] : [])));
    this.commit(room);
  }

  resetScores(room: Room, hostId: string): void {
    this.assertHost(room, hostId);
    room.scores = {};
    this.commit(room);
  }

  summary(): { rooms: number; games: number } {
    const all = [...this.rooms.values()].filter((r) => r.members.some(isOnlineHuman));
    return { rooms: all.length, games: all.filter((r) => r.game && !r.game.result).length };
  }

  exists(code: string): boolean {
    return this.byCode.has(code);
  }

  /** Beitreten oder nach einem Verbindungsabbruch zurückkehren. */
  enter(code: string, session: Session): Room {
    const room = this.rooms.get(this.byCode.get(code) ?? '');
    if (!room) throw new UserError('Diesen Raum gibt es nicht (mehr).');
    if (room.banned.includes(session.playerId)) throw new UserError('Du wurdest aus diesem Raum entfernt.');

    let member = room.members.find((m) => m.id === session.playerId);
    if (!member) {
      if (room.members.length >= MAX_MEMBERS) throw new UserError('Dieser Raum ist voll.');
      member = { id: session.playerId, name: '', offlineSince: null };
      room.members.push(member);
    }
    member.offlineSince = null;
    member.name = this.uniqueName(room, session);
    if (!room.members.some((m) => m.id === room.hostId)) room.hostId = member.id;
    this.commit(room);
    return room;
  }

  /** Raum, in dem diese Person Mitglied ist. Zentrale Zugriffsprüfung für alle Aktionen. */
  require(roomId: string | undefined, playerId: string): Room {
    const room = this.rooms.get(roomId ?? '');
    if (!room?.members.some((m) => m.id === playerId)) throw new UserError('Du bist nicht in diesem Raum.');
    return room;
  }

  offline(roomId: string, playerId: string): void {
    const room = this.rooms.get(roomId);
    const member = room?.members.find((m) => m.id === playerId);
    if (!room || !member) return;
    member.offlineSince = Date.now();
    this.commit(room);
  }

  leave(room: Room, playerId: string): void {
    this.remove(room, playerId, 'Du hast den Raum verlassen.');
  }

  kick(room: Room, hostId: string, playerId: string): void {
    this.assertHost(room, hostId);
    if (playerId === hostId) throw new UserError('Du kannst dich nicht selbst entfernen.');
    if (!room.members.some((m) => m.id === playerId)) throw new UserError('Diese Person ist nicht im Raum.');
    if (!room.members.find((m) => m.id === playerId)!.bot) room.banned.push(playerId);
    this.remove(room, playerId, 'Du wurdest aus dem Raum entfernt.');
  }

  close(room: Room, hostId: string): void {
    this.assertHost(room, hostId);
    this.destroy(room, 'Der Raum wurde geschlossen.');
  }

  selectGame(room: Room, hostId: string, gameId: string): void {
    this.assertHost(room, hostId);
    this.assertLobby(room);
    this.engine.get(gameId);
    room.selectedGameId = gameId;
    this.commit(room);
  }

  startGame(room: Room, hostId: string, playerIds: string[]): void {
    this.assertHost(room, hostId);
    this.assertLobby(room);
    if (!room.selectedGameId) throw new UserError('Wählt zuerst ein Spiel aus.');
    // Reihenfolge der Mitgliederliste; doppelte IDs fallen dabei weg.
    const players = room.members.filter((m) => playerIds.includes(m.id));
    if (players.length !== playerIds.length) throw new UserError('Die Auswahl der Mitspieler ist ungültig.');
    if (players.some((m) => m.bot) && !this.engine.get(room.selectedGameId).bot) {
      throw new UserError('Bei diesem Spiel können keine Bots mitspielen.');
    }
    if (players.some((m) => m.offlineSince !== null)) throw new UserError('Alle Mitspieler müssen online sein.');
    const { teams } = this.engine.get(room.selectedGameId).meta;
    const split = teams && splitTeams(players.map((p) => p.id), room.teams);
    if (split && [0, 1].some((team) => Object.values(split).filter((x) => x === team).length < teams.min)) {
      throw new UserError(`Jedes Team braucht mindestens ${teams.min} Personen.`);
    }
    this.setGame(room, this.engine.start(room.selectedGameId, players.map(({ id, name, bot }) => ({ id, name, ...(bot && { bot }), ...(split && { team: split[id]! }) }))));
    this.events.started?.(room.game!);
  }

  move(room: Room, playerId: string, move: unknown): void {
    const game = this.engine.move(this.requireGame(room), playerId, move);
    if (this.engine.botPace(game) !== 1) {
      // Pause neu beginnen, damit ein Bot nicht in die laufende Animation hineinzieht.
      clearTimeout(this.botTimers.get(room.id));
      this.botTimers.delete(room.id);
    }
    this.setGame(room, game);
  }

  restartGame(room: Room, hostId: string): void {
    this.assertHost(room, hostId);
    const game = this.requireGame(room);
    if (game.players.some((p) => !room.members.some((m) => m.id === p.id))) {
      throw new UserError('Es sind nicht mehr alle da. Startet aus der Lobby neu.');
    }
    this.setGame(room, this.engine.restart(game));
    this.events.started?.(room.game!);
  }

  endGame(room: Room, hostId: string): void {
    this.assertHost(room, hostId);
    this.setGame(room, null);
  }

  /** Regelmäßig aufrufen: Host-Wechsel und Löschen verwaister Räume. */
  sweep(now = Date.now()): void {
    for (const room of [...this.rooms.values()]) {
      const online = room.members.filter(isOnlineHuman);
      if (online.length === 0) {
        if (now - room.lastActivity > ROOM_IDLE_MS) this.destroy(room, 'Der Raum ist abgelaufen.');
        continue;
      }
      const host = room.members.find((m) => m.id === room.hostId);
      if (host?.offlineSince != null && now - host.offlineSince > HOST_GRACE_MS) {
        room.hostId = online[0]!.id;
        this.commit(room);
      }
    }
  }

  viewFor(room: Room, playerId: string): RoomView {
    const view = this.gameView(room, playerId);
    return {
      serverTime: Date.now(),
      code: room.code,
      you: playerId,
      hostId: room.hostId,
      members: room.members.map((m) => ({
        id: m.id,
        name: m.name,
        online: m.offlineSince === null,
        bot: !!m.bot,
      })),
      scores: Object.entries(room.scores)
        .map(([id, s]) => ({ ...s, id, name: room.members.find((m) => m.id === id)?.name ?? s.name }))
        .sort((a, b) => b.points - a.points || b.wins - a.wins || a.games - b.games),
      botLevel: room.botLevel,
      teams: room.teams,
      selectedGameId: room.selectedGameId,
      game: room.game && {
        gameId: room.game.gameId,
        round: room.game.round,
        players: room.game.players,
        result: room.game.result,
        view,
      },
    };
  }

  stop(): void {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    for (const t of this.botTimers.values()) clearTimeout(t);
    this.botTimers.clear();
  }

  private remove(room: Room, playerId: string, reason: string): void {
    // Wer schon Punkte hat, bleibt in der Rangliste und findet sie beim Wiederkommen vor.
    if (room.members.find((m) => m.id === playerId)?.bot || !room.scores[playerId]?.points) delete room.scores[playerId];
    room.members = room.members.filter((m) => m.id !== playerId);
    delete room.teams[playerId];
    this.events.removed(room, [playerId], reason);
    if (room.members.every((m) => m.bot)) return this.destroy(room, reason);
    if (room.hostId === playerId) {
      room.hostId = (room.members.find(isOnlineHuman) ?? room.members.find((m) => !m.bot)!).id;
    }
    if (!room.game) return this.commit(room);
    let game: RunningGame | null = null;
    try {
      game = this.engine.playerLeft(room.game, playerId);
    } catch (err) {
      console.error(`"${room.game.gameId}" abgebrochen:`, err);
    }
    this.setGame(room, game);
  }

  /** Ein abstürzendes Spielmodul beendet nur das Spiel, nicht den Raum. */
  private gameView(room: Room, playerId: string): unknown {
    try {
      return room.game && this.engine.view(room.game, playerId);
    } catch (err) {
      console.error(`"${room.game?.gameId}" abgebrochen:`, err);
      room.game = null;
      return null;
    }
  }

  private destroy(room: Room, reason: string): void {
    clearTimeout(this.timers.get(room.id));
    this.timers.delete(room.id);
    clearTimeout(this.botTimers.get(room.id));
    this.botTimers.delete(room.id);
    this.rooms.delete(room.id);
    this.byCode.delete(room.code);
    this.store.delete(room);
    this.events.removed(room, room.members.map((m) => m.id), reason);
  }

  private setGame(room: Room, game: RunningGame | null): void {
    if (game?.result && !(room.game?.result && room.game.round === game.round)) {
      this.events.finished?.(game);
      const { winners } = game.result;
      for (const { id } of game.players) {
        const member = room.members.find((m) => m.id === id);
        if (!member) continue;
        const won = winners.includes(id);
        const old = room.scores[id] ?? { points: 0, wins: 0, games: 0 };
        room.scores[id] = {
          name: member.name,
          points: old.points + (won ? ROOM_POINTS.win : winners.length === 0 ? ROOM_POINTS.draw : 0),
          wins: old.wins + (won ? 1 : 0),
          games: old.games + 1,
        };
      }
    }
    room.game = game;
    this.commit(room);
    this.scheduleTimer(room);
  }

  private scheduleTimer(room: Room): void {
    clearTimeout(this.timers.get(room.id));
    this.timers.delete(room.id);
    const at = room.game && this.engine.nextTimer(room.game);
    if (at == null) return;
    const run = () => {
      try {
        if (room.game) this.setGame(room, this.engine.timer(room.game));
      } catch (err) {
        console.error(`Zeitgeber in "${room.game?.gameId}" fehlgeschlagen:`, err);
      }
    };
    // Mindestabstand, damit ein fehlerhaftes Spiel den Server nicht mit Zeitgebern überlastet.
    this.timers.set(room.id, setTimeout(run, Math.max(50, at - Date.now())));
  }

  private commit(room: Room): void {
    room.lastActivity = Date.now();
    this.store.save(room);
    this.events.changed(room);
    const pace = room.game ? this.engine.botPace(room.game) : 1;
    this.scheduleBots(room, this.botDelayMs * pace * (0.8 + Math.random() * 0.6));
  }

  /** Bots ziehen einzeln und mit kleiner Pause, damit man mitlesen kann. Ohne Menschen im Raum ruhen sie. */
  private scheduleBots(room: Room, delay: number): void {
    if (this.botTimers.has(room.id) || !this.activeBots(room).length) return;
    const run = () => {
      this.botTimers.delete(room.id);
      let next = Math.min(BOT_POLL_MS, this.botDelayMs * 2);
      try {
        for (const bot of this.activeBots(room)) {
          const move = this.engine.botMove(room.game!, bot.id, room.botLevel);
          if (move === null) continue;
          return this.setGame(room, this.engine.move(room.game!, bot.id, move));
        }
      } catch (err) {
        console.error(`Bot in "${room.game?.gameId}" fehlgeschlagen:`, err);
        next = 5000;
      }
      this.scheduleBots(room, next);
    };
    this.botTimers.set(room.id, setTimeout(run, delay));
  }

  private activeBots(room: Room): Member[] {
    const { game } = room;
    if (!game || game.result || !this.rooms.has(room.id) || !room.members.some(isOnlineHuman)) return [];
    return room.members.filter((m) => m.bot && game.players.some((p) => p.id === m.id));
  }

  private pushBot(room: Room): void {
    const name = BOT_NAMES.map((n) => `Bot ${n}`).find((n) => !room.members.some((m) => m.name === n)) ?? 'Bot';
    room.members.push({ id: `bot-${randomUUID()}`, name, offlineSince: null, bot: true });
  }

  private uniqueName(room: Room, session: Session): string {
    const taken = new Set(room.members.filter((m) => m.id !== session.playerId).map((m) => m.name.toLowerCase()));
    let name = session.name;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${session.name} (${n})`;
    return name;
  }

  private assertHost(room: Room, playerId: string): void {
    if (room.hostId !== playerId) throw new UserError('Das kann nur der Gastgeber.');
  }

  private assertLobby(room: Room): void {
    if (room.game) throw new UserError('Es läuft bereits ein Spiel.');
  }

  private requireGame(room: Room): RunningGame {
    if (!room.game) throw new UserError('Es läuft gerade kein Spiel.');
    return room.game;
  }
}
