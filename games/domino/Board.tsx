import type { GameBoardProps } from '@spiele/game-sdk';
import { useEffect, useRef, useState } from 'react';
import './board.css';
import { ends, type Move, type Side, sides, type Tile, type View } from './logic.ts';

const pips: number[][] = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const Half = ({ n }: { n: number }) => <i>{Array.from({ length: 9 }, (_, i) => <b key={i} data-on={pips[n]!.includes(i)} />)}</i>;
const TileFace = ({ tile, end }: { tile: Tile; end?: boolean }) => (
  <span className={`dm-tile ${end ? 'dm-end' : ''}`} role="img" aria-label={`${tile.a} und ${tile.b}`}><Half n={tile.a} /><Half n={tile.b} /></span>
);

export default function Board({ view, players, you, result, sendMove, playSound }: GameBoardProps<View, Move>) {
  const [picked, setPicked] = useState<number | null>(null);
  const current = view.order[view.turn]!;
  const myTurn = !result && current === you;
  const name = (id: string) => (id === you ? 'Du' : (players.find((p) => p.id === id)?.name ?? '?'));
  const hand = view.hand ?? [];
  const stuck = myTurn && hand.every((t) => sides(t, view.line).length === 0);
  const { left, right } = ends(view.line);

  const length = useRef(view.line.length);
  useEffect(() => {
    if (view.line.length > length.current) playSound('place');
    length.current = view.line.length;
    setPicked(null);
  }, [view.line.length, view.turn, playSound]);

  function play(tile: Tile, side?: Side) {
    const fits = sides(tile, view.line);
    if (!side && fits.length === 2 && left !== right) return setPicked(tile.id);
    sendMove({ type: 'play', tile: tile.id, side: side ?? fits[0]! });
  }
  const chosen = hand.find((t) => t.id === picked);

  const last = view.last;
  const mine = last?.by === you;
  const story = !last ? '' : {
    open: `${name(last.by)} ${mine ? 'hast' : 'hat'} eröffnet.`,
    play: `${name(last.by)} ${mine ? 'hast' : 'hat'} gelegt.`,
    draw: `${name(last.by)} ${mine ? 'hast' : 'hat'} gezogen.`,
    pass: `${name(last.by)} setzt aus.`,
  }[last.action];

  return (
    <div className="dm">
      <div>
        <ul className="mb-2 flex flex-wrap justify-center gap-1.5">
          {view.order.map((id) => (
            <li key={id} aria-current={(!result && id === current) || undefined} className={`flex max-w-44 items-center gap-1.5 rounded-xl border-2 px-2.5 py-1 ${!result && id === current ? 'border-accent bg-surface' : 'border-line text-muted'}`}>
              <span className="truncate font-semibold">{name(id)}</span>
              <span className="font-display font-bold">{view.counts[id]}</span>
              {view.pips && <span className="text-sm">({view.pips[id]} Augen)</span>}
            </li>
          ))}
        </ul>
        <div className="dm-line" role="group" aria-label={`Kette, offene Enden ${left} und ${right}`}>
          {view.line.map((t, i) => <TileFace key={t.id} tile={t} end={i === 0 || i === view.line.length - 1} />)}
        </div>
        <p className="mt-2 mb-2 min-h-6 text-center text-muted" aria-live="polite">
          {story} {!result && <strong className={myTurn ? 'text-text' : ''}>{myTurn ? 'Du bist dran.' : `${name(current)} ist dran.`}</strong>} Vorrat: {view.stock}
        </p>
      </div>
      {view.hand && (
        <div>
          {chosen && (
            <div className="mb-3 flex justify-center gap-2">
              <button type="button" className="btn btn-primary flex-1" onClick={() => play(chosen, 'left')}>← Links an {left}</button>
              <button type="button" className="btn btn-primary flex-1" onClick={() => play(chosen, 'right')}>Rechts an {right} →</button>
            </div>
          )}
          {stuck && (
            <button type="button" className="btn btn-primary mx-auto mb-3 flex w-full max-w-sm" onClick={() => sendMove({ type: view.stock > 0 ? 'draw' : 'pass' })}>
              {view.stock > 0 ? 'Stein ziehen' : 'Aussetzen'}
            </button>
          )}
          <div className="dm-hand" role="group" aria-label="Deine Steine">
            {hand.map((t) => {
              const ok = myTurn && sides(t, view.line).length > 0;
              return (
                <button key={t.id} type="button" data-ok={ok} aria-disabled={myTurn && !ok} aria-pressed={t.id === picked} aria-label={`Stein ${t.a} und ${t.b}`} className={t.id === picked ? 'bg-accent' : ''} onClick={() => ok && play(t)}>
                  <TileFace tile={t} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
