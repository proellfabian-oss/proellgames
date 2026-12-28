import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { games } from '@spiele/games/registry';
import { createApp } from './app.ts';
import { openDb } from './db/db.ts';

const root = join(import.meta.dirname, '../../..');
const env = process.env;
const production = env.NODE_ENV === 'production';
const devDir = join(root, '.data/pglite');
if (!env.DATABASE_URL && !production) mkdirSync(devDir, { recursive: true });

const db = await openDb(env.DATABASE_URL || undefined, devDir);
const app = await createApp({
  db,
  games,
  webDir: join(root, 'apps/web/dist'),
  adminPassword: env.ADMIN_PASSWORD || undefined,
  trustProxy: env.TRUST_PROXY === 'true',
  secureCookie: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : production,
});
console.log(`Server läuft: ${await app.listen(Number(env.PORT) || 3000)}`);

let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    if (stopping) return;
    stopping = true;
    await app.close(); // schreibt offene Spielstände
    await db.close();
    process.exit(0);
  });
}
