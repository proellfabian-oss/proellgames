import type { GameBoardProps } from '@spiele/game-sdk';
import { Easel, Picture, useSeconds } from '@spiele/game-sdk/easel';
import { getLang, LANGUAGES, t } from '@spiele/game-sdk/i18n';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import './board.css';
import { EMOJIS, type Triple } from './cards.ts';
import { MAX_TEXT, type Mode, type Move, PICK_MS, PLAY_MS, RECAP_MS, type View } from './logic.ts';

type Props = GameBoardProps<View, Move>;
const mineOf = (words: Triple) => words[Object.keys(LANGUAGES).indexOf(getLang())] ?? words[0];
const MODE: Record<Mode, { icon: string; name: string; how: string }> = {
  talk: { icon: '💬', name: 'Reden', how: 'Erklär es laut oder schreib es.' },
  mime: { icon: '🎭', name: 'Zeigen', how: 'Spiel es ohne Worte vor oder nimm Emojis.' },
  draw: { icon: '✏️', name: 'Malen', how: 'Zeichne es, ohne Buchstaben und Zahlen.' },
};
const TEAMS = ['Team Rot', 'Team Blau'];

export default function Board(props: Props) {
  const { view, players, you, result, sendMove, serverNow, playSound } = props;
  const name = (id: string) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? '?'));
  const { phase, turn, mode } = view;
  const acting = !result && you === view.actor;
  const guessing = !result && !!you && view.guessers.includes(you);
  const team = view.team[view.actor]!;
  const left = useSeconds(view.until, serverNow);
  const total = { pick: PICK_MS, play: PLAY_MS, recap: RECAP_MS, over: 1 }[phase] / 1000;
  const right = view.done.filter((d) => d.right).length;

  const points = view.scores[0] + view.scores[1];
  const heard = useRef(points);
  useEffect(() => {
    if (points > heard.current) playSound('coin');
    heard.current = points;
  }, [points, playSound]);
  useEffect(() => {
    if (phase === 'pick' && acting) playSound('turn');
  }, [phase, view.round, acting, playSound]);

  return (
    <div className="zr rz" data-drawing={acting && phase === 'play' && mode === 'draw'}>
      <div>
        <div className="flex min-h-8 items-baseline justify-between gap-3 short:min-h-0">
          {phase === 'play' && !result ? (
            view.word
              ? <strong className="zr-word">{acting ? mineOf(view.word) : t('Psst! {word}', { word: mineOf(view.word) })}</strong>
              : <strong className="zr-word zr-hint" aria-label={t('Gesuchter Begriff: {hint}', { hint: mineOf(view.hint!) })}>{mineOf(view.hint!)}</strong>
          ) : <strong className="zr-word">{!result && t('Runde {n} von {total}', { n: view.round, total: view.rounds })}</strong>}
          {!result && <b role="timer" aria-label={t('Noch {n} Sekunden', { n: left })} className="flex-none font-display text-lg tabular-nums">{left}</b>}
        </div>
        {!result && <div className="zr-time" data-late={phase === 'play' && left <= 10}><i style={{ width: `${Math.min(100, (left / total) * 100)}%` }} /></div>}

        {phase === 'play' && mode === 'draw' ? (
          acting ? <Easel key={turn} turn={turn} strokes={view.strokes} sendMove={sendMove} /> : <div className="zr-paper"><Picture key={turn} strokes={view.strokes} /></div>
        ) : phase === 'play' ? (
          <div className="rz-stage" data-small={acting && mode === 'mime'}>
            {view.clues.length === 0 && <p className="rz-idle"><span aria-hidden="true">{MODE[mode!].icon}</span>{acting ? t(MODE[mode!].how) : mode === 'talk' ? t('Hör zu oder lies hier mit.') : t('Schau genau hin!')}</p>}
            {mode === 'mime'
              ? <p className="rz-emojis" aria-live="polite">{view.clues.map((c, i) => <span key={i}>{c}</span>)}</p>
              : <ul className="rz-said" aria-live="polite">{view.clues.map((c, i) => ({ c, i })).reverse().map(({ c, i }) => <li key={i}>{c}</li>)}</ul>}
          </div>
        ) : phase === 'pick' ? (
          <div className="rz-stage rz-pick">
            <p className="text-lg font-semibold">{acting ? t('Du bist dran! Was machst du?') : t('{name} sucht eine Aufgabe aus …', { name: name(view.actor) })}</p>
            {view.modes ? view.modes.map((m) => (
              <button key={m} type="button" className="btn btn-primary rz-mode" onClick={() => sendMove({ type: 'pick', turn, mode: m })}><span aria-hidden="true">{MODE[m].icon}</span>{t(MODE[m].name)}</button>
            )) : <p>{guessing ? t('Dein Team rät gleich. Mach dich bereit!') : t('{team} rät gleich.', { team: t(TEAMS[team]!) })}</p>}
          </div>
        ) : (
          <div className="rz-stage rz-recap">
            {phase === 'recap' && <p className="text-lg font-semibold">{t('{team} schafft {n} Begriffe.', { team: t(TEAMS[team]!), n: right })}</p>}
            <ul>{view.done.map((d, i) => <li key={i} data-right={d.right} style={{ animationDelay: `${i * 70}ms` }}><span role="img" aria-label={d.right ? t('erraten') : t('nicht erraten')}>{d.right ? '✅' : '✖️'}</span>{mineOf(d.word)}</li>)}</ul>
          </div>
        )}
        {acting && phase === 'play' && mode === 'mime' && (
          <div className="rz-picker" role="group" aria-label={t('Emojis')}>
            {EMOJIS.map((e, i) => <button key={e} type="button" onClick={() => sendMove({ type: 'emoji', turn, i })}>{e}</button>)}
          </div>
        )}
      </div>

      <div>
        {phase === 'play' && !result && (acting ? (
          <>
            {mode === 'talk' && <TextForm key={turn} label={t('Erklärung schreiben')} button={t('Senden')} onSend={(text) => sendMove({ type: 'say', turn, text })} />}
            <div className="mt-2 flex gap-2">
              {mode === 'mime' && view.clues.length > 0 && <button type="button" className="btn flex-none" aria-label={t('Rückgängig')} onClick={() => sendMove({ type: 'undo', turn })}><span aria-hidden="true">↩️</span></button>}
              <button type="button" className="btn flex-1" disabled={view.skips === 0} onClick={() => sendMove({ type: 'skip', turn })}>{t('Weiter ({n})', { n: view.skips })}</button>
              {view.aloud && <button type="button" className="btn btn-primary flex-1" onClick={() => sendMove({ type: 'got', turn })}>{t('Erraten!')}</button>}
            </div>
          </>
        ) : guessing ? <TextForm key={turn} label={t('Was ist gemeint?')} button={t('Raten')} onSend={(text) => sendMove({ type: 'guess', turn, text })} />
          : <p className="mt-2 text-center text-sm">{t('{team} rät. Verrate nichts!', { team: t(TEAMS[team]!) })}</p>)}

        <Race view={view} name={name} over={!!result} />

        {phase !== 'over' && (
          <ul className="zr-log" aria-live="polite">
            {view.guesses.map((g, i) => ({ ...g, i })).reverse().map((g) => (
              <li key={`${g.turn}-${g.by}-${g.text}-${g.i}`} data-right={g.right} data-near={g.near}><b>{name(g.by)}:</b> {g.text}{g.near && <em> · {t('Knapp daneben!')}</em>}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Zwei Gondeln fahren zum Gipfel. Wer vorne liegt, ist weiter oben. */
function Race({ view, name, over }: { view: View; name(id: string): string; over: boolean }) {
  const goal = Math.max(12, ...view.scores.map((s) => s + 3));
  return (
    <div className="rz-race">
      {([0, 1] as const).map((team) => {
        const active = !over && view.team[view.actor] === team;
        return (
          <div key={team} className={`rz-team rz-t${team}`} data-active={active}>
            <div className="flex items-baseline justify-between gap-2">
              <b>{t(TEAMS[team]!)}</b>
              <b key={view.scores[team]} className="rz-score font-display">{view.scores[team]}</b>
            </div>
            <div className="rz-rope" aria-hidden="true"><i /><span style={{ left: `${(view.scores[team] / goal) * 88}%`, bottom: `${(view.scores[team] / goal) * 58}%` }}>🚠</span><em>⛰️</em></div>
            <p className="text-sm leading-tight">{view.order.filter((id) => view.team[id] === team).map((id, i) => (
              <span key={id}>{i > 0 && ', '}{!over && id === view.actor ? <strong>{name(id)}{view.mode && ` ${MODE[view.mode].icon}`}</strong> : name(id)}</span>
            ))}</p>
          </div>
        );
      })}
    </div>
  );
}

function TextForm({ label, button, onSend }: { label: string; button: string; onSend(text: string): void }) {
  const [text, setText] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text);
    setText('');
  }
  return (
    <form className="mt-2 flex gap-2" onSubmit={submit}>
      <input className="field" value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_TEXT} placeholder={label} aria-label={label} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="send" />
      <button className="btn btn-primary flex-none">{button}</button>
    </form>
  );
}
