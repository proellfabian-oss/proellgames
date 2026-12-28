import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AdminStats } from '@spiele/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { RateLimiter } from '../realtime/rate-limit.ts';
import type { Stats } from './stats.ts';

/** Nach so langer Pause wird das Passwort erneut verlangt. */
const LOGIN_MS = 30 * 60 * 1000;
const digest = (text: string) => createHash('sha256').update(text).digest();

/** Zugang zum Admin-Panel. Das Passwort steht nur in der Umgebungsvariablen ADMIN_PASSWORD, nie im Code. */
export function adminRoutes(app: FastifyInstance, stats: Stats, password: string | undefined, live: () => AdminStats['live']) {
  const logins = new Map<string, number>();
  // Je Anschluss 5 Versuche, dann einer alle 3 Minuten. Insgesamt 50, dann einer pro Minute.
  const perIp = new RateLimiter(5, 1 / 180);
  const overall = new RateLimiter(50, 1 / 60);

  const allowed = (req: FastifyRequest) => {
    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
    const now = Date.now();
    for (const [key, until] of logins) if (until < now) logins.delete(key);
    if (!logins.has(token)) return false;
    logins.set(token, now + LOGIN_MS);
    return true;
  };

  app.post('/api/admin/login', async (req, reply) => {
    if (!password) return reply.code(503).send({ error: 'Das Admin-Panel ist noch nicht eingerichtet. Auf dem Server fehlt ADMIN_PASSWORD.' });
    if (!perIp.allows(req.ip) || !overall.allows('alle')) return reply.code(429).send({ error: 'Zu viele Fehlversuche. Versuche es später erneut.' });
    const parsed = z.object({ password: z.string().max(200) }).safeParse(req.body);
    if (!parsed.success || !timingSafeEqual(digest(parsed.data.password), digest(password))) {
      perIp.take(req.ip);
      overall.take('alle');
      return reply.code(401).send({ error: 'Das Passwort stimmt nicht.' });
    }
    const token = randomBytes(32).toString('base64url');
    logins.set(token, Date.now() + LOGIN_MS);
    return reply.header('Cache-Control', 'no-store').send({ token });
  });

  app.get('/api/admin/stats', async (req, reply) => {
    if (!allowed(req)) return reply.code(401).send({ error: 'Bitte melde dich neu an.' });
    const days = z.coerce.number().pipe(z.union([z.literal(7), z.literal(30), z.literal(90)])).safeParse((req.query as { days?: string }).days);
    if (!days.success) return reply.code(400).send({ error: 'Ungültige Anfrage.' });
    return reply.header('Cache-Control', 'no-store').send(await stats.report(days.data, live()));
  });

  app.post('/api/admin/logout', async (req) => {
    logins.delete(req.headers.authorization?.replace(/^Bearer /, '') ?? '');
    return { ok: true };
  });

  return () => {
    perIp.prune();
    overall.prune();
  };
}
