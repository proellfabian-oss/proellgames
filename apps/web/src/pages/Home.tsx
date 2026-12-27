import { t, tMessage } from '@spiele/game-sdk/i18n';
import { CODE_LENGTH, codeSchema } from '@spiele/shared';
import { type FormEvent, useState } from 'react';
import { SettingsButton } from '../components/Settings.tsx';
import { saveName } from '../lib/api.ts';
import { navigate } from '../lib/router.ts';
import { createRoom } from '../lib/socket.ts';

export function Home({ name: initial, invite, onName }: { name: string; invite?: string; onName(name: string): void }) {
  const [name, setName] = useState(initial);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function go(target: () => Promise<string>) {
    setError(null);
    setBusy(true);
    try {
      if (!name.trim()) throw new Error('Bitte gib einen Namen ein.');
      const saved = await saveName(name);
      const room = await target();
      navigate(`/raum/${room}`);
      onName(saved.name);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  function join(e: FormEvent) {
    e.preventDefault();
    void go(async () => {
      const parsed = codeSchema.safeParse(invite ?? code);
      if (!parsed.success) throw new Error(`Der Code hat ${CODE_LENGTH} Zeichen. Prüfe ihn noch einmal.`);
      return parsed.data;
    });
  }

  return (
    <div className="safe-x safe-top safe-bottom flex min-h-dvh flex-col">
      <header className="flex justify-end p-2"><SettingsButton /></header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-16 short:max-w-3xl short:pb-4">
        <h1 className="text-5xl tracking-tight short:text-3xl">{t('Spielabend')}</h1>
        <p className="mt-2 mb-8 text-lg text-muted short:mb-4">
          {invite ? t('Du bist in den Raum {code} eingeladen.', { code: invite }) : t('Mit Freunden spielen, jeder am eigenen Gerät.')}
        </p>

        <form onSubmit={join} className="grid gap-5 short:grid-cols-2 short:items-end">
          <label className="block">
            <span className="mb-1.5 block font-semibold">{t('Dein Name')}</span>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="nickname" enterKeyHint="go" />
          </label>

          {invite ? (
            <button className="btn btn-primary text-lg" disabled={busy}>{t('Beitreten')}</button>
          ) : (
            <>
              <button type="button" className="btn btn-primary text-lg" disabled={busy} onClick={() => void go(() => createRoom())}>
                {t('Raum erstellen')}
              </button>
              <button type="button" className="btn text-lg short:col-start-2" disabled={busy} onClick={() => void go(() => createRoom(true))}>
                {t('Allein gegen Bots')}
              </button>
              <div className="border-t border-line pt-5 short:col-span-2 short:pt-3">
                <label htmlFor="code" className="mb-1.5 block font-semibold">{t('Einladungscode')}</label>
                <div className="flex gap-2">
                  <input
                    id="code"
                    className="field font-display !text-xl font-bold tracking-[0.2em] uppercase"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    maxLength={CODE_LENGTH + 2}
                    autoComplete="off"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="go"
                  />
                  <button className="btn" disabled={busy}>{t('Beitreten')}</button>
                </div>
              </div>
            </>
          )}
        </form>
        <p role="alert" className="mt-4 min-h-6 font-semibold text-danger">{error && tMessage(error)}</p>
      </main>
    </div>
  );
}
