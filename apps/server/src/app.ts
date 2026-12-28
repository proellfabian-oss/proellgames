import { existsSync } from 'node:fs';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import type { AnyGame } from '@spiele/game-sdk';
import { nameSchema } from '@spiele/shared';
import Fastify, { type FastifyReply } from 'fastify';
import { z } from 'zod';
import type { Db } from './db/db.ts';
import { RateLimiter } from './realtime/rate-limit.ts';
import { createRealtime } from './realtime/realtime.ts';
import { SESSION_DAYS, Sessions } from './sessions/sessions.ts';
import { adminRoutes } from './stats/admin.ts';
import { Stats } from './stats/stats.ts';

const COOKIE = 'spiele_session';

export interface AppOptions {
  db: Db;
  games: AnyGame[];
  webDir?: string;
  trustProxy?: boolean;
  secureCookie?: boolean;
  /** Wie oft geprüft wird, ob jemand noch verbunden ist. */
  pingMs?: number;
  /** Denkpause der Bots. */
  botDelayMs?: number;
  /** Öffnet das Admin-Panel. Ohne Passwort bleibt es zu. */
  adminPassword?: string;
}

export async function createApp({ db, games, webDir, trustProxy = false, secureCookie = false, pingMs, botDelayMs, adminPassword }: AppOptions) {
  // Genau einem Proxy vertrauen: Es zählt der letzte Eintrag, den dieser selbst angehängt hat.
  const app = Fastify({ trustProxy: trustProxy ? (_address, hop) => hop === 0 : false, bodyLimit: 16 * 1024 });
  const sessions = new Sessions(db);
  const stats = new Stats(db);
  const startedAt = Date.now();
  const requests = new RateLimiter(60, 5);
  const newSessions = new RateLimiter(20, 20 / 3600);
  await app.register(cookie);

  app.addHook('onRequest', async (req, reply) => {
    if (req.url.startsWith('/api/') && !requests.take(req.ip)) {
      return reply.code(429).send({ error: 'Zu viele Anfragen. Warte einen Moment.' });
    }
  });

  // Interne Fehlertexte bleiben im Protokoll.
  app.setErrorHandler((err: { statusCode?: number }, _req, reply) => {
    const status = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    if (status === 500) console.error('Anfrage fehlgeschlagen:', err);
    return reply.code(status).send({ error: status === 500 ? 'Serverfehler.' : 'Ungültige Anfrage.' });
  });

  const setSession = (reply: FastifyReply, token: string) =>
    reply.setCookie(COOKIE, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: secureCookie,
      path: '/',
      maxAge: SESSION_DAYS * 24 * 60 * 60,
    });

  app.addHook('onSend', async (_req, reply) => {
    reply.headers({
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
  });

  app.addHook('onResponse', async (req, reply) => {
    // Die Erreichbarkeitsprüfung des Hosters ist kein Besuch.
    if (!/^(Render|kube-probe|Wget)/i.test(req.headers['user-agent'] ?? '')) stats.request(reply.statusCode, Number(reply.getHeader('content-length')) || 0);
  });

  app.get('/api/health', async () => {
    await db.query('SELECT 1');
    return { ok: true };
  });

  app.get('/api/me', async (req, reply) => {
    // Wird bei jedem Öffnen der Seite genau einmal gerufen. Suchmaschinen und Prüfprogramme kommen selten bis hierher.
    stats.visit(req.ip, req.headers['user-agent'] ?? '').catch((err) => console.error('Besuch nicht gezählt:', err.message));
    const session = await sessions.find(req.cookies[COOKIE]);
    if (session) setSession(reply, req.cookies[COOKIE]!); // Laufzeit verlängern
    return { name: session?.name ?? null };
  });

  app.get('/api/games', async () => realtime.games);

  const noteLogin = (playerId: string, name: string) => void stats.login(playerId, name).catch((err) => console.error('Anmeldung nicht vermerkt:', err.message));

  app.post('/api/session', async (req, reply) => {
    const parsed = z.object({ name: nameSchema }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message });
    const { name } = parsed.data;
    const existing = await sessions.find(req.cookies[COOKIE]);
    if (existing) {
      await sessions.rename(existing.playerId, name);
      noteLogin(existing.playerId, name);
      return { name };
    }
    if (!newSessions.take(req.ip)) return reply.code(429).send({ error: 'Zu viele Anmeldungen. Bitte später erneut.' });
    const { token, session } = await sessions.create(name);
    noteLogin(session.playerId, name);
    setSession(reply, token);
    return { name };
  });

  const pruneAdmin = adminRoutes(app, stats, adminPassword, () => ({ ...realtime.live(), startedAt, memoryMb: Math.round(process.memoryUsage().rss / 1e6) }));

  if (webDir && existsSync(webDir)) {
    await app.register(fastifyStatic, {
      root: webDir,
      setHeaders: (reply, path) => {
        // Dateien in assets/ tragen einen Hash im Namen und ändern sich nie.
        reply.header('Cache-Control', /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
      cacheControl: false,
    });
    app.setNotFoundHandler((req, reply) =>
      req.method === 'GET' && !/^\/(api|assets)\//.test(req.url)
        ? reply.sendFile('index.html')
        : reply.code(404).send({ error: 'Nicht gefunden.' }),
    );
  }

  const realtime = await createRealtime({
    http: app.server as HttpServer,
    db,
    games,
    sessions,
    stats,
    pingMs,
    botDelayMs,
    readToken: (req: IncomingMessage) => app.parseCookie(req.headers.cookie ?? '')[COOKIE],
    clientIp: (req: IncomingMessage) => {
      const forwarded = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim() : '';
      return forwarded || (req.socket.remoteAddress ?? 'unbekannt');
    },
  });

  const purge = setInterval(() => {
    newSessions.prune();
    requests.prune();
    pruneAdmin();
    stats.purge().catch((err) => console.error('Aufräumen fehlgeschlagen:', err));
    sessions.purge().catch((err) => console.error('Aufräumen fehlgeschlagen:', err));
  }, 60 * 60 * 1000);

  return {
    listen: (port: number, host = '0.0.0.0') => app.listen({ port, host }),
    async close() {
      clearInterval(purge);
      await realtime.close();
      await app.close();
      await stats.close();
    },
  };
}
