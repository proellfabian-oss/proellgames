import type { GameBoardProps } from '@spiele/game-sdk';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import './board.css';
import { canPlay, type Card, type Color, COLORS, type LastEvent, type Move, type Value, type View } from './logic.ts';

const colorNames: Record<Color, string> = { orange: 'Orange', blau: 'Blau', gruen: 'Grün', violett: 'Violett' };
const valueNames: Partial<Record<Value, string>> = {
  aussetzen: 'Aussetzen', richtung: 'Richtungswechsel', plus2: 'plus 2', farbwahl: 'Farbwahl', plus4: 'plus 4',
};
const cardName = (c: Card) => `${c.color ? `${colorNames[c.color]} ` : ''}${valueNames[c.value] ?? c.value}`;

export default function Board({ view, players, you, result, sendMove, playSound }: GameBoardProps<View, Move>) {
  const [wild, setWild] = useState<number | null>(null);
  const [announce, setAnnounce] = useState(false);
  const current = view.order[view.turn];
  const myTurn = !result && current === you;
  const name = (id: string | undefined) => (id === you ? 'Du' : (players.find((p) => p.id === id)?.name ?? 'Jemand'));
  const hand = view.hand ?? [];
  const playable = (c: Card) => myTurn && (view.drawn === null || view.drawn === c.id) && canPlay(c, view.top, view.color);

  const seenTop = useRef(view.top.id);
  useEffect(() => {
    if (seenTop.current !== view.top.id) playSound('place');
    seenTop.current = view.top.id;
  }, [view.top.id, playSound]);
  const wasMine = useRef(myTurn);
  useEffect(() => {
    if (myTurn && !wasMine.current) playSound('turn');
    if (!myTurn) {
      setWild(null);
      setAnnounce(false);
    }
    wasMine.current = myTurn;
  }, [myTurn, playSound]);

  function play(card: Card, color?: Color) {
    if (card.color === null && !color) return setWild(card.id);
    setWild(null);
    sendMove({ type: 'play', card: card.id, color, announce });
  }

  return (
    <div className="lk">
      <div>
        <ul className="lk-players" aria-label={`Reihenfolge, Spielrichtung ${view.direction === 1 ? 'vorwärts' : 'rückwärts'}`}>
          {view.order.map((id) => {
            const active = !result && id === current;
            const count = view.counts[id]!;
            return (
              <li key={id} aria-current={active || undefined} className={`flex max-w-40 items-center gap-1.5 rounded-xl border-2 px-2.5 py-1 ${active ? 'border-accent bg-surface' : 'border-line text-muted'}`}>
                <span className="truncate font-semibold">{name(id)}</span>
                <span className={`font-display font-bold ${count === 1 ? 'text-danger' : ''}`} aria-label={`${count} ${count === 1 ? 'Karte' : 'Karten'}`}>{count}</span>
              </li>
            );
          })}
          <li aria-hidden="true" className="grid place-items-center px-1 text-xl text-muted">{view.direction === 1 ? '→' : '←'}</li>
        </ul>

        {wild !== null ? (
          <div className="lk-table">
            <div className="w-full max-w-xs">
              <p className="mb-2 text-center font-semibold">Welche Farbe?</p>
              <div className="grid grid-cols-2 gap-2">
                {COLORS.map((c) => (
                  <button key={c} type="button" className={`lk-swatch lk-${c}`} onClick={() => play(hand.find((h) => h.id === wild)!, c)}>
                    <Mark color={c} /> {colorNames[c]}
                  </button>
                ))}
              </div>
              <button type="button" className="min-h-11 w-full font-semibold text-muted" onClick={() => setWild(null)}>Andere Karte</button>
            </div>
          </div>
        ) : (
          <div className="lk-table">
            <button
              type="button"
              className="lk-card lk-big lk-back"
              aria-disabled={!myTurn || view.drawn !== null}
              data-ok={myTurn && view.drawn === null}
              onClick={() => myTurn && view.drawn === null && sendMove({ type: 'draw' })}
            >
              <span className="text-base">Ziehen</span>
            </button>
            <div className="grid justify-items-center gap-1.5">
              <CardFace card={view.top} big />
              <span className="lk-now flex items-center gap-1.5 text-sm font-semibold">
                <span className={`inline-grid size-5 place-items-center rounded-md text-white lk-${view.color}`}><Mark color={view.color} /></span>
                {colorNames[view.color]}
              </span>
            </div>
          </div>
        )}
        <p className="mb-1.5 min-h-12 text-center leading-snug short:min-h-0 text-muted" aria-live="polite">
          {view.last && describe(view.last, name, you)}{' '}
          {!result && <strong className={myTurn ? 'text-text' : ''}>{myTurn ? 'Du bist dran.' : `${name(current)} ist dran.`}</strong>}
        </p>
      </div>

      {view.hand && (
        <div>
          {myTurn && (view.drawn !== null || hand.length === 2) && (
            <div className="mb-2 flex justify-center gap-2">
              {view.drawn !== null && (
                <button type="button" className="btn" onClick={() => sendMove({ type: 'pass' })}>Karte behalten</button>
              )}
              {hand.length === 2 && (
                <button type="button" aria-pressed={announce} className={`btn ${announce ? 'btn-primary' : 'border-accent!'}`} onClick={() => setAnnounce(!announce)}>
                  {announce ? 'Angesagt: Letzte Karte!' : 'Letzte Karte!'}
                </button>
              )}
            </div>
          )}
          <div className="lk-hand pt-1.5" role="group" aria-label="Deine Karten">
            {hand.map((c) => {
              const ok = playable(c);
              return (
                <CardFace key={c.id} card={c}>
                  {(props) => <button type="button" {...props} data-ok={ok} aria-disabled={!ok && myTurn} aria-label={cardName(c)} onClick={() => ok && play(c)} />}
                </CardFace>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function describe(e: LastEvent, name: (id?: string) => string, you: string | null): string {
  const mine = e.by === you;
  if (e.action === 'draw') return mine ? 'Du hast gezogen.' : `${name(e.by)} hat gezogen.`;
  if (e.action === 'pass') return mine ? 'Du hast nicht gelegt.' : `${name(e.by)} legt nicht.`;
  const parts: string[] = [];
  if (e.forgot) parts.push(mine ? 'Ansage vergessen: Du ziehst 2 Karten.' : `${name(e.by)} hat die Ansage vergessen und zieht 2 Karten.`);
  if (e.target) {
    const they = e.target === you;
    parts.push(
      e.drawn !== undefined
        ? `${name(e.target)} ${they ? 'ziehst' : 'zieht'} ${e.drawn} Karten und setzt aus.`
        : `${name(e.target)} ${they ? 'musst' : 'muss'} aussetzen.`,
    );
  }
  return parts.join(' ');
}

type FaceProps = { className: string; children: ReactNode };
function CardFace({ card, big, children }: { card: Card; big?: boolean; children?: (props: FaceProps) => ReactNode }) {
  const props: FaceProps = {
    className: `lk-card ${big ? 'lk-big' : ''} ${card.color ? `lk-${card.color}` : 'lk-wild'}`,
    children: (
      <>
        {card.color && <Mark color={card.color} />}
        <Symbol value={card.value} />
      </>
    ),
  };
  return children ? children(props) : <div {...props} role="img" aria-label={cardName(card)} />;
}

const icons: Partial<Record<Value, string>> = {
  aussetzen: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M5.8 5.8l12.4 12.4',
  richtung: 'M4 9h14l-4-4M20 15H6l4 4',
};
function Symbol({ value }: { value: Value }) {
  if (icons[value]) {
    return (
      <svg viewBox="0 0 24 24" width="58%" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={icons[value]} />
      </svg>
    );
  }
  if (value === 'farbwahl') return <span aria-hidden="true">?</span>;
  return <span aria-hidden="true" className={value === '6' || value === '9' ? 'underline decoration-2 underline-offset-4' : ''}>{value.replace('plus', '+')}</span>;
}

const shapes: Record<Color, ReactNode> = {
  orange: <circle cx="8" cy="8" r="6.5" />,
  blau: <rect x="2" y="2" width="12" height="12" />,
  gruen: <path d="M8 1.5 15 14H1z" />,
  violett: <path d="M8 0.5 15.5 8 8 15.5.5 8z" />,
};
function Mark({ color }: { color: Color }) {
  return <svg className="lk-mark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">{shapes[color]}</svg>;
}
