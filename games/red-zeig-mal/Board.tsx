import type { GameBoardProps } from '@spiele/game-sdk';
import { Easel, Picture, useSeconds } from '@spiele/game-sdk/easel';
import { getLang, LANGUAGES, t } from '@spiele/game-sdk/i18n';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import './board.css';
import { EMOJIS, type Triple } from './cards.ts';
import { Icon } from './Icon.tsx';
import { MAX_TEXT, type Mode, type Move, MODES, PICK_MS, PLAY_MS, READY_MS, RECAP_MS, STEPS, type Team, type View } from './logic.ts';
import { fieldMode, GOAL, isOpen } from './track.ts';
import { Star, Track } from './Track.tsx';

type Props = GameBoardProps<View, Move>;
const mineOf = (words: Triple) => words[Object.keys(LANGUAGES).indexOf(getLang())] ?? words[0];
const MODE: Record<Mode, { name: string; how: string }> = {
  talk: { name: 'Reden', how: 'Erklär es laut oder schreib es.' },
  mime: { name: 'Zeigen', how: 'Spiel es ohne Worte vor oder nimm Emojis.' },
  draw: { name: 'Malen', how: 'Zeichne es, ohne Buchstaben und Zahlen.' },
};
const TEAMS = ['Team Rot', 'Team Blau'];
const LEVEL = { 3: 'leicht', 4: 'mittel', 5: 'schwer' };

