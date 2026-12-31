import type { GameBoardProps } from '@spiele/game-sdk';
import { Easel, Picture, useSeconds } from '@spiele/game-sdk/easel';
import { getLang, LANGUAGES, t } from '@spiele/game-sdk/i18n';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import type { Move, View } from './logic.ts';

type Props = GameBoardProps<View, Move>;
const mineOf = (words: [string, string, string]) => words[Object.keys(LANGUAGES).indexOf(getLang())] ?? words[0];

export default function Board(props: Props) {
  const { view, players, you, result, sendMove, serverNow, playSound } = props;
  const name = (id: string) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? '?'));
  const drawing = !result && you === view.drawer;
  const playing = !!you && view.order.includes(you);
  const left = useSeconds(view.until, serverNow);
  const total = { choose: 15, draw: 80, reveal: 6, over: 1 }[view.phase];

  const solved = useRef(view.solved.length);
  useEffect(() => {
    if (view.solved.length > solved.current) playSound('coin');
    solved.current = view.solved.length;
  }, [view.solved.length, playSound]);
  useEffect(() => {
    if (view.phase === 'choose' && drawing) playSound('turn');
  }, [view.phase, view.turn, drawing, playSound]);

  const title = view.phase === 'choose' || result ? '' : view.phase === 'reveal'
    ? t('Es war: {word}', { word: mineOf(view.word!) })
    : drawing ? t('Zeichne: {word}', { word: mineOf(view.word!) }) : view.word ? mineOf(view.word) : null;

  return (
    <div className="zr" data-drawing={drawing && view.phase === 'draw'}>
      <div>
        <div className="flex min-h-8 items-baseline justify-between gap-3 short:min-h-0">
          {title === null ? (
            <strong className="zr-word zr-hint" aria-label={t('Gesuchter Begriff: {hint}', { hint: mineOf(view.hint!) })}>{mineOf(view.hint!)}</strong>
          ) : <strong className="zr-word">{title || (result ? '' : t('Bild {n} von {total}', { n: view.turn, total: view.turns }))}</strong>}
          {!result && <span className="flex-none text-sm text-muted">{view.phase === 'choose' ? '' : `${view.turn}/${view.turns} · `}<b role="timer" aria-label={t('Noch {n} Sekunden', { n: left })} className="font-display text-lg tabular-nums text-text">{left}</b></span>}
        </div>
        {!result && <div className="zr-time" data-late={view.phase === 'draw' && left <= 10}><i style={{ width: `${Math.min(100, (left / total) * 100)}%` }} /></div>}
        {drawing && view.phase === 'draw' ? <Easel key={view.turn} turn={view.turn} strokes={view.strokes} sendMove={sendMove} /> : (
          <div className="zr-paper">
            <Picture key={view.turn} strokes={view.strokes} />
            {view.phase === 'choose' && !result && (
              <div className="zr-over">
                {view.choices ? (
                  <>
                    <p className="text-lg font-semibold">{t('Was möchtest du zeichnen?')}</p>
                    {view.choices.map((w, i) => <button key={w[0]} type="button" className="btn btn-primary w-56 max-w-full" onClick={() => sendMove({ type: 'choose', turn: view.turn, word: i })}>{mineOf(w)}</button>)}
                  </>
                ) : <p className="text-lg font-semibold">{t('{name} sucht einen Begriff aus …', { name: name(view.drawer) })}</p>}
              </div>
            )}
          </div>
        )}
      </div>

      <div>
        {!drawing && view.phase === 'draw' && playing && !result && (
          view.solved.includes(you) ? <p className="mt-2 text-center font-semibold">{t('Richtig! Warte auf die anderen.')}</p> : <GuessForm key={view.turn} view={view} sendMove={sendMove} />
        )}
        {view.phase === 'reveal' && view.solved.length === 0 && <p className="mt-2 text-center">{t('Niemand hat es erraten.')}</p>}
        {view.phase === 'reveal' && !!you && !drawing && !!view.gained[you] && <p className="mt-2 text-center font-semibold">{t('Richtig! Du bekommst {n} Punkte.', { n: view.gained[you] })}</p>}
        <ul className="zr-log" aria-live="polite">
          {view.guesses.map((g, i) => ({ ...g, i })).reverse().map((g) => (
            <li key={`${view.turn}-${g.i}`} data-right={g.right} data-near={g.near}>
              {g.right ? (g.by === you ? t('Du hast es erraten!') : t('{name} hat es erraten!', { name: name(g.by) })) : <><b>{name(g.by)}:</b> {g.text}{g.near && <em> · {t('Knapp daneben!')}</em>}</>}
            </li>
          ))}
        </ul>
        {view.phase === 'draw' && view.guesses.length === 0 && <p className="text-center text-sm text-muted">{t('Tipps erscheinen hier.')}</p>}
        {!result && (
          <ul className="mt-2 flex flex-wrap justify-center gap-1.5">
            {[...view.order].sort((a, b) => view.totals[b]! - view.totals[a]!).map((id) => (
              <li key={id} aria-current={id === view.drawer || undefined} className={`flex max-w-44 items-center gap-1.5 rounded-xl border-2 px-2 py-0.5 text-sm ${id === view.drawer ? 'border-accent bg-surface' : 'border-line'}`}>
                {id === view.drawer && <span role="img" aria-label={t('{name} zeichnet', { name: name(id) })}>✏️</span>}
                {view.solved.includes(id) && <span aria-hidden="true">✅</span>}
                <span className="truncate font-semibold">{name(id)}</span>
                <b className="font-display tabular-nums">{view.totals[id]}</b>
                {view.phase === 'reveal' && !!view.gained[id] && <span className="zr-plus">+{view.gained[id]}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function GuessForm({ view, sendMove }: Pick<Props, 'view' | 'sendMove'>) {
  const [text, setText] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    sendMove({ type: 'guess', turn: view.turn, text });
    setText('');
  }
  return (
    <form className="mt-2 flex gap-2" onSubmit={submit}>
      <input className="field" value={text} onChange={(e) => setText(e.target.value)} maxLength={40} placeholder={t('Was ist das?')} aria-label={t('Was ist das?')} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="send" />
      <button className="btn btn-primary flex-none">{t('Raten')}</button>
    </form>
  );
}
