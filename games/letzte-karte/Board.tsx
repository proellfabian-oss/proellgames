import type { GameBoardProps } from '@spiele/game-sdk';
import { t } from '@spiele/game-sdk/i18n';
import { fly, useFlip } from '@spiele/game-sdk/motion';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import './board.css';
import { canPlay, type Card, type Color, COLORS, type LastEvent, type Move, type Value, type View } from './logic.ts';

const colorNames: Record<Color, string> = { rot: 'Rot', gelb: 'Gelb', gruen: 'Grün', blau: 'Blau' };
const valueNames: Partial<Record<Value, string>> = {
  aussetzen: 'Aussetzen', richtung: 'Richtungswechsel', plus2: 'plus 2', farbwahl: 'Farbwechsel', plus4: 'plus 4',
};
const cardName = (c: Card) => `${c.color ? `${t(colorNames[c.color])} ` : ''}${t(valueNames[c.value] ?? c.value)}`;

export default function Board({ view, players, you, result, sendMove, playSound }: GameBoardProps<View, Move>) {
  const [wild, setWild] = useState<number | null>(null);
  const [announce, setAnnounce] = useState(false);
  const current = view.order[view.turn];
  const myTurn = !result && current === you;
  const name = (id: string | undefined) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? t('Jemand')));
  const hand = view.hand ?? [];
  const playable = (c: Card) => myTurn && !view.doubt && (view.drawn === null || view.drawn === c.id) && canPlay(c, view.top, view.color);

  const root = useRef<HTMLDivElement>(null);
  useFlip(root);
  // Die letzten Karten bleiben unter der neuen liegen.
  const pile = useRef<Card[]>([view.top]);
  if (pile.current.at(-1)!.id !== view.top.id) pile.current = [...pile.current.slice(-3).filter((c) => c.id !== view.top.id), view.top];
  // Andere ziehen verdeckt: Rückseiten fliegen vom Stapel zu ihnen. Beim ersten Mal wird ausgeteilt.
  const counted = useRef<Record<string, number>>({});
  useEffect(() => {
    let n = 0;
    for (const [id, count] of Object.entries(view.counts)) {
      const more = Math.min(4, count - (counted.current[id] ?? 0));
      for (let i = 0; i < more && id !== you; i++) fly(root.current, 'deck', id, 'lk-card lk-back', n++ * 90);
    }
    counted.current = view.counts;
  }, [view.counts, you]);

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
    <div className="lk" ref={root}>
      <div>
        <ul className="lk-players" aria-label={t(view.direction === 1 ? 'Reihenfolge, Spielrichtung vorwärts' : 'Reihenfolge, Spielrichtung rückwärts')}>
          {view.order.map((id) => {
            const active = !result && id === current;
            const count = view.counts[id]!;
            return (
              <li key={id} data-spot={id} aria-current={active || undefined} className={`lk-seat flex max-w-40 items-center gap-1.5 rounded-xl border-2 px-2.5 py-1 ${active ? 'border-accent bg-surface' : 'border-line text-muted'}`}>
                <span className="truncate font-semibold">{name(id)}</span>
                <span key={count} className={`lk-count font-display font-bold ${count === 1 ? 'text-danger' : ''}`} aria-label={t(count === 1 ? '{n} Karte' : '{n} Karten', { n: count })}>{count}</span>
              </li>
            );
          })}
          <li aria-hidden="true" className="grid place-items-center px-1 text-xl text-muted"><span className="lk-way" data-back={view.direction !== 1}>→</span></li>
        </ul>

        <div className="lk-stage">
        {wild !== null && (
          <div className="lk-table">
            <div className="lk-pick w-full max-w-xs">
              <p className="mb-2 text-center font-semibold">{t('Welche Farbe?')}</p>
              <div className="grid grid-cols-2 gap-2">
                {COLORS.map((c) => (
                  <button key={c} type="button" className={`lk-swatch lk-${c}`} onClick={() => play(hand.find((h) => h.id === wild)!, c)}>
                    <Mark color={c} /> {t(colorNames[c])}
                  </button>
                ))}
              </div>
              <button type="button" className="min-h-11 w-full font-semibold text-muted" onClick={() => setWild(null)}>{t('Andere Karte')}</button>
            </div>
          </div>
        )}
          <div className="lk-table" data-hidden={wild !== null}>
            <button
              type="button"
              data-spot="deck"
              className="lk-card lk-big lk-back"
              aria-disabled={!myTurn || view.drawn !== null || !!view.doubt}
              data-ok={myTurn && view.drawn === null && !view.doubt}
              onClick={() => myTurn && view.drawn === null && !view.doubt && sendMove({ type: 'draw' })}
            >
              <span className="text-base">{t('Ziehen')}</span>
            </button>
            <div className="grid justify-items-center gap-1.5">
              <div className="lk-pile">
                {pile.current.map((c, i) => {
                  const top = i === pile.current.length - 1;
                  return (
                    <span key={c.id} className="lk-lie" aria-hidden={!top} style={{ '--tilt': `${top && i === 0 ? 0 : ((c.id * 37) % 17) - 8}deg` } as CSSProperties}>
                      <CardFace card={c} big flip={{ 'data-flip': c.id, 'data-from': view.last?.by ?? 'deck', 'data-turn': '' }} />
                    </span>
                  );
                })}
              </div>
              <span className="lk-now flex items-center gap-1.5 text-sm font-semibold">
                <span key={view.color} className={`lk-dot inline-grid size-5 place-items-center rounded-md lk-${view.color}`}><Mark color={view.color} /></span>
                {t(colorNames[view.color])}
              </span>
            </div>
          </div>
        </div>
        <p className="mb-1.5 min-h-12 text-center leading-snug short:min-h-0 text-muted" aria-live="polite">
          {view.last && describe(view.last, name, you)}{' '}
          {!result && <strong className={myTurn ? 'text-text' : ''}>{myTurn ? t('Du bist dran.') : t('{name} ist dran.', { name: name(current) })}</strong>}
        </p>
      </div>

      {view.hand && (
        <div>
          {myTurn && view.doubt && (
            <div className="lk-doubt mb-2 grid gap-1.5 text-center">
              <p className="font-semibold">{t('{name} legt +4. Glaubst du das?', { name: name(view.doubt) })}</p>
              <div className="flex justify-center gap-2">
                <button type="button" className="btn" onClick={() => sendMove({ type: 'accept' })}>{t('4 Karten ziehen')}</button>
                <button type="button" className="btn btn-primary" onClick={() => sendMove({ type: 'doubt' })}>{t('Anzweifeln')}</button>
              </div>
              <p className="text-sm text-muted">{t('Zu Unrecht gezweifelt: Du ziehst 6.')}</p>
            </div>
          )}
          {myTurn && !view.doubt && (view.drawn !== null || hand.length === 2) && (
            <div className="mb-2 flex justify-center gap-2">
              {view.drawn !== null && (
                <button type="button" className="btn" onClick={() => sendMove({ type: 'pass' })}>{t('Karte behalten')}</button>
              )}
              {hand.length === 2 && (
                <button type="button" aria-pressed={announce} className={`btn ${announce ? 'btn-primary' : 'border-accent!'}`} onClick={() => setAnnounce(!announce)}>
                  {t(announce ? 'Angesagt: Uno!' : 'Uno!')}
                </button>
              )}
            </div>
          )}
          <div className="lk-hand pt-1.5" role="group" aria-label={t('Deine Karten')}>
            {hand.map((c) => {
              const ok = playable(c);
              return (
                <CardFace key={c.id} card={c} flip={{ 'data-flip': c.id, 'data-from': 'deck', 'data-turn': '' }}>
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
  if (e.action === 'accept') return mine ? t('Du ziehst {n} Karten und setzt aus.', { n: e.drawn! }) : t('{name} zieht {n} Karten und setzt aus.', { name: name(e.by), n: e.drawn! });
  if (e.action === 'wrong') return mine ? t('Die +4 war erlaubt! Du ziehst {n} Karten und setzt aus.', { n: e.drawn! }) : t('{name} zweifelt zu Unrecht und zieht {n} Karten.', { name: name(e.by), n: e.drawn! });
  if (e.action === 'caught') return e.target === you ? t('Erwischt! Du ziehst {n} Karten.', { n: e.drawn! }) : t('Erwischt! {name} zieht {n} Karten.', { name: name(e.target), n: e.drawn! });
  if (e.action === 'draw') return mine ? t('Du hast gezogen.') : t('{name} hat gezogen.', { name: name(e.by) });
  if (e.action === 'pass') return mine ? t('Du hast nicht gelegt.') : t('{name} legt nicht.', { name: name(e.by) });
  const parts: string[] = [];
  if (e.forgot) parts.push(mine ? t('Ansage vergessen: Du ziehst 2 Karten.') : t('{name} hat die Ansage vergessen und zieht 2 Karten.', { name: name(e.by) }));
  if (e.color) parts.push(mine ? t('Du wählst: {farbe}.', { farbe: t(colorNames[e.color]) }) : t('{name} wählt: {farbe}.', { name: name(e.by), farbe: t(colorNames[e.color]) }));
  if (e.target) {
    const they = e.target === you;
    parts.push(
      e.drawn !== undefined
        ? t(they ? 'Du ziehst {n} Karten und setzt aus.' : '{name} zieht {n} Karten und setzt aus.', { name: name(e.target), n: e.drawn })
        : t(they ? 'Du musst aussetzen.' : '{name} muss aussetzen.', { name: name(e.target) }),
    );
  }
  return parts.join(' ');
}

type Flip = { 'data-flip': number; 'data-from': string; 'data-turn': string };
type FaceProps = Flip & { className: string; children: ReactNode };
function CardFace({ card, big, flip, children }: { card: Card; big?: boolean; flip: Flip; children?: (props: FaceProps) => ReactNode }) {
  const props: FaceProps = {
    ...flip,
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
  if (value === 'farbwahl' || value === 'plus4') {
    return (
      <span className="lk-change" aria-hidden="true">
        <span className="lk-four">{COLORS.map((c) => <i key={c} className={`lk-${c}`}><Mark color={c} /></i>)}</span>
        {value === 'plus4' ? <b>+4</b> : <small>{t('Farbe')}</small>}
      </span>
    );
  }
  return <span aria-hidden="true" className={value === '6' || value === '9' ? 'underline decoration-2 underline-offset-4' : ''}>{value.replace('plus', '+')}</span>;
}

const shapes: Record<Color, ReactNode> = {
  rot: <circle cx="8" cy="8" r="6.5" />,
  blau: <rect x="2" y="2" width="12" height="12" />,
  gruen: <path d="M8 1.5 15 14H1z" />,
  gelb: <path d="M8 0.5 15.5 8 8 15.5.5 8z" />,
};
function Mark({ color }: { color: Color }) {
  return <svg className="lk-mark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">{shapes[color]}</svg>;
}
