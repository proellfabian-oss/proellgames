import type { GameBoardProps } from '@spiele/game-sdk';
import { t } from '@spiele/game-sdk/i18n';
import { fly, useFlip } from '@spiele/game-sdk/motion';
import { useEffect, useRef, useState } from 'react';
import './board.css';
import { ends, type Move, type Side, sides, TARGET, type Tile, type View } from './logic.ts';

const pips: number[][] = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const Half = ({ n }: { n: number }) => <i>{Array.from({ length: 9 }, (_, i) => <b key={i} data-on={pips[n]!.includes(i)} />)}</i>;
const TileFace = ({ tile, end, from }: { tile: Tile; end?: boolean; from: string | undefined }) => (
  <span data-flip={tile.id} data-from={from} className={`dm-tile ${end ? 'dm-end' : ''}`} role="img" aria-label={t('{a} und {b}', { a: tile.a, b: tile.b })}><Half n={tile.a} /><Half n={tile.b} /></span>
);

export default function Board({ view, players, you, result, sendMove, playSound }: GameBoardProps<View, Move>) {
  const [picked, setPicked] = useState<number | null>(null);
  const current = view.order[view.turn]!;
  const { pause } = view;
  const myTurn = !result && !pause && current === you;
  const name = (id: string) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? '?'));
  const hand = view.hand ?? [];
  const stuck = myTurn && hand.every((tile) => sides(tile, view.line).length === 0);
  const { left, right } = ends(view.line);

  const root = useRef<HTMLDivElement>(null);
  useFlip(root);
  const counted = useRef<Record<string, number>>({});
  useEffect(() => {
    let n = 0;
    for (const [id, count] of Object.entries(view.counts)) {
      const more = Math.min(4, count - (counted.current[id] ?? 0));
      for (let i = 0; i < more && id !== you; i++) fly(root.current, 'stock', id, 'dm-back', n++ * 90);
    }
    counted.current = view.counts;
  }, [view.counts, you]);

  const length = useRef(view.line.length);
  useEffect(() => {
    if (view.line.length > length.current) playSound('place');
    length.current = view.line.length;
    setPicked(null);
  }, [view.line.length, view.round, view.turn, playSound]);

  function play(tile: Tile, side?: Side) {
    const fits = sides(tile, view.line);
    if (!side && fits.length === 2 && left !== right) return setPicked(tile.id);
    sendMove({ type: 'play', tile: tile.id, side: side ?? fits[0]! });
  }
  const chosen = hand.find((tile) => tile.id === picked);

  const last = view.last;
  const mine = last?.by === you;
  const story = !last ? '' : t({
    open: mine ? 'Du hast eröffnet.' : '{name} hat eröffnet.',
    play: mine ? 'Du hast gelegt.' : '{name} hat gelegt.',
    draw: mine ? 'Du hast gezogen.' : '{name} hat gezogen.',
    pass: mine ? 'Du setzt aus.' : '{name} setzt aus.',
  }[last.action], { name: name(last.by) });

  return (
    <div className="dm" ref={root}>
      <div>
        <ul className="mb-2 flex flex-wrap justify-center gap-1.5">
          {view.order.map((id) => (
            <li key={id} data-spot={id} aria-current={(!result && id === current) || undefined} className={`flex max-w-44 items-center gap-1.5 rounded-xl border-2 px-2.5 py-1 ${!result && id === current ? 'border-accent bg-surface' : 'border-line text-muted'}`}>
              <span className="truncate font-semibold">{name(id)}</span>
              <span className="whitespace-nowrap font-display font-bold" title={t('{n} Punkte', { n: view.scores[id]! })}>{view.scores[id]}<span className="font-normal text-muted">/{TARGET}</span></span>
              <span className="whitespace-nowrap text-sm">{view.pips ? t('({n} Augen)', { n: view.pips[id]! }) : <><span className="dm-back dm-few" aria-hidden="true" />{view.counts[id]}</>}</span>
            </li>
          ))}
        </ul>
        <div className="dm-line" role="group" aria-label={t('Kette, offene Enden {a} und {b}', { a: left, b: right })}>
          {view.line.map((tile, i) => <TileFace key={tile.id} tile={tile} end={i === 0 || i === view.line.length - 1} from={view.last?.by} />)}
        </div>
        <p className="mt-2 mb-2 min-h-6 text-center text-muted" aria-live="polite">
          {story} {!result && !pause && <strong className={myTurn ? 'text-text' : ''}>{myTurn ? t('Du bist dran.') : t('{name} ist dran.', { name: name(current) })}</strong>} <span className="whitespace-nowrap"><span className="dm-back dm-stock" data-spot="stock" aria-hidden="true" /> {t('Vorrat: {n}', { n: view.stock })}</span>
        </p>
      </div>
      {pause && !result ? (
        <div className="grid justify-items-center gap-3 text-center" aria-live="polite">
          <p className="font-display text-lg font-bold">
            {pause.winners.length === 0 ? t('Gleichstand: Keine Punkte in dieser Runde.') : pause.winners[0] === you ? t('Du gewinnst die Runde: +{n} Punkte', { n: pause.points }) : t('{name} gewinnt die Runde: +{n} Punkte', { name: name(pause.winners[0]!), n: pause.points })}
          </p>
          {you && view.hand && (pause.ready.includes(you) ? <p>{t('Du bist dabei. Gleich geht es weiter …')}</p> : <button type="button" className="btn btn-primary w-full max-w-sm" onClick={() => sendMove({ type: 'ready', round: view.round })}>{t('Nächste Runde')}</button>)}
        </div>
      ) : view.hand && (
        <div>
          {chosen && (
            <div className="mb-3 flex justify-center gap-2">
              <button type="button" className="btn btn-primary flex-1" onClick={() => play(chosen, 'left')}>{t('← Links an {n}', { n: left })}</button>
              <button type="button" className="btn btn-primary flex-1" onClick={() => play(chosen, 'right')}>{t('Rechts an {n} →', { n: right })}</button>
            </div>
          )}
          {stuck && (
            <button type="button" className="btn btn-primary mx-auto mb-3 flex w-full max-w-sm" onClick={() => sendMove({ type: view.stock > 0 ? 'draw' : 'pass' })}>
              {t(view.stock > 0 ? 'Stein ziehen' : 'Aussetzen')}
            </button>
          )}
          <div className="dm-hand" role="group" aria-label={t('Deine Steine')}>
            {hand.map((tile) => {
              const ok = myTurn && sides(tile, view.line).length > 0;
              return (
                <button key={tile.id} type="button" data-ok={ok} aria-disabled={myTurn && !ok} aria-pressed={tile.id === picked} aria-label={t('Stein {a} und {b}', { a: tile.a, b: tile.b })} className={tile.id === picked ? 'bg-accent' : ''} onClick={() => ok && play(tile)}>
                  <TileFace tile={tile} from="stock" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
