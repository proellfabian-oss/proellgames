import type { GameBoardProps } from '@spiele/game-sdk';
import { t } from '@spiele/game-sdk/i18n';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { type Entry, MAX_ANSWER, type Move, type View } from './logic.ts';

type Props = GameBoardProps<View, Move>;

export default function Board(props: Props) {
  const { view, players, you, result } = props;
  const name = (id: string) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? '?'));
  if (result) {
    return view.review && <div className="mx-auto w-full max-w-3xl"><Answers {...props} review={view.review} name={name} locked /></div>;
  }
  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="sticky top-0 z-10 -mx-1 mb-3 flex items-center gap-3 border-b border-line bg-bg px-1 pb-2 short:mb-1 short:pb-1">
        <span className="font-display grid size-14 flex-none place-items-center rounded-xl bg-accent text-4xl font-extrabold text-on-accent short:size-11 short:text-2xl" aria-label={t('Buchstabe {letter}', { letter: view.letter })}>
          {view.letter}
        </span>
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block font-semibold">{t('Runde {n} von {total}', { n: view.round, total: view.rounds })}</span>
          <span className="block truncate text-sm text-muted">
            {view.phase === 'review' ? t('Antworten prüfen') : view.stoppedBy ? t('{name}: Stopp!', { name: name(view.stoppedBy) }) : t('Alle schreiben')}
          </span>
        </span>
        <Countdown until={view.until} now={props.serverNow} urgent={view.phase === 'write'} />
      </div>
      {view.phase === 'write' ? (
        view.mine ? <Write key={view.round} {...props} mine={view.mine} name={name} /> : <p className="py-8 text-center text-muted">{t('Die Antworten siehst du, sobald alle fertig sind.')}</p>
      ) : (
        view.review && <Answers {...props} review={view.review} name={name} />
      )}
    </div>
  );
}

function Countdown({ until, now, urgent }: { until: number; now(): number; urgent: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.ceil((until - now()) / 1000));
  return (
    <span role="timer" aria-label={t('Noch {n} Sekunden', { n: left })} className={`font-display text-3xl font-bold tabular-nums short:text-2xl ${urgent && left <= 10 ? 'text-danger' : ''}`}>
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  );
}

function Write({ view, you, mine, name, sendMove, serverNow, playSound }: Props & { mine: string[]; name(id: string): string }) {
  const [answers, setAnswers] = useState(mine);
  const form = useRef<HTMLFormElement>(null);
  const latest = useRef(answers);
  const sent = useRef(JSON.stringify(mine));
  const done = !!you && view.finished.includes(you);
  const { round, until } = view;

  // Laufend speichern: So zählt bei Zeitablauf oder Verbindungsabbruch, was schon dasteht.
  const save = useRef(() => {});
  save.current = () => {
    const text = JSON.stringify(latest.current);
    if (done || text === sent.current) return;
    sent.current = text;
    sendMove({ type: 'write', round, answers: latest.current });
  };
  useEffect(() => {
    const timer = setTimeout(() => save.current(), 600);
    return () => clearTimeout(timer);
  }, [answers]);
  useEffect(() => {
    const timer = setTimeout(() => save.current(), Math.max(0, until - serverNow()));
    return () => clearTimeout(timer);
  }, [until, serverNow]);
  useEffect(() => () => save.current(), []);

  const stopped = !!view.stoppedBy && view.stoppedBy !== you;
  useEffect(() => {
    if (stopped) playSound('turn');
  }, [stopped, playSound]);

  function change(i: number, value: string) {
    latest.current = latest.current.with(i, value);
    setAnswers(latest.current);
  }
  function next(e: KeyboardEvent<HTMLInputElement>, i: number) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const fields = form.current!.querySelectorAll('input');
    (fields[i + 1] ?? form.current!.querySelector('button'))?.focus();
  }
  const full = answers.every((a) => a.trim());

  if (done) {
    const open = view.order.filter((id) => !view.finished.includes(id)).map(name);
    return <p className="py-8 text-center text-lg">{t('Fertig! Es schreiben noch: {names}.', { names: open.join(', ') })}</p>;
  }
  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        if (full) sendMove({ type: 'stop', round, answers });
      }}
    >
      <div className="grid gap-2.5 sm:grid-cols-2 short:grid-cols-2 short:gap-2">
        {view.categories.map((category, i) => {
          const wrong = answers[i]!.trim() !== '' && answers[i]!.trim().normalize('NFD')[0]!.toUpperCase() !== view.letter;
          return (
            <label key={category} className="flex items-center gap-3">
              <span className="w-16 flex-none font-semibold">{t(category)}</span>
              <input
                className={`field ${wrong ? 'border-danger!' : ''}`}
                value={answers[i]}
                onChange={(e) => change(i, e.target.value)}
                onKeyDown={(e) => next(e, i)}
                maxLength={MAX_ANSWER}
                placeholder={`${view.letter} …`}
                aria-invalid={wrong}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="words"
                spellCheck={false}
                enterKeyHint="next"
              />
            </label>
          );
        })}
      </div>
      <div className="sticky bottom-0 mt-2 bg-bg py-2">
        <button className="btn btn-primary w-full text-lg" disabled={!full}>{t('Stopp!')}</button>
      </div>
      {!full && <p className="text-center text-sm text-muted">{t('„Stopp!“ geht, sobald alle Felder ausgefüllt sind.')}</p>}
    </form>
  );
}

