import type { GameBoardProps } from '@spiele/game-sdk';
import { useEffect, useRef, useState } from 'react';
import './board.css';
import { conflicts, FLEET, knownCells, type Move, randomFleet, type Sea, type Ship, shipCells, SIZE, type View } from './logic.ts';

type Props = GameBoardProps<View, Move>;
const label = (cell: number) => `${'ABCDEFGHIJ'[cell % SIZE]}${Math.floor(cell / SIZE) + 1}`;
const cells = Array.from({ length: SIZE * SIZE }, (_, i) => i);

export default function Board(props: Props) {
  const { view, players, you, result, sendMove, playSound } = props;
  const me = you ? view.players.indexOf(you) : -1;
  const [picked, setPicked] = useState<number | null>(null);
  const name = (i: number) => (i === me ? 'Du' : (players.find((p) => p.id === view.players[i])?.name ?? '?'));
  const myTurn = !result && view.phase === 'shoot' && view.turn === me;

  const count = view.seas[0]!.shots.length + view.seas[1]!.shots.length;
  const before = useRef(count);
  useEffect(() => {
    if (count > before.current) playSound('place');
    before.current = count;
    setPicked(null);
  }, [count, playSound]);

  if (view.phase === 'place') {
    if (me >= 0 && !view.placed[me]) return <Placement sendMove={sendMove} />;
    const open = [0, 1].filter((i) => !view.placed[i]).map(name);
    return <p className="py-10 text-center text-lg">Schiffe verteilen: Es fehlt noch {open.join(' und ')}.</p>;
  }

  const target = me >= 0 ? 1 - me : 1;
  const own = 1 - target;
  const known = knownCells(view.seas[target]!);
  function tap(cell: number) {
    if (!myTurn || known.has(cell)) return;
    if (picked === cell) sendMove({ type: 'shoot', cell });
    else setPicked(cell);
  }

  return (
    <div className="sv">
      <div className="sv-main">
        <p className="mb-1.5 text-center short:hidden" aria-live="polite">
          {!result && <strong>{myTurn ? 'Du bist dran. Wähle ein Feld.' : `${name(view.turn)} ${view.turn === me ? 'bist' : 'ist'} dran.`}</strong>}
        </p>
        <SeaGrid sea={view.seas[target]!} known={known} picked={picked} onTap={myTurn ? tap : undefined} title={`Meer von ${name(target)}`} />
      </div>
      <div>
        {me >= 0 && !result && (
          <button type="button" className="btn btn-primary mx-auto my-2 flex w-full max-w-sm short:mt-0" disabled={!myTurn || picked === null} onClick={() => picked !== null && sendMove({ type: 'shoot', cell: picked })}>
            {!myTurn ? `${name(view.turn)} ist dran` : picked === null ? 'Feld wählen' : `Auf ${label(picked)} schießen`}
          </button>
        )}
        <p className="mb-2 text-center text-sm text-muted">Noch gesucht: {view.seas[target]!.afloat.join(', ') || 'nichts'}</p>
        <div className="sv-side">
          <p className="mb-1 text-center text-sm font-semibold">{own === me ? 'Dein Meer' : `Meer von ${name(own)}`}</p>
          <SeaGrid sea={view.seas[own]!} known={knownCells(view.seas[own]!)} title={own === me ? 'Dein Meer' : `Meer von ${name(own)}`} />
        </div>
      </div>
    </div>
  );
}

function SeaGrid({ sea, known, picked, onTap, title }: { sea: Sea; known: Set<number>; picked?: number | null; onTap?(cell: number): void; title: string }) {
  const last = sea.shots.at(-1)?.cell;
  const ships = new Set(sea.ships?.flat());
  const sunk = new Set(sea.sunk.flat());
  return (
    <div className="sv-grid" role="group" aria-label={title}>
      {cells.map((cell) => {
        const shot = sea.shots.find((s) => s.cell === cell);
        const state = sunk.has(cell) ? 'versenkt' : shot?.hit ? 'Treffer' : known.has(cell) ? 'Wasser' : ships.has(cell) ? 'Schiff' : 'unbekannt';
        const look = {
          className: 'sv-cell board-cell',
          'data-water': known.has(cell) && !shot?.hit,
          'data-ship': ships.has(cell),
          'data-sunk': sunk.has(cell),
          'data-picked': picked === cell,
          'aria-label': `${label(cell)}, ${state}`,
        };
        const mark = shot && <span className={`${shot.hit ? 'sv-hit' : 'sv-miss'} ${cell === last ? 'sv-new' : ''}`} />;
        return onTap ? (
          <button key={cell} type="button" {...look} data-open={!known.has(cell)} onClick={() => onTap(cell)}>{mark}</button>
        ) : (
          <span key={cell} role="img" {...look}>{mark}</span>
        );
      })}
    </div>
  );
}

function Placement({ sendMove }: Pick<Props, 'sendMove'>) {
  const [ships, setShips] = useState<Ship[]>(() => randomFleet(Math.random));
  const [selected, setSelected] = useState(0);
  const bad = conflicts(ships);
  const at = (cell: number) => ships.findIndex((s, i) => shipCells(s, FLEET[i]!)?.includes(cell));

  /** Schiebt ein Schiff so weit zurück, dass es ins Meer passt. */
  function put(index: number, ship: Ship) {
    const max = SIZE - FLEET[index]!;
    let row = Math.floor(ship.cell / SIZE);
    let col = ship.cell % SIZE;
    if (ship.horizontal) col = Math.min(col, max);
    else row = Math.min(row, max);
    setShips(ships.with(index, { ...ship, cell: row * SIZE + col }));
  }

  return (
    <div className="sv">
      <div className="sv-main">
        <p className="mb-1.5 text-center text-muted short:hidden">Tippe ein Schiff an, dann sein neues Feld.</p>
        <div className="sv-grid" role="group" aria-label="Deine Aufstellung">
          {cells.map((cell) => {
            const ship = at(cell);
            return (
              <button
                key={cell}
                type="button"
                className="sv-cell board-cell"
                data-open
                data-ship={ship >= 0}
                data-bad={bad.includes(ship)}
                data-picked={ship === selected}
                aria-label={`${label(cell)}, ${ship >= 0 ? `Schiff der Länge ${FLEET[ship]}` : 'frei'}`}
                onClick={() => (ship >= 0 && ship !== selected ? setSelected(ship) : put(selected, { ...ships[selected]!, cell }))}
              />
            );
          })}
        </div>
      </div>
      <div className="mx-auto mt-3 w-full max-w-sm short:mt-0">
        <div className="flex gap-2">
          <button type="button" className="btn flex-1" onClick={() => put(selected, { ...ships[selected]!, horizontal: !ships[selected]!.horizontal })}>Drehen</button>
          <button type="button" className="btn flex-1" onClick={() => setShips(randomFleet(Math.random))}>Mischen</button>
        </div>
        <button type="button" className="btn btn-primary mt-2 w-full text-lg" disabled={bad.length > 0} onClick={() => sendMove({ type: 'place', ships })}>Fertig</button>
        <p className="mt-2 min-h-6 text-center text-sm text-danger" aria-live="polite">{bad.length > 0 && 'Die roten Schiffe berühren sich.'}</p>
      </div>
    </div>
  );
}
