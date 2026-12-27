import { type CSSProperties, useEffect, useRef, useState } from 'react';
import './dice.css';
import { t } from './i18n.ts';

const ROLL_MS = 900;

const pips: number[][] = [[4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
/** Lage der Seiten 1–6 am Würfel (gegenüberliegende ergeben 7) und die Drehung, die sie nach vorn bringt. */
const faces = ['rotateY(0deg)', 'rotateY(90deg)', 'rotateX(90deg)', 'rotateX(-90deg)', 'rotateY(-90deg)', 'rotateY(180deg)'];
const toFront: [x: number, y: number][] = [[0, 0], [0, -90], [-90, 0], [90, 0], [0, 90], [0, 180]];

interface DiceProps {
  /** Vom Server gewürfelte Augen. null = noch nicht gewürfelt. */
  values: number[] | null;
  /** Anzahl der Würfel, solange values null ist */
  count?: number;
  /** Zähler, der bei jedem Wurf steigt. Löst die Animation aus. */
  rolls: number;
  /** Darf diese Person jetzt würfeln? */
  canRoll: boolean;
  rolling: boolean;
  onRoll(): void;
}

/** Würfel zum Antippen. Die Augenzahl bestimmt immer der Server, hier wird sie nur gezeigt. */
export function Dice({ values, count = 1, rolls, canRoll, rolling, onRoll }: DiceProps) {
  const [shake, setShake] = useState(false);
  const first = useRef(rolls);
  useEffect(() => {
    setShake(false);
  }, [rolls]);
  useEffect(() => {
    if (!shake) return;
    const t = setTimeout(() => setShake(false), 2000); // falls keine Antwort kommt
    return () => clearTimeout(t);
  }, [shake]);

  const shown = values ?? Array<number>(count).fill(6);
  const ok = canRoll && !shake;
  const result = values && !rolling ? t('Gewürfelt: {n}', { n: values.join(t(' und ')) }) : '';
  return (
    <button
      type="button"
      className="dice"
      style={{ '--roll': `${ROLL_MS}ms` } as CSSProperties}
      data-ok={ok}
      data-shake={shake}
      data-rolling={rolling}
      data-throw={rolls === first.current ? 0 : 1 + (rolls % 2)}
      aria-disabled={!ok}
      aria-label={[canRoll && t('Würfeln'), result].filter(Boolean).join('. ') || t('Würfel')}
      onClick={() => {
        if (!ok) return;
        setShake(true);
        onRoll();
      }}
    >
      {shown.map((value, i) => {
        const [x, y] = toFront[value - 1]!;
        // Ganze Zusatzdrehungen je Wurf: Der Würfel rollt auch dann, wenn dieselbe Zahl noch einmal fällt.
        const spin = 360 * rolls * (i % 2 ? -1 : 1);
        return (
          <span key={i} className="die">
            <span className="die-throw">
              <span className="die-cube" style={{ transform: `rotateX(${x + spin}deg) rotateY(${y + spin * 2}deg)` }}>
                {faces.map((face, n) => (
                  <i key={n} data-face={n + 1} style={{ transform: `${face} translateZ(calc(var(--die) / 2))` }}>
                    {Array.from({ length: 9 }, (_, k) => <b key={k} data-on={pips[n]!.includes(k)} />)}
                  </i>
                ))}
              </span>
            </span>
          </span>
        );
      })}
    </button>
  );
}

/** Hält die alte Ansicht fest, bis der Würfel ausgerollt ist. So verrät das Brett das Ergebnis nicht vorab. */
export function useRoll<V extends { rolls: number }>(view: V): { shown: V; rolling: boolean } {
  const [settled, setSettled] = useState(view.rolls);
  const held = useRef(view);
  const rolling = view.rolls !== settled;
  useEffect(() => {
    if (!rolling) held.current = view;
  });
  useEffect(() => {
    if (!rolling) return;
    const t = setTimeout(() => setSettled(view.rolls), ROLL_MS + 100);
    return () => clearTimeout(t);
  }, [view.rolls, rolling]);
  return { shown: rolling ? held.current : view, rolling };
}