const notes: Record<Entry['status'], string> = { ok: '', empty: 'keine Antwort', letter: 'falscher Buchstabe', country: 'kein Land', unknown: 'unbekanntes Wort', rejected: 'abgelehnt' };

function Answers({ view, you, review, name, sendMove, locked }: Props & { review: Entry[][]; name(id: string): string; locked?: boolean }) {
  const playing = !!you && view.order.includes(you);
  const ready = !!you && view.ready.includes(you);
  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2 short:grid-cols-2">
        {review.map((entries, category) => (
          <section key={category}>
            <h2 className="mb-1 text-base">{t(view.categories[category]!)}</h2>
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {entries.map((e) => {
                const mine = !!you && e.against.includes(you);
                // Ohne die eigene Stimme: Zählt die Antwort laut Prüfung?
                const flipped = e.against.length > e.voters.length / 2;
                const known = e.status === 'rejected' || (e.status === 'ok' && !flipped);
                const counts = known !== mine;
                const votable = playing && !locked && e.voters.includes(you);
                return (
                  <li key={e.playerId} className="flex min-h-12 items-center gap-2 px-3 py-1">
                    <span className="min-w-0 flex-1">
                      <span className={`block [overflow-wrap:anywhere] ${e.status === 'ok' ? 'font-semibold' : 'text-muted'} ${e.status === 'ok' || e.status === 'empty' ? '' : 'line-through'}`}>
                        {e.text || '–'}
                      </span>
                      <span className="block text-sm text-muted">
                        {[name(e.playerId), notes[e.status] && t(notes[e.status]), known && e.status === 'ok' && e.against.length > 0 && t('{n}× angezweifelt', { n: e.against.length }), !known && e.against.length > 0 && t('{n}× bestätigt', { n: e.against.length })].filter(Boolean).join(', ')}
                      </span>
                    </span>
                    {votable && (
                      <button
                        type="button"
                        aria-pressed={mine}
                        aria-label={t(counts ? '{answer} ablehnen' : '{answer} bestätigen', { answer: e.text })}
                        className={`min-h-11 rounded-lg border px-2.5 text-sm font-semibold ${mine ? 'border-accent text-accent' : 'border-line text-muted'}`}
                        onClick={() => sendMove({ type: 'vote', round: view.round, playerId: e.playerId, category, against: !mine })}
                      >
                        {t(counts ? 'Zählt nicht' : 'Zählt doch')}
                      </button>
                    )}
                    <span className="font-display w-7 text-right text-lg font-bold tabular-nums">{e.points}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {!locked && (
        <>
          <p className="mt-4 text-center text-sm text-muted">
            {t('Punkte bisher: {list}', { list: [...view.order].sort((a, b) => view.totals[b]! - view.totals[a]!).map((id) => `${name(id)} ${view.totals[id]}`).join(', ') })}
          </p>
          {playing && (
            <div className="sticky bottom-0 bg-bg py-2">
              <button type="button" className="btn btn-primary w-full text-lg" disabled={ready} onClick={() => sendMove({ type: 'ready', round: view.round })}>
                {ready ? t('Warte auf die anderen ({n}/{total})', { n: view.ready.length, total: view.order.length }) : t(view.round < view.rounds ? 'Nächste Runde' : 'Zum Ergebnis')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
