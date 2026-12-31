import type { Server as HttpServer, IncomingMessage } from 'node:http';
import type { AnyGame } from '@spiele/game-sdk';
import { type Ack, type ClientEvent, clientEvents, type ServerEvents } from '@spiele/shared';
import { type DefaultEventsMap, Server, type Socket } from 'socket.io';
import type { z } from 'zod';
import { Chat } from '../chat/chat.ts';
import type { Db } from '../db/db.ts';
import { Engine } from '../engine/engine.ts';
import { UserError } from '../errors.ts';
import { type Room, Rooms } from '../rooms/rooms.ts';
import { RoomStore } from '../rooms/store.ts';
import type { Session, Sessions } from '../sessions/sessions.ts';
import type { Stats } from '../stats/stats.ts';
import { RateLimiter } from './rate-limit.ts';

interface SocketData {
  session: Session;
  ip: string;
  roomId?: string;
}
type AppSocket = Socket<DefaultEventsMap, ServerEvents, DefaultEventsMap, SocketData>;
type Input<E extends ClientEvent> = z.output<(typeof clientEvents)[E]>;

interface Options {
  http: HttpServer;
  db: Db;
  games: AnyGame[];
  sessions: Sessions;
  stats: Stats;
  readToken(req: IncomingMessage): string | undefined;
  clientIp(req: IncomingMessage): string;
  pingMs?: number;
  botDelayMs?: number;
}

/** Großzügig, weil ein ganzer Freundeskreis hinter einem Anschluss sitzen kann. */
const MAX_SOCKETS_PER_IP = 60;