export default function Board(props: Props) {
  const { view, players, you, result, sendMove, serverNow, playSound } = props;
  const name = (id: string) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? '?'));
  const { phase, turn, mode } = view;
  const acting = !result && you === view.actor;
  const guessing = !result && !!you && view.guessers.includes(you);
  const team = view.team[view.actor]!;
  const left = useSeconds(view.until, serverNow);
  const total = { pick: PICK_MS, ready: READY_MS, play: PLAY_MS, recap: RECAP_MS, over: 1 }[phase] / 1000;

  const points = view.pos[0] + view.pos[1];
  const heard = useRef(points);
  useEffect(() => {
    if (points > heard.current) playSound('coin');
    heard.current = points;
  }, [points, playSound]);
  useEffect(() => {
    if (phase === 'pick' && acting) playSound('turn');
  }, [phase, view.round, acting, playSound]);

  // Beim Aussuchen und Auflösen steht das Brett im Mittelpunkt. Während der Aufgabe zeigen die Teamkarten den Stand, auf großen Schirmen auch das Brett.
  const track = <><Track key={phase === 'recap' ? 'recap' : 'still'} pos={view.pos} moved={phase === 'recap' ? view.last : null} next={phase === 'pick' && !result ? team : null} names={TEAMS} onStep={() => playSound('step')} /><Legend /></>;
  const task = <span className={`rz-chip rz-on-${mode}`}><Icon mode={mode} /> {t(MODE[mode].name)}</span>;

  return (
    <div className="zr rz" data-drawing={acting && phase === 'play' && mode === 'draw'}>
      <div>
        <div className="flex min-h-8 items-baseline justify-between gap-3 short:min-h-0">
          {phase === 'play' && !result ? (
            view.word
              ? <strong className="zr-word">{acting ? mineOf(view.word) : t('Psst! {word}', { word: mineOf(view.word) })}</strong>
              : <strong className="zr-word zr-hint" aria-label={t('Gesuchter Begriff: {hint}', { hint: mineOf(view.hint!) })}>{mineOf(view.hint!)}</strong>
          ) : <strong className="zr-word">{phase === 'ready' && view.word ? (acting ? mineOf(view.word) : t('Psst! {word}', { word: mineOf(view.word) })) : !result && t(phase === 'recap' ? 'Auflösung' : '{team} ist am Zug', { team: t(TEAMS[team]!) })}</strong>}
          {!result && <b role="timer" aria-label={t('Noch {n} Sekunden', { n: left })} className="flex-none font-display text-lg tabular-nums">{left}</b>}
        </div>
        {!result && <div className="zr-time" data-late={phase === 'play' && left <= 10}><i style={{ width: `${Math.min(100, (left / total) * 100)}%` }} /></div>}

        {phase === 'play' && mode === 'draw' ? (
          acting ? <Easel key={turn} turn={turn} strokes={view.strokes} sendMove={sendMove} /> : <div className="zr-paper"><Picture key={turn} strokes={view.strokes} /></div>
        ) : phase === 'play' ? (
          <div className="rz-stage" data-small={acting && mode === 'mime'}>
            {view.clues.length === 0 && <p className="rz-idle"><span><Icon mode={mode} /></span>{acting ? t(MODE[mode].how) : mode === 'talk' ? t('Hör zu oder lies hier mit.') : t('Schau genau hin!')}</p>}
            {mode === 'mime'
              ? <p className="rz-emojis" aria-live="polite">{view.clues.map((c, i) => <span key={i}>{c}</span>)}</p>
              : <ul className="rz-said" aria-live="polite">{view.clues.map((c, i) => ({ c, i })).reverse().map(({ c, i }) => <li key={i}>{c}</li>)}</ul>}
          </div>
        ) : (
            !result && (
              <div className="rz-stage rz-pick" aria-live="polite">
                {phase === 'pick' || phase === 'ready' ? (
                  <>
                    <p className="flex flex-wrap items-center justify-center gap-2 font-semibold">{acting ? t('Du bist dran') : t('{name} ist dran', { name: name(view.actor) })} {task}{view.open && <span className="rz-chip rz-all"><svg viewBox="-6 -6 12 12" width="1em" height="1em" aria-hidden="true"><Star /></svg> {t('Alle raten')}</span>}</p>
                    {phase === 'ready' ? (acting ? (
                      <>
                        <p className="text-sm text-muted">{t('Sieh dir deinen Begriff in Ruhe an.')} {t(MODE[mode].how)}</p>
                        <button type="button" className="btn btn-primary w-full" onClick={() => sendMove({ type: 'go', turn })}>{t('Los geht’s')}</button>
                      </>
                    ) : <p className="text-sm">{t('{name} sieht sich den Begriff an …', { name: name(view.actor) })}</p>) : acting ? (
                      <>
                        <p className="rz-ask text-sm text-muted">{t('Wie weit wollt ihr ziehen?')}</p>
                        <div className="grid w-full grid-cols-3 gap-2">
                          {STEPS.map((n) => <StepButton key={n} n={n} field={view.pos[team] + n} onPick={() => sendMove({ type: 'pick', turn, steps: n })} />)}
                        </div>
                      </>
                    ) : null}
                    {!acting && <p className="text-sm">{guessing ? t('Du rätst gleich mit. Mach dich bereit!') : t('{team} rät gleich.', { team: t(TEAMS[team]!) })}</p>}
                  </>
                ) : view.last && (
                  <>
                    <p>{t('Gesucht war:')} <strong className="text-lg">{mineOf(view.last.word)}</strong></p>
                    <p className="font-semibold">{view.last.team === null ? t('Nicht erraten, die Figur bleibt stehen.') : t('{team} zieht {n} Felder.', { team: t(TEAMS[view.last.team]!), n: view.last.steps })}</p>
                    {view.mayContinue && <button type="button" className="btn btn-primary w-full" onClick={() => sendMove({ type: 'next', turn })}>{t('Weiter')}</button>}
                  </>
                )}
              </div>
            )
        )}
        {acting && phase === 'play' && mode === 'mime' && (
          <div className="rz-picker" role="group" aria-label={t('Emojis')}>
            {EMOJIS.map((e, i) => <button key={e} type="button" onClick={() => sendMove({ type: 'emoji', turn, i })}>{e}</button>)}
          </div>
        )}
      </div>

      <div>
        {phase !== 'play' && track}
        {phase === 'play' && !result && (acting ? (
          <>
            {mode === 'talk' && <TextForm key={turn} label={t('Erklärung schreiben')} button={t('Senden')} onSend={(text) => sendMove({ type: 'say', turn, text })} />}
            <div className="mt-2 flex gap-2" role="group" aria-label={view.open ? t('Fertig! Wer hat es erraten?') : undefined}>
              {mode === 'mime' && view.clues.length > 0 && <button type="button" className="btn flex-none" aria-label={t('Rückgängig')} onClick={() => sendMove({ type: 'undo', turn })}><span aria-hidden="true">↩️</span></button>}
              <button type="button" className="btn rz-slim flex-none" onClick={() => sendMove({ type: 'fail', turn })}>{t('Aufgeben')}</button>
              {view.aloud.map((n: Team) => <button key={n} type="button" className={`btn btn-primary rz-slim flex-1 ${view.open ? `rz-won rz-t${n}` : ''}`} aria-label={view.open ? t('Erraten: {team}', { team: t(TEAMS[n]!) }) : undefined} onClick={() => sendMove({ type: 'got', turn, team: n })}>✓ {view.open ? t(TEAMS[n]!) : t('Fertig, erraten!')}</button>)}
            </div>
          </>
        ) : guessing ? <TextForm key={turn} label={t('Was ist gemeint?')} button={t('Raten')} onSend={(text) => sendMove({ type: 'guess', turn, text })} />
          : <p className="mt-2 text-center text-sm">{t('{team} rät. Verrate nichts!', { team: t(TEAMS[team]!) })}</p>)}

        <Crews view={view} name={name} over={!!result} />

        {phase === 'play' && (
          <ul className="zr-log" aria-live="polite">
            {view.guesses.map((g, i) => ({ ...g, i })).reverse().map((g) => (
              <li key={`${g.turn}-${g.by}-${g.text}-${g.i}`} data-right={g.right} data-near={g.near}><b>{name(g.by)}:</b> {g.text}{g.near && <em> · {t('Knapp daneben!')}</em>}</li>
            ))}
          </ul>
        )}
        {phase === 'play' && <div className="rz-below">{track}</div>}
      </div>
    </div>
  );
}

