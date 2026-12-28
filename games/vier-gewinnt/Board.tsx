import type { GameBoardProps } from '@spiele/game-sdk';
import { t } from '@spiele/game-sdk/i18n';
import { type CSSProperties, type KeyboardEvent, useEffect, useRef } from 'react';
import './board.css';
import { COLUMNS, freeCell, type Move, ROWS, type View } from './logic.ts';

export default function Board({ view, players, you, result, sendMove, playSound }: GameBoardProps<View, Move>) {
  const board = useRef<HTMLDivElement>(null);
  const myTurn = !result && you !== null && view.players[view.turn] === you;
  const stones = view.cells.filter((c) => c !== null).length;
  const before = useRef(stones);

  useEffect(() => {
    if (stones > before.current) playSound('place');
    before.current = stones;
  }, [stones, playSound]);

  // Zifferntasten 1–7, außer jemand schreibt gerade im Chat.
  useEffect(() => {
    if (!myTurn) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, dialog')) return;
      const column = Number(e.key) - 1;
      if (Number.isInteger(column) && column >= 0 && column < COLUMNS) sendMove({ column });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [myTurn, sendMove]);

  const onArrow = (e: KeyboardEvent, column: number) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    (board.current?.children[(column + step + COLUMNS) % COLUMNS] as HTMLElement | undefined)?.focus();
  };

  return (
    <div className="vg">
      <div className="vg-players">
        {view.players.map((id, i) => {
          const active = !result && view.turn === i;
          return (
            <div
              key={id}
              aria-current={active || undefined}
              className={`flex min-w-0 items-center gap-2 rounded-xl border-2 px-3 py-2 ${active ? 'border-accent bg-surface' : 'border-transparent text-muted'}`}
            >
              <span className={`vg-disc vg-chip vg-${i}`} />
              <span className="truncate font-semibold">{players.find((p) => p.id === id)?.name}</span>
            </div>
          );
        })}
      </div>

      <div className="vg-board" ref={board} role="group" aria-label={t('Spielbrett')}>
        {Array.from({ length: COLUMNS }, (_, column) => {
          const target = freeCell(view.cells, column);
          const open = myTurn && target !== null;
          const free = view.cells.filter((c, i) => i % COLUMNS === column && c === null).length;
          return (
            <button
              key={column}
              type="button"
              className="vg-col"
              data-open={open}
              aria-disabled={!open}
              aria-label={t('Spalte {n}, {free} von {rows} Feldern frei', { n: column + 1, free, rows: ROWS })}
              onClick={() => open && sendMove({ column })}
              onKeyDown={(e) => onArrow(e, column)}
            >
              {Array.from({ length: ROWS }, (_, row) => {
                const cell = row * COLUMNS + column;
                const owner = view.cells[cell];
                const dim = view.line.length > 0 && !view.line.includes(cell);
                return (
                  <span key={row} className="vg-cell">
                    {owner !== null ? (
                      <span
                        className={`vg-disc vg-${owner} ${dim ? 'vg-dim' : ''} ${cell === view.lastCell ? 'vg-fall' : ''} ${view.line.includes(cell) ? 'vg-line' : ''}`}
                        style={{ '--rows': row + 1 } as CSSProperties}
                      />
                    ) : (
                      open && cell === target && <span className={`vg-disc vg-ghost vg-${view.turn}`} />
                    )}
                  </span>
                );
              })}
            </button>
          );
        })}
      </div>

      <p className="vg-status text-center text-muted" aria-live="polite">
        {result
          ? null
          : myTurn
            ? t('Du bist dran. Tippe auf eine Spalte.')
            : t('{name} ist dran.', { name: players.find((p) => p.id === view.players[view.turn])?.name ?? '?' })}
      </p>
    </div>
  );
}