/** Verbindet Sockets mit Raumverwaltung und Chat. Enthält selbst keine Regeln. */
export async function createRealtime({ http, db, games, sessions, stats, readToken, clientIp, pingMs = 10_000, botDelayMs }: Options) {
  const io = new Server<DefaultEventsMap, ServerEvents, DefaultEventsMap, SocketData>(http, {
    maxHttpBufferSize: 32 * 1024,
    pingInterval: pingMs,
    pingTimeout: pingMs,
    // Andere Webseiten dürfen keine Verbindung im Namen eines Besuchers öffnen.
    allowRequest: (req, done) => done(null, sameOrigin(req)),
  });
  const store = new RoomStore(db);
  const engine = new Engine(games);
  const chat = new Chat(store);
  const actions = new RateLimiter(30, 10);
  const failedJoins = new RateLimiter(10, 10 / 60);
  const newRooms = new RateLimiter(10, 10 / 3600);

  const channel = (room: Room, playerId: string) => `${room.id}:${playerId}`;

  const rooms = new Rooms(store, engine, {
    changed(room) {
      // Jede Person bekommt ihre eigene Ansicht, damit verdeckte Informationen verdeckt bleiben.
      for (const m of room.members) {
        if (m.offlineSince === null) io.to(channel(room, m.id)).emit('room:state', rooms.viewFor(room, m.id));
      }
    },
    removed(room, playerIds, reason) {
      for (const id of playerIds) {
        const target = channel(room, id);
        io.to(target).emit('room:closed', { reason });
        for (const socket of io.sockets.sockets.values()) {
          if (socket.data.roomId === room.id && socket.data.session.playerId === id) socket.data.roomId = undefined;
        }
        io.in(target).socketsLeave([target, room.id]);
      }
    },
    created: () => stats.count('rooms'),
    started: (game) => stats.started(game),
    finished: (game) => stats.finished(game),
  }, botDelayMs);
  await rooms.load();

  io.use(async (socket, next) => {
    try {
      const ip = clientIp(socket.request);
      const open = [...io.sockets.sockets.values()].filter((s) => s.data.ip === ip).length;
      if (open >= MAX_SOCKETS_PER_IP) return next(new Error('too-many'));
      const session = await sessions.find(readToken(socket.request));
      if (!session) return next(new Error('no-session'));
      socket.data.session = session;
      socket.data.ip = ip;
      next();
    } catch (err) {
      console.error('Anmeldung fehlgeschlagen:', err);
      next(new Error('server-error'));
    }
  });

  io.on('connection', (socket: AppSocket) => {
    const { session, ip } = socket.data;
    const me = session.playerId;

    function on<E extends ClientEvent>(event: E, handler: (input: Input<E>) => unknown) {
      socket.on(event as string, async (raw: unknown, ack?: unknown) => {
        const reply = (r: Ack) => typeof ack === 'function' && ack(r);
        try {
          if (!actions.take(me)) throw new UserError('Zu viele Anfragen. Warte einen Moment.');
          const parsed = clientEvents[event].safeParse(raw);
          if (!parsed.success) throw new UserError(parsed.error.issues[0]?.message ?? 'Ungültige Eingabe.');
          reply({ ok: true, data: (await handler(parsed.data as Input<E>)) ?? null });
        } catch (err) {
          if (!(err instanceof UserError)) console.error(`Fehler bei ${event}:`, err);
          const known = err instanceof UserError;
          reply({ ok: false, error: known ? err.message : 'Das hat nicht geklappt.', ...(!known && { temporary: true }) });
        }
      });
    }

    const room = () => rooms.require(socket.data.roomId, me);

    async function attach(r: Room) {
      const before = socket.data.roomId;
      if (before && before !== r.id) detach();
      socket.data.roomId = r.id;
      await socket.join([r.id, channel(r, me)]);
      socket.emit('room:state', rooms.viewFor(r, me));
      // Ohne Verlauf (Datenbank kurz weg) soll man trotzdem weiterspielen können.
      const history = await chat.history(r).catch((err) => console.error('Chatverlauf fehlt:', err.message));
      if (history && socket.data.roomId === r.id) socket.emit('chat:history', history);
      return { code: r.code };
    }

    /** Offline ist jemand erst, wenn auch der letzte Tab weg ist. */
    function detach() {
      const roomId = socket.data.roomId;
      if (!roomId) return;
      socket.data.roomId = undefined;
      void socket.leave(roomId);
      void socket.leave(`${roomId}:${me}`);
      const elsewhere = [...io.sockets.sockets.values()].some(
        (s) => s.data.roomId === roomId && s.data.session.playerId === me,
      );
      if (!elsewhere) rooms.offline(roomId, me);
    }

    on('room:create', ({ withBot }) => {
      if (!newRooms.take(ip)) throw new UserError('Du hast sehr viele Räume erstellt. Versuche es später erneut.');
      return { code: rooms.create(session, withBot).code };
    });
    on('room:enter', ({ code }) => {
      if (!failedJoins.allows(ip)) throw new UserError('Zu viele Fehlversuche. Warte eine Minute.');
      if (!rooms.exists(code)) failedJoins.take(ip);
      const entered = rooms.enter(code, session);
      stats.seen(me, session.name);
      return attach(entered);
    });
    on('room:leave', () => rooms.leave(room(), me));
    on('room:kick', ({ playerId }) => rooms.kick(room(), me, playerId));
    on('room:add-bot', () => rooms.addBot(room(), me));
    on('room:bot-level', ({ level }) => rooms.setBotLevel(room(), me, level));
    on('room:teams', ({ teams }) => rooms.setTeams(room(), me, teams));
    on('room:close', () => rooms.close(room(), me));
    on('room:reset-scores', () => rooms.resetScores(room(), me));
    on('game:select', ({ gameId }) => rooms.selectGame(room(), me, gameId));
    on('game:start', ({ playerIds }) => rooms.startGame(room(), me, playerIds));
    on('game:move', ({ move }) => rooms.move(room(), me, move));
    on('game:restart', () => rooms.restartGame(room(), me));
    on('game:end', () => rooms.endGame(room(), me));
    on('chat:send', ({ text }) => {
      const r = room();
      io.to(r.id).emit('chat:message', chat.send(r, me, text));
      stats.count('messages');
    });
    socket.on('disconnect', detach);
  });

  const sweep = setInterval(() => {
    rooms.sweep();
    for (const l of [actions, failedJoins, newRooms, chat.limiter]) l.prune();
  }, 10_000);

  return {
    games: engine.list(),
    live: () => ({ ...rooms.summary(), online: new Set([...io.sockets.sockets.values()].map((s) => s.data.session.playerId)).size }),
    async close() {
      clearInterval(sweep);
      await io.close();
      rooms.stop();
      await store.flush();
    },
  };
}

function sameOrigin(req: IncomingMessage): boolean {
  const { origin, host } = req.headers;
  if (!origin) return true; // Kein Browser oder gleiche Herkunft; das Cookie wird trotzdem verlangt.
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
