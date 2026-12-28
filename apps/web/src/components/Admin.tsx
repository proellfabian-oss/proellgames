import { getLang, t } from '@spiele/game-sdk/i18n';
import type { AdminStats, GameInfo } from '@spiele/shared';
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { adminLogin, adminLogout, getAdminStats, getGames } from '../lib/api.ts';

const RANGES = [7, 30, 90] as const;
type Range = (typeof RANGES)[number];
type Day = AdminStats['days'][number];

const locale = () => ({ de: 'de-AT', en: 'en-GB', tr: 'tr-TR' })[getLang()];
const number = (n: number) => n.toLocaleString(locale());
const megabytes = (n: number) => `${(n / 1e6).toLocaleString(locale(), { maximumFractionDigits: n < 1e7 ? 1 : 0 })} MB`;
const dayName = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
const moment = (at: number) => new Date(at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Die Anmeldung gilt nur, solange das Panel offen ist. Nichts davon wird im Browser gespeichert. */
export default function Admin() {
  const [token, setToken] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => () => void (token && adminLogout(token).catch(() => {})), [token]);
  return token ? <Panel token={token} onExpired={(text) => { setNote(text); setToken(''); }} /> : <Login note={note} onToken={setToken} />;
}

function Login({ note, onToken }: { note: string; onToken(token: string): void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(note);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      onToken((await adminLogin(password)).token);
    } catch (err) {
      setError((err as Error).message);
      setPassword('');
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="mx-auto grid w-full max-w-md gap-3">
      <label className="grid gap-1 font-semibold">
        {t('Passwort')}
        <input type="password" className="field font-normal" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={200} autoComplete="current-password" autoFocus />
      </label>
      {error && <p role="alert" className="text-danger">{t(error)}</p>}
      <button className="btn btn-primary" disabled={busy || !password}>{t('Anmelden')}</button>
    </form>
  );
}

