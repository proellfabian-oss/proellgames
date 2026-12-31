import { t } from '@spiele/game-sdk/i18n';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.tsx';
import { STEPS, type Team } from './logic.ts';
import { fieldMode, GOAL, isOpen } from './track.ts';

// Der Weg ist ein Band, das sich in Schlangenlinien von links unten nach rechts oben zieht.
const ROWS = 5;
const PITCH = 22;
const WIDTH = 16;
const FIELD = 21;
const TURN = (Math.PI * PITCH) / 2;
const STRAIGHT = ((GOAL + 1) * FIELD - (ROWS - 1) * TURN) / ROWS;
const HEIGHT = (ROWS - 1) * PITCH;

/** Punkt auf der Mittellinie nach s Einheiten Weg */
function along(s: number): { x: number; y: number } {
  const row = Math.min(ROWS - 1, Math.floor(s / (STRAIGHT + TURN)));
  const rest = s - row * (STRAIGHT + TURN);
  const y = HEIGHT - row * PITCH;
  const right = row % 2 === 0;
  if (rest <= STRAIGHT || row === ROWS - 1) return { x: right ? rest : STRAIGHT - rest, y };
  const angle = ((rest - STRAIGHT) / TURN) * Math.PI;
  const out = (Math.sin(angle) * PITCH) / 2;
  return { x: right ? STRAIGHT + out : -out, y: y - (PITCH / 2) * (1 - Math.cos(angle)) };
}
const line = (from: number, to: number) => {
  const n = Math.max(1, Math.ceil((to - from) / 2));
  return Array.from({ length: n + 1 }, (_, i) => along(from + ((to - from) * i) / n)).map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
};
const spot = (field: number) => along((field + 0.5) * FIELD);
const fields = Array.from({ length: GOAL }, (_, i) => ({ i, ...spot(i), d: line(i * FIELD + 0.6, (i + 1) * FIELD - 0.6) }));
const whole = line(0, GOAL * FIELD);
const goal = spot(GOAL);

interface Props {
  pos: [number, number];
  /** Wer gerade gezogen ist: Die Figur geht diese Schritte dann sichtbar. */
  moved: { team: Team | null; steps: number } | null;
  /** Wer gleich ziehen kann: Die möglichen Zielfelder werden mit 3, 4 und 5 markiert. */
  next: Team | null;
  names: string[];
  onStep(): void;
}
export function Track({ pos, moved, next, names, onStep }: Props) {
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
  const both = shown[0] === shown[1];

  return (
    <div className="rz-board">
      <svg className="rz-track" viewBox={`-22 -15 ${STRAIGHT + 44} ${HEIGHT + 26}`} role="img" aria-label={`${t('Spielbrett')}. ${pos.map((p, i) => t('{team}: Feld {n} von {total}', { team: t(names[i]!), n: p, total: GOAL })).join(', ')}`}>
        <polyline className="rz-edge" points={whole} strokeWidth={WIDTH + 3} />
        <path className="rz-begin" d="M-11-5.500l8 5.500-8 5.500z" transform={`translate(-3 ${HEIGHT})`} />
        {fields.map(({ i, x, y, d }) => (
          <g key={i}>
            <polyline className={`rz-field rz-${fieldMode(i)}`} points={d} strokeWidth={WIDTH} />
            <Icon mode={fieldMode(i)} x={x - 5} y={y - 5} size={10} />
          </g>
        ))}
        {fields.filter(({ i }) => isOpen(i)).map(({ i, x, y }) => <Star key={i} x={x + 6.5} y={y - 6} />)}
        <g transform={`translate(${goal.x + 1} ${goal.y})`}>
          <circle className="rz-goal" r="11.5" />
          <path className="rz-flag" d="M-4 7V-7M-4-6.500h9.500l-2.500 3 2.500 3H-4" />
        </g>
        {next !== null && STEPS.map((n) => ({ n, field: Math.min(GOAL, pos[next] + n) })).filter(({ field }, i, all) => all.findIndex((a) => a.field === field) === i).map(({ n, field }) => {
          const { x, y } = spot(field);
          return (
            <g key={n} transform={`translate(${x} ${y})`}>
              <g className={`rz-target rz-t${next}`}><circle r="7.4" /><text y="0.4" fontSize="10" textAnchor="middle" dominantBaseline="central">{n}</text></g>
            </g>
          );
        })}
        {shown.map((p, team) => {
          const { x, y } = spot(p);
          return (
            <g key={team} className={`rz-pawn rz-t${team}`} style={{ transform: `translate(${x + (both ? (team ? 5 : -5) : 0)}px, ${y - 3}px)` }}>
              <ellipse className="rz-shade" cy="9.6" rx="7.5" ry="2.2" />
              <path d="M-7 9.500c0-5 3.200-5.500 3.700-9.500h6.600c.5 4 3.700 4.500 3.700 9.500z" />
              <circle cy="-4.500" r="5.200" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function Star({ x = 0, y = 0 }: { x?: number; y?: number }) {
  return <path className="rz-star" transform={`translate(${x} ${y})`} d="M0-4.800 1.400-1.700 4.700-1.400 2.200.9 2.900 4.200 0 2.500-2.900 4.200-2.200.9-4.700-1.400-1.400-1.700z" />;
}
