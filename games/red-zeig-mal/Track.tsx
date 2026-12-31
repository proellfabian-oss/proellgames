import { t } from '@spiele/game-sdk/i18n';
import { useEffect, useRef, useState } from 'react';
import type { Mode, Team } from './logic.ts';
import { fieldMode, GOAL, isOpen } from './track.ts';

const COLS = 7;
const SIZE = 24;
const ROWS = Math.ceil((GOAL + 1) / COLS);
const ICONS: Record<Mode, string> = { talk: '💬', mime: '🎭', draw: '✏️' };
/** Der Weg schlängelt sich von links unten nach oben. */
function spot(field: number) {
  const row = Math.floor(field / COLS);
  const col = field % COLS;
  return { x: (row % 2 ? COLS - 1 - col : col) * SIZE + SIZE / 2, y: (ROWS - 1 - row) * SIZE + SIZE / 2 };
}
const fields = Array.from({ length: GOAL + 1 }, (_, i) => i);

interface Props {
  pos: [number, number];
  /** Wer gerade gezogen ist: Die Figur geht diese Schritte dann sichtbar. */
  moved: { team: Team | null; steps: number } | null;
  names: string[];
  onStep(): void;
}
export function Track({ pos, moved, names, onStep }: Props) {
  const [shown, setShown] = useState<[number, number]>(() => pos.map((p, team) => (moved?.team === team ? p - moved.steps : p)) as [number, number]);
  const step = useRef(onStep);
  step.current = onStep;
  useEffect(() => {
    if (shown[0] === pos[0] && shown[1] === pos[1]) return;
    const timer = setTimeout(() => {
      setShown(shown.map((p, i) => p + Math.sign(pos[i]! - p)) as [number, number]);
      step.current();
    }, 420);
    return () => clearTimeout(timer);
  }, [shown, pos]);

  return (
    <svg className="rz-track" viewBox={`-2 -2 ${COLS * SIZE + 4} ${ROWS * SIZE + 4}`} role="img" aria-label={`${t('Spielbrett')}. ${pos.map((p, i) => t('{team}: Feld {n} von {total}', { team: t(names[i]!), n: p, total: GOAL })).join(', ')}`}>
      <polyline points={fields.map((i) => `${spot(i).x},${spot(i).y}`).join(' ')} fill="none" stroke="var(--line)" strokeWidth="9" strokeLinejoin="round" />
      {fields.map((i) => {
        const { x, y } = spot(i);
        const goal = i === GOAL;
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <rect className={goal ? 'rz-goal' : `rz-${fieldMode(i)}`} x="-10" y="-10" width="20" height="20" rx="5" />
            {isOpen(i) && <rect className="rz-open" x="-10" y="-10" width="20" height="20" rx="5" />}
            <text y="0.5" fontSize="10" textAnchor="middle" dominantBaseline="central">{goal ? '🏁' : ICONS[fieldMode(i)]}</text>
            {isOpen(i) && <text x="7" y="-7" fontSize="8" textAnchor="middle" dominantBaseline="central">⭐</text>}
          </g>
        );
      })}
      {shown.map((p, team) => {
        const { x, y } = spot(p);
        const both = shown[0] === shown[1];
        return (
          <g key={team} className={`rz-pawn rz-t${team}`} style={{ transform: `translate(${x + (both ? (team ? 5 : -5) : 0)}px, ${y - 2}px)` }}>
            <path d="M-6.5 9.5c0-5 3-5.500 3.500-9.500h6c.5 4 3.500 4.500 3.500 9.500z" />
            <circle cy="-4" r="4.6" />
          </g>
        );
      })}
    </svg>
  );
}
