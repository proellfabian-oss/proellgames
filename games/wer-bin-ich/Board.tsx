import type { GameBoardProps } from '@spiele/game-sdk';
import { useSeconds } from '@spiele/game-sdk/easel';
import { getLang, LANGUAGES, t } from '@spiele/game-sdk/i18n';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import './board.css';
import { QUESTIONS, type Triple } from './figures.ts';
import { ASK_MS, MAX_ASK, MAX_NAME, MAX_QUESTION, type Move, type Note, ROUNDS, type View, type Vote, VOTE_MS, WRITE_MS } from './logic.ts';

type Props = GameBoardProps<View, Move>;
const mineOf = (words: Triple) => words[Object.keys(LANGUAGES).indexOf(getLang())] ?? words[0];
const ANSWER: Record<Vote, { icon: string; name: string }> = { ja: { icon: '✓', name: 'Ja' }, nein: { icon: '✕', name: 'Nein' }, egal: { icon: '?', name: 'Unklar' } };
const said = (q: { i: number | null; text: string | null }) => (q.i !== null ? t(QUESTIONS[q.i]!.text) : (q.text ?? t('Laut gefragt')));

export default function Board({ view, players, you, result, sendMove, serverNow, playSound }: Props) {
  const name = (id: string) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? '?'));
  const { phase, step, asker } = view;
  const playing = !result && !!you && view.order.includes(you);
  const asking = playing && you === asker && phase === 'ask';
  const left = useSeconds(view.until, serverNow);
  const total = { write: WRITE_MS, ask: ASK_MS, vote: VOTE_MS, over: 1 }[phase] / 1000;
  const writeFor = playing ? view.writeFor : null;

  const solved = Object.keys(view.solved).length;
  const heard = useRef(solved);
  useEffect(() => {
    if (solved > heard.current) playSound('coin');
    heard.current = solved;
  }, [solved, playSound]);
  useEffect(() => {
    if (asking) playSound('turn');
  }, [asking, playSound]);

  return (
    <div className="wb">
      <div>
        {!result && (
          <>
            <div className="flex min-h-8 items-baseline justify-between gap-3">
              <strong className="font-display text-lg">{phase === 'write' ? t('Zettel schreiben') : t('Runde {n} von {total}', { n: view.round, total: ROUNDS })}</strong>
              <b role="timer" aria-label={t('Noch {n} Sekunden', { n: left })} className="flex-none font-display text-lg tabular-nums">{left}</b>
            </div>
            <div className="wb-time" data-late={left <= 10}><i style={{ width: `${Math.min(100, (left / total) * 100)}%` }} /></div>
          </>
        )}

        <div className="wb-stage">
          {phase === 'write' && (writeFor ? (
            <>
              <p className="text-lg font-semibold">{t('Wer soll {name} sein?', { name: name(writeFor) })}</p>
              <p className="text-sm text-muted">{t('Nimm jemanden, den alle kennen.')}</p>
              <TextForm label={t('Figur, Person oder Tier')} button={t('Aufkleben')} max={MAX_NAME} onSend={(text) => sendMove({ type: 'write', text })} />
              <button type="button" className="btn w-full" onClick={() => sendMove({ type: 'write', text: '' })}>{t('Vorschlag')}</button>
            </>
          ) : <p>{t('Gleich geht es los. {n} von {total} Zetteln kleben schon.', { n: view.ready.length, total: view.order.length })}</p>)}

          {(phase === 'ask' || phase === 'vote') && view.last && view.asked === 0 && phase === 'ask' && <Last last={view.last} name={name} you={you} />}
          {phase === 'ask' && (asking ? <Ask key={step} view={view} notes={view.notes[you!]!} sendMove={sendMove} alone={players.every((p) => p.id === you || p.bot || !view.order.includes(p.id))} /> : <p className="font-semibold">{t('{name} überlegt sich eine Frage …', { name: name(asker) })}</p>)}

          {phase === 'vote' && view.question && (
            <>
              <p className="text-sm text-muted">{asker === you ? t('Du fragst:') : t('{name} fragt:', { name: name(asker) })}</p>
              <p className="wb-question">{said(view.question)}</p>
              {asker !== you && view.figures[asker] && <p className="wb-hint">{t('Auf dem Zettel steht: {figur}', { figur: mineOf(view.figures[asker]) })}</p>}
              {playing && asker !== you ? (
                <div className="grid w-full grid-cols-3 gap-2" role="group" aria-label={t('Deine Antwort')}>
                  {(['ja', 'nein', 'egal'] as const).map((vote) => (
                    <button key={vote} type="button" className={`btn wb-vote wb-${vote}`} aria-pressed={view.votes[you!] === vote} onClick={() => sendMove({ type: 'vote', step, vote })}>{vote === 'egal' ? t('Weiß nicht') : t(ANSWER[vote].name)}</button>
                  ))}
                </div>
              ) : <p>{t('{n} von {total} haben geantwortet.', { n: Object.keys(view.votes).length, total: view.order.length - 1 })}</p>}
            </>
          )}
          {phase === 'over' && <p className="text-lg font-semibold">{t('Das wart ihr:')}</p>}
        </div>
      </div>

      <div>
        <ul className="wb-notes" aria-label={t('Zettel')}>
          {view.order.map((id, i) => {
            const figure = view.figures[id];
            const round = view.solved[id];
            const ready = view.ready.includes(id);
            return (
              <li key={id} data-active={!result && phase !== 'write' && id === asker}>
                <span className="wb-name">{name(id)}</span>
                <span key={figure?.[0] ?? String(ready)} className={`wb-paper wb-p${i % 5}`} data-blank={!ready} data-secret={!figure}>{figure ? mineOf(figure) : ready ? '?' : ' '}</span>
                {round && <span className="wb-solved">✓ {t('Runde {n}', { n: round })}</span>}
                {phase === 'vote' && id !== asker && view.votes[id] && <span className={`wb-badge wb-${view.votes[id]}`} role="img" aria-label={t(ANSWER[view.votes[id]].name)}>{ANSWER[view.votes[id]].icon}</span>}
              </li>
            );
          })}
        </ul>
        {playing && phase !== 'write' && view.notes[you!]!.length > 0 && (
          <section className="mt-3">
            <h3 className="mb-1 text-base">{t('Das weißt du über dich')}</h3>
            <ul className="wb-facts">{view.notes[you!]!.map((n, i) => ({ n, i })).reverse().map(({ n, i }) => <Fact key={i} note={n} />)}</ul>
          </section>
        )}
      </div>
    </div>
  );
}