function Panel({ token, onExpired }: { token: string; onExpired(note: string): void }) {
  const [range, setRange] = useState<Range>(30);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [games, setGames] = useState<GameInfo[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setStats(await getAdminStats(token, range));
      setError('');
    } catch (err) {
      const { message, status } = err as Error & { status?: number };
      if (status === 401) onExpired(message);
      else setError(message);
    }
  }, [token, range]);
  useEffect(() => void load(), [load]);
  useEffect(() => void getGames().then(setGames, () => {}), []);

  if (!stats) return <p role={error ? 'alert' : 'status'} className="text-muted">{error ? t(error) : t('Wird geladen …')}</p>;
  const sum = (key: Exclude<keyof Day, 'day'>) => stats.days.reduce((n, d) => n + d[key], 0);
  const today = stats.days.at(-1)!;
  // Tage vor Beginn der Aufzeichnung würden den Schnitt verfälschen.
  const recorded = Math.max(1, stats.days.filter((d) => stats.since && d.day >= stats.since).length);
  const gameName = (id: string) => t(games.find((g) => g.id === id)?.name ?? id);
  const { live, devices } = stats;
  const tagFor = sameNameTags(stats);
  const allDevices = devices.phone + devices.tablet + devices.desktop;

  return (
    <div className="grid gap-7">
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label={t('Zeitraum')} className="grid min-w-64 flex-1 auto-cols-fr grid-flow-col gap-1 rounded-xl border border-line bg-surface p-1">
          {RANGES.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={n === range} className={`min-h-11 rounded-lg px-2 font-semibold ${n === range ? 'bg-accent text-on-accent' : ''}`} onClick={() => setRange(n)}>
              {t('{n} Tage', { n })}
            </button>
          ))}
        </div>
        <button type="button" className="btn flex-auto sm:flex-none" onClick={() => void load()}>{t('Aktualisieren')}</button>
      </div>
      {error && <p role="alert" className="text-danger">{t(error)}</p>}

      <Part title={t('Gerade jetzt')}>
        <Tiles items={[[t('Online'), number(live.online)], [t('Räume'), number(live.rooms)], [t('Laufende Spiele'), number(live.games)], [t('Besuche heute'), number(today.visits)]]} />
        <p className="mt-2 text-sm text-muted">{t('Server läuft seit {time}, Arbeitsspeicher {n} MB.', { time: moment(live.startedAt), n: live.memoryMb })}</p>
      </Part>

      <Part title={t('Besucher')}>
        <Tiles items={[[t('Besuche'), number(sum('visits'))], [t('Besucher pro Tag'), number(Math.round((sum('visitors') / recorded) * 10) / 10)], [t('Datenmenge'), megabytes(sum('bytes'))], [t('Anfragen'), number(sum('requests'))]]} />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Bars title={t('Besuche pro Tag')} data={stats.days.map((d) => ({ label: dayName(d.day), value: d.visits }))} />
          <Bars title={t('Besuche nach Uhrzeit')} data={stats.hours.map((value, h) => ({ label: t('{n} Uhr', { n: h }), value }))} />
        </div>
        <Shares title={t('Geräte')} total={allDevices} rows={[[t('Handy'), devices.phone], [t('Tablet'), devices.tablet], [t('PC'), devices.desktop]]} />
        {sum('errors') > 0 && <p className="mt-2 text-danger">{t('Serverfehler im Zeitraum: {n}', { n: number(sum('errors')) })}</p>}
      </Part>

      <Part title={t('Spiele')}>
        <Tiles items={[[t('Gestartet'), number(sum('games'))], [t('Zu Ende gespielt'), number(stats.games.reduce((n, g) => n + g.finished, 0))], [t('Neue Räume'), number(sum('rooms'))], [t('Chatnachrichten'), number(sum('messages'))]]} />
        <div className="mt-3"><Bars title={t('Gestartete Spiele pro Tag')} data={stats.days.map((d) => ({ label: dayName(d.day), value: d.games }))} /></div>
        {stats.games.length > 0 && <Shares title={t('Beliebteste Spiele')} total={sum('games')} rows={stats.games.map((g) => [gameName(g.gameId), g.started])} />}
      </Part>

      <Part title={t('Anmeldungen')}>
        <People people={stats.logins} nameOf={(p) => `${p.names.join(' ')} ${tagFor(p.id)}`} empty={t('Noch keine Anmeldungen in diesem Zeitraum.')} row={(p) => (
          <div className="flex min-h-12 items-center gap-3 px-3 py-1.5">
            <span className="min-w-0 flex-1">
              <Name text={p.names[0]!} tag={tagFor(p.id)} />
              {p.names.length > 1 && <span className="block text-sm break-words">{t('Früher: {names}', { names: p.names.slice(1).join(', ') })}</span>}
              <span className="block text-sm text-muted">{t('Zum ersten Mal da: {time}', { time: moment(p.first) })}</span>
            </span>
            <span className="flex-none text-right text-sm"><b className="block">{moment(p.last)}</b><span className="block text-muted">{t('{n}-mal angemeldet', { n: number(p.times) })}</span></span>
          </div>
        )} />
      </Part>

      <Part title={t('Spielerstatistik')}>
        <People people={stats.players} nameOf={(p) => `${p.name} ${tagFor(p.id)}`} empty={t('Noch keine Spieler in diesem Zeitraum.')} row={(p) => <Player p={p} tag={tagFor(p.id)} gameName={gameName} />} />
        <p className="mt-2 text-sm text-muted">{t('Gezählt wird pro Browser. Wer mit zwei Geräten spielt, steht zweimal hier.')} {t('Gleiche Namen bekommen ein Kürzel wie #1a2b, damit du sie unterscheiden kannst.')}{stats.since && ` ${t('Aufzeichnung seit {date}.', { date: dayName(stats.since) })}`}</p>
      </Part>

      <Part title={t('Tabelle nach Tagen')}>
        <div className="max-h-96 overflow-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="sticky top-0 bg-surface text-muted">
              <tr>{[t('Tag'), t('Besuche'), t('Besucher'), t('Räume'), t('Spiele'), t('Datenmenge')].map((h, i) => <th key={h} scope="col" className={`px-3 py-2 font-normal ${i ? '' : 'text-left'}`}>{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...stats.days].reverse().map((d) => (
                <tr key={d.day}>
                  <th scope="row" className="px-3 py-1.5 text-left font-semibold whitespace-nowrap">{dayName(d.day)}</th>
                  {[d.visits, d.visitors, d.rooms, d.games].map((n, i) => <td key={i} className="px-3">{number(n)}</td>)}
                  <td className="px-3 whitespace-nowrap">{megabytes(d.bytes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Part>
    </div>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="min-w-0">
    <h2 className="mb-2 text-xl">{title}</h2>
    {children}
  </section>
);

const Tiles = ({ items }: { items: [string, string][] }) => (
  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
    {items.map(([label, value]) => (
      <div key={label} className="flex min-w-0 flex-col justify-between rounded-xl border border-line bg-surface px-3 py-2">
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="font-display text-2xl font-bold tabular-nums">{value}</dd>
      </div>
    ))}
  </dl>
);

/** Balken zum Antippen oder Überfahren; die Werte stehen darunter auch als Tabelle. */
function Bars({ title, data }: { title: string; data: { label: string; value: number }[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const peak = data.findIndex((d) => d.value === max);
  const shown = picked ?? (peak >= 0 ? peak : null);
  const at = (x: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setPicked(Math.min(data.length - 1, Math.max(0, Math.floor(((x - r.left) / r.width) * data.length))));
  };
  return (
    <figure className="min-w-0 rounded-xl border border-line bg-surface p-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted tabular-nums">{shown !== null && `${picked === null ? `${t('Höchstwert')} · ` : ''}${data[shown]!.label}: `}<b className="text-text">{shown === null ? 0 : number(data[shown]!.value)}</b></span>
      </figcaption>
      <div
        role="img"
        aria-label={`${title}. ${shown === null ? '' : `${t('Höchstwert')}: ${data[Math.max(0, peak)]!.label}, ${max}`}`}
        className="mt-2 flex h-28 items-end border-b border-line"
        style={{ gap: data.length > 40 ? 1 : 2 }}
        onPointerMove={(e) => at(e.clientX, e.currentTarget)}
        onPointerDown={(e) => at(e.clientX, e.currentTarget)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
      >
        {data.map((d, i) => (
          <i key={d.label} className="mx-auto min-w-0 flex-1 rounded-t bg-accent transition-[height,opacity] duration-300" style={{ maxWidth: 24, height: d.value ? `${Math.max(2, (d.value / max) * 100)}%` : 0, opacity: picked === null || picked === i ? 1 : 0.4 }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted" aria-hidden="true"><span>{data[0]!.label}</span><span>{data[Math.floor(data.length / 2)]!.label}</span><span>{data.at(-1)!.label}</span></div>
    </figure>
  );
}

const Shares = ({ title, total, rows }: { title: string; total: number; rows: [string, number][] }) => (
  <div className="mt-3 rounded-xl border border-line bg-surface p-3">
    <h3 className="mb-2">{title}</h3>
    <ul className="grid gap-2">
      {rows.map(([label, n]) => (
        <li key={label}>
          <div className="flex justify-between gap-3"><span className="truncate">{label}</span><span className="flex-none tabular-nums"><b>{number(n)}</b> <span className="text-sm text-muted">{total ? Math.round((n / total) * 100) : 0} %</span></span></div>
          <div className="mt-0.5 h-2 rounded bg-line"><i className="block h-full rounded bg-accent" style={{ width: `${total ? (n / total) * 100 : 0}%` }} /></div>
        </li>
      ))}
    </ul>
  </div>
);

/** Kürzel für alle, deren Name mehrfach vorkommt. Es stammt aus der Personen-ID und ist deshalb überall und immer dasselbe. */
function sameNameTags({ logins, players }: AdminStats): (id: string) => string {
  const owners = new Map<string, Set<string>>();
  for (const [id, name] of [...logins.map((l) => [l.id, l.names[0]!] as const), ...players.map((p) => [p.id, p.name] as const)]) {
    const key = name.trim().toLocaleLowerCase(locale());
    owners.set(key, (owners.get(key) ?? new Set()).add(id));
  }
  const shared = new Set([...owners.values()].filter((ids) => ids.size > 1).flatMap((ids) => [...ids]));
  return (id) => (shared.has(id) ? `#${id.slice(0, 4)}` : '');
}

const Name = ({ text, tag }: { text: string; tag: string }) => (
  <span className="flex min-w-0 items-baseline gap-1.5"><b className="truncate">{text}</b>{tag && <span className="flex-none text-sm text-muted">{tag}</span>}</span>
);

/** Durchsuchbare Liste, zunächst nur die ersten zehn */
function People<P extends { id: string }>({ people, nameOf, row, empty }: { people: P[]; nameOf(p: P): string; row(p: P): ReactNode; empty: string }) {
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(false);
  const plain = (text: string) => text.trim().toLocaleLowerCase(locale());
  const found = people.filter((p) => plain(nameOf(p)).includes(plain(search)));
  if (!people.length) return <p className="text-muted">{empty}</p>;
  return (
    <>
      <input type="search" className="field mb-2" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Namen suchen')} aria-label={t('Namen suchen')} />
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {(all ? found : found.slice(0, 10)).map((p) => <li key={p.id}>{row(p)}</li>)}
        {found.length === 0 && <li className="p-3 text-muted">{t('Niemand gefunden.')}</li>}
      </ul>
      {!all && found.length > 10 && <button type="button" className="btn mt-2 w-full" onClick={() => setAll(true)}>{t('Alle {n} anzeigen', { n: found.length })}</button>}
    </>
  );
}

const Player = ({ p, tag, gameName }: { p: AdminStats['players'][number]; tag: string; gameName(id: string): string }) => (
  <details>
    <summary className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-1.5">
      <span className="min-w-0 flex-1"><Name text={p.name} tag={tag} /><span className="block text-sm text-muted">{t('Zuletzt da: {time}', { time: moment(p.last) })}</span></span>
      <span className="flex-none text-right text-sm tabular-nums"><span className="block">{t('Spiele')}: <b>{number(p.games)}</b></span><span className="block">{t('Siege')}: <b>{number(p.wins)}</b>{p.games > 0 && ` (${Math.round((p.wins / p.games) * 100)} %)`}</span></span>
    </summary>
    <div className="px-3 pb-3 text-sm">
      {p.byGame.length ? (
        <table className="w-full text-right tabular-nums">
          <thead className="text-muted"><tr><th className="text-left font-normal">{t('Spiel')}</th><th className="font-normal">{t('Spiele')}</th><th className="font-normal">{t('Siege')}</th></tr></thead>
          <tbody>{p.byGame.map((g) => <tr key={g.gameId}><th scope="row" className="py-0.5 text-left font-semibold">{gameName(g.gameId)}</th><td>{g.games}</td><td>{g.wins}</td></tr>)}</tbody>
        </table>
      ) : <p>{t('Noch kein Spiel beendet.')}</p>}
      <p className="mt-1 text-muted">{t('Zum ersten Mal da: {time}', { time: moment(p.first) })}</p>
    </div>
  </details>
);
