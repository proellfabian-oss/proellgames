import type { GameBoardProps } from '@spiele/game-sdk';
import { Dice, useRoll } from '@spiele/game-sdk/dice';
import { t } from '@spiele/game-sdk/i18n';
import { type ReactNode, useEffect, useRef } from 'react';
import './board.css';
import { type Move, PIECES, TRACK, trackField, type View } from './logic.ts';

// Das Brett ist ein Kreuz auf 11×11 Feldern. Ein Viertel genügt, der Rest entsteht durch Drehen.
type Spot = [row: number, col: number];
const turnSpot = ([r, c]: Spot, times: number): Spot => (times === 0 ? [r, c] : turnSpot([c, 10 - r], times - 1));
const quarter: Spot[] = [[4, 0], [4, 1], [4, 2], [4, 3], [4, 4], [3, 4], [2, 4], [1, 4], [0, 4], [0, 5]];
const track = [0, 1, 2, 3].flatMap((seat) => quarter.map((s) => turnSpot(s, seat)));
const homes = [0, 1, 2, 3].map((seat) => ([[0, 0], [0, 1], [1, 0], [1, 1]] as Spot[]).map((s) => turnSpot(s, seat)));
const goals = [0, 1, 2, 3].map((seat) => ([[5, 1], [5, 2], [5, 3], [5, 4]] as Spot[]).map((s) => turnSpot(s, seat)));
const place = ([r, c]: Spot) => ({ top: `${(r / 11) * 100}%`, left: `${(c / 11) * 100}%` });
const colorNames = ['Gelb', 'Rot', 'Grün', 'Blau'];

/** Zeichen je Farbe, damit sie auch ohne Farbsehen unterscheidbar sind. */
const marks: ReactNode[] = [
  <circle cx="8" cy="8" r="6" />, <path d="M8 1 15 14H1z" />, <rect x="2.5" y="2.5" width="11" height="11" />, <path d="M8 0 16 8 8 16 0 8z" />,
];
const Mark = ({ seat }: { seat: number }) => <svg viewBox="0 0 16 16" width="14" fill="currentColor" aria-hidden="true">{marks[seat]}</svg>;


export default function Board({ view: live, players, you, result, sendMove, playSound }: GameBoardProps<View, Move>) {
  const { shown: view, rolling } = useRoll(live);
  const current = view.order[view.turn]!;
  const myTurn = !result && current === you;
  const name = (id: string) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? '?'));

  const heard = useRef(live.rolls);
  useEffect(() => {
    if (heard.current !== live.rolls) playSound('dice');
    heard.current = live.rolls;
  }, [live.rolls, playSound]);

  const positions = JSON.stringify(view.pieces);
  const seen = useRef(positions);
  useEffect(() => {
    if (seen.current !== positions) playSound('place');
    seen.current = positions;
  }, [positions, playSound]);

  const last = view.last;
  const story = !last
    ? ''
    : last.captured
      ? last.by === you
        ? t('Du schickst eine Figur von {name} ins Haus.', { name: name(last.captured) })
        : last.captured === you
          ? t('{name} schickt eine Figur von dir ins Haus.', { name: name(last.by) })
          : t('{name} schickt eine Figur von {other} ins Haus.', { name: name(last.by), other: name(last.captured) })
      : last.stuck
        ? t(last.by === you ? 'Du kannst mit der {n} nicht ziehen.' : '{name} kann mit der {n} nicht ziehen.', { name: name(last.by), n: last.roll })
        : '';

  return (
    <div className="ld">
      <div className="ld-board" role="group" aria-label={t('Spielbrett')}>
        {track.map((spot, i) => (
          <span key={i} className={`ld-spot ld-${Math.floor(i / 10)}`} data-tint={i % 10 === 0} style={place(spot)}><i /></span>
        ))}
        {[...homes, ...goals].flatMap((spots, i) => spots.map((spot, k) => (
          <span key={`${i}-${k}`} className={`ld-spot ld-${i % 4}`} data-tint style={place(spot)}><i /></span>
        )))}
        {view.order.flatMap((id) => {
          const seat = view.seats[id]!;
          return view.pieces[id]!.map((position, piece) => {
            const spot = position < 0 ? homes[seat]![piece]! : position < TRACK ? track[trackField(seat, position)]! : goals[seat]![position - TRACK]!;
            const ok = myTurn && !rolling && id === you && view.movable.includes(piece);
            const where = position < 0 ? t('im Haus') : position < TRACK ? t('Feld {n} von {total}', { n: position + 1, total: TRACK }) : t('im Ziel');
            return (
              <button
                key={`${id}-${piece}`}
                type="button"
                className={`ld-piece board-cell ld-${seat}`}
                style={place(spot)}
                data-ok={ok}
                aria-disabled={!ok}
                tabIndex={ok ? 0 : -1}
                aria-label={t('{name}, Figur {n}, {where}', { name: name(id), n: piece + 1, where })}
                onClick={() => ok && sendMove({ type: 'move', piece })}
              >
                <i><Mark seat={seat} /></i>
              </button>
            );
          });
        })}
      </div>

      <div className="mt-3 short:mt-0">
        <div className="flex items-center justify-center gap-3">
          <Dice values={live.last && [live.last.roll]} rolls={live.rolls} rolling={rolling} canRoll={myTurn && !rolling && view.dice === null} onRoll={() => sendMove({ type: 'roll' })} />
          {!result && (
            <p className="min-w-36 leading-snug" aria-live="polite">
              <strong className="block">{myTurn ? t('Du bist dran') : t('{name} ist dran', { name: name(current) })}</strong>
              <span className="text-sm text-muted">
                {rolling ? t('Der Würfel rollt …') : !myTurn ? (last ? t('Gewürfelt: {n}', { n: last.roll }) : '') : view.dice === null ? t('Tippe auf den Würfel') : t('{n} gewürfelt: Figur antippen', { n: view.dice })}
              </span>
            </p>
          )}
        </div>
        <p className="mt-2 min-h-6 text-center text-sm text-muted" aria-live="polite">{story}</p>
        <ul className="flex flex-wrap justify-center gap-1.5">
          {view.order.map((id) => {
            const seat = view.seats[id]!;
            return (
              <li key={id} aria-current={(!result && id === current) || undefined} className={`flex max-w-40 items-center gap-1.5 rounded-xl border-2 px-2 py-1 text-sm ${!result && id === current ? 'border-accent bg-surface' : 'border-line'}`}>
                <span className={`ld-${seat} grid size-6 flex-none place-items-center rounded-full text-white`} style={{ background: 'var(--ld)' }} title={t(colorNames[seat]!)}><Mark seat={seat} /></span>
                <span className="truncate font-semibold">{name(id)}</span>
                <span className="text-muted">{view.pieces[id]!.filter((p) => p >= TRACK).length}/{PIECES}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