function Fact({ note }: { note: Note }) {
  return (
    <li>
      <span className={`wb-mark wb-${note.answer}`} role="img" aria-label={t(ANSWER[note.answer].name)}>{ANSWER[note.answer].icon}</span>
      <span>{note.kind === 'guess' ? t('Bin ich {figur}?', { figur: note.text! }) : said(note)}</span>
    </li>
  );
}

/** Was im vorigen Zug passiert ist, damit niemand die Antwort verpasst */
function Last({ last, name, you }: { last: NonNullable<View['last']>; name(id: string): string; you: string | null }) {
  const { by, note } = last;
  const text = note.kind === 'ask' ? said(note) : t('Bin ich {figur}?', { figur: note.text! });
  return (
    <p className="wb-last" aria-live="polite">
      {note.kind === 'guess' && note.answer === 'ja'
        ? <strong>🎉 {by === you ? t('Richtig! Du hast dich erkannt.') : t('{name} hat sich erkannt!', { name: name(by) })}</strong>
        : <><b>{name(by)}:</b> {text} <strong className={`wb-tag wb-${note.answer}`}>{t(ANSWER[note.answer].name)}</strong></>}
    </p>
  );
}

function Ask({ view, notes, sendMove, alone }: { view: View; notes: Note[]; sendMove(move: Move): void; alone: boolean }) {
  const [mode, setMode] = useState<'ask' | 'guess'>('ask');
  const { step } = view;
  const latest = view.asked > 0 ? notes.at(-1) : undefined;
  const open = QUESTIONS.map((q, i) => ({ ...q, i })).filter(({ i }) => !notes.some((n) => n.i === i));
  return (
    <>
      <p className="text-lg font-semibold">{latest ? `${t(ANSWER[latest.answer].name)}! ${t('Frag weiter ({n} von {total}).', { n: view.asked + 1, total: MAX_ASK })}` : t('Du bist dran.')}</p>
      <div className="grid w-full grid-cols-2 gap-2">
        <button type="button" className={`btn ${mode === 'ask' ? 'btn-primary' : ''}`} aria-pressed={mode === 'ask'} onClick={() => setMode('ask')}>{t('Fragen')}</button>
        <button type="button" className={`btn ${mode === 'guess' ? 'btn-primary' : ''}`} aria-pressed={mode === 'guess'} onClick={() => setMode('guess')}>{t('Ich weiß es!')}</button>
      </div>
      {mode === 'guess' ? <TextForm label={t('Wer bist du?')} button={t('Raten')} max={MAX_NAME} onSend={(text) => sendMove({ type: 'guess', step, text })} /> : (
        <>
          {!alone && <TextForm label={t('Bin ich …?')} button={t('Fragen')} max={MAX_QUESTION} onSend={(text) => sendMove({ type: 'ask', step, text })} />}
          <div className="wb-list" role="group" aria-label={t('Fertige Fragen')}>
            {open.map((q) => <button key={q.tag} type="button" onClick={() => sendMove({ type: 'ask', step, i: q.i })}>{t(q.text)}</button>)}
          </div>
          <div className="flex w-full gap-2">
            {!alone && <button type="button" className="btn flex-1" onClick={() => sendMove({ type: 'ask', step })}>{t('Laut gefragt')}</button>}
            <button type="button" className="btn flex-1" onClick={() => sendMove({ type: 'pass', step })}>{t('Zug beenden')}</button>
          </div>
        </>
      )}
    </>
  );
}

function TextForm({ label, button, max, onSend }: { label: string; button: string; max: number; onSend(text: string): void }) {
  const [text, setText] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (text.trim()) onSend(text);
  }
  return (
    <form className="flex w-full gap-2" onSubmit={submit}>
      <input className="field min-w-0" value={text} onChange={(e) => setText(e.target.value)} maxLength={max} placeholder={label} aria-label={label} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="send" />
      <button className="btn btn-primary flex-none">{button}</button>
    </form>
  );
}
