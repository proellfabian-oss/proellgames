import { LANGUAGES, type Lang, t } from '@spiele/game-sdk/i18n';
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { version } from '../../../../package.json';
import { chooseLang, chooseTheme, setSound, setVolume, type ThemeChoice, useLang, useSoundOn, useThemeChoice, useVolume } from '../lib/prefs.ts';
import { playSound } from '../lib/sound.ts';
import { Icon } from './Icon.tsx';

// Wird erst geladen, wenn jemand das Panel öffnet.
const Admin = lazy(() => import('./Admin.tsx'));

/** Zahnrad-Knopf. Die Seite liegt über dem Raum, damit die Verbindung zum Spiel bestehen bleibt. */
export function SettingsButton({ className = 'icon-btn' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-label={t('Einstellungen')}>
        <Icon name="settings" />
      </button>
      {open && createPortal(<Settings onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function Settings({ onClose }: { onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const lang = useLang();
  const theme = useThemeChoice();
  const sound = useSoundOn();
  const volume = useVolume();
  const [admin, setAdmin] = useState(false);
  const title = t(admin ? 'Admin-Panel' : 'Einstellungen');
  useEffect(() => ref.current?.showModal(), []);

  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-bg text-text">
      <div className={`safe-x safe-top safe-bottom mx-auto ${admin ? 'max-w-3xl' : 'max-w-md'}`}>
        <header className="sticky top-0 z-10 flex items-center gap-1 bg-bg px-2 py-2">
          <button type="button" className="icon-btn" aria-label={t('Zurück')} onClick={() => (admin ? setAdmin(false) : ref.current?.close())}>
            <Icon name="back" />
          </button>
          <h1 className="text-2xl">{title}</h1>
        </header>

        {admin ? (
          <div className="px-5 pt-2 pb-8"><Suspense><Admin /></Suspense></div>
        ) : (
        <div className="grid gap-7 px-5 pt-2 pb-8">
          <Section title={t('Sprache')}>
            <Choice label={t('Sprache')} value={lang} onChange={chooseLang} options={Object.entries(LANGUAGES) as [Lang, string][]} />
          </Section>

          <Section title={t('Design')}>
            <Choice<ThemeChoice> label={t('Design')} value={theme} onChange={chooseTheme} options={[['auto', t('Automatisch')], ['light', t('Hell')], ['dark', t('Dunkel')]]} />
            <p className="mt-2 text-sm text-muted">{t('Automatisch richtet sich nach deinem Gerät.')}</p>
          </Section>

          <Section title={t('Ton')}>
            <div className="rounded-xl border border-line bg-surface px-4 py-1">
              <label className="flex min-h-12 items-center justify-between gap-3 font-semibold">
                {t('Töne abspielen')}
                <input
                  type="checkbox"
                  role="switch"
                  className="size-6 accent-accent"
                  checked={sound}
                  onChange={(e) => {
                    setSound(e.target.checked);
                    playSound('turn');
                  }}
                />
              </label>
              <label className={`flex min-h-12 items-center gap-4 border-t border-line font-semibold ${sound ? '' : 'opacity-50'}`}>
                {t('Lautstärke')}
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={10}
                  className="h-11 min-w-0 flex-1 accent-accent"
                  disabled={!sound}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  onPointerUp={() => playSound('turn')}
                  onKeyUp={() => playSound('turn')}
                />
              </label>
            </div>
          </Section>

          <Section title={t('Info')}>
            <dl className="divide-y divide-line rounded-xl border border-line bg-surface px-4">
              <Row name={t('Version')} value={version.replace(/\.0$/, '')} />
              <Row name={t('Entwickelt von')} value="Fabian Pröll" />
            </dl>
          </Section>

          <button type="button" className="btn w-full" onClick={() => setAdmin(true)}>{t('Admin-Panel öffnen')}</button>
        </div>
        )}
      </div>
    </dialog>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="mb-2 text-lg">{title}</h2>
    {children}
  </section>
);

const Row = ({ name, value }: { name: string; value: string }) => (
  <div className="flex min-h-12 items-center justify-between gap-3">
    <dt className="text-muted">{name}</dt>
    <dd className="font-semibold">{value}</dd>
  </div>
);

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  options: [T, string][];
  onChange(value: T): void;
}
function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-line bg-surface p-1">
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={id === value}
          className={`min-h-11 rounded-lg px-1 font-semibold ${id === value ? 'bg-accent text-on-accent' : ''}`}
          onClick={() => onChange(id)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