/** Zeigt gleich mit, auf welcher Aufgabe man mit diesen Schritten landen würde. */
function StepButton({ n, field, onPick }: { n: (typeof STEPS)[number]; field: number; onPick(): void }) {
  const goal = field >= GOAL;
  const next = fieldMode(field);
  return (
    <button type="button" className="btn btn-primary rz-steps" aria-label={t('{stufe}, {n} Schritte', { stufe: t(LEVEL[n]), n })} title={goal ? t('Danach: Ziel') : t('Danach: {aufgabe}', { aufgabe: t(MODE[next].name) })} onClick={onPick}>
      <b>{n}</b><small>{t(LEVEL[n])}</small>
      <span className={`rz-then ${goal ? 'rz-finish' : `rz-on-${next}`}`} aria-hidden="true">{goal ? '🏁' : <Icon mode={next} />}{isOpen(field) && <svg viewBox="-6 -6 12 12" width="1em" height="1em"><Star /></svg>}</span>
    </button>
  );
}

function Legend() {
  return (
    <ul className="rz-legend">
      {MODES.map((m) => <li key={m}><i className={`rz-on-${m}`}><Icon mode={m} /></i>{t(MODE[m].name)}</li>)}
      <li><svg viewBox="-6 -6 12 12" width="1.2em" height="1.2em" aria-hidden="true"><Star /></svg>{t('Alle raten')}</li>
    </ul>
  );
}

function Crews({ view, name, over }: { view: View; name(id: string): string; over: boolean }) {
  return (
    <div className="rz-race">
      {([0, 1] as const).map((team) => (
        <div key={team} className={`rz-team rz-t${team}`} data-active={!over && view.team[view.actor] === team}>
          <p className="flex flex-wrap items-baseline justify-between gap-x-2"><b>{t(TEAMS[team]!)}</b><small className="flex-none tabular-nums">{view.pos[team] >= GOAL ? t('Im Ziel!') : t('noch {n}', { n: GOAL - view.pos[team] })}</small></p>
          <div className="rz-bar"><i style={{ width: `${(view.pos[team] / GOAL) * 100}%` }} /></div>
          <p className="text-sm leading-tight">{view.order.filter((id) => view.team[id] === team).map((id, i) => (
            <span key={id}>{i > 0 && ', '}{!over && id === view.actor ? <strong>{name(id)}</strong> : name(id)}</span>
          ))}</p>
        </div>
      ))}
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
