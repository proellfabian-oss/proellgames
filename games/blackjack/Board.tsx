import type { GameBoardProps } from '@spiele/game-sdk';
import { t } from '@spiele/game-sdk/i18n';
import { useCount, useFlip } from '@spiele/game-sdk/motion';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import './board.css';
import { activeHand, canSplit, type Card, type HandResult, insurancePrice, MIN_BET, type Move, type Outcome, total, type View } from './logic.ts';

const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const suits = [
  { sign: '♠', path: 'M8 1c4 5 7 6 7 9.5 0 3.5-4 4-6 1.5 0 1.7.6 2.5 1.7 3.5H5.3C6.4 14.5 7 13.7 7 12c-2 2.5-6 2-6-1.5C1 7 4 6 8 1z' },
  { sign: '♥', path: 'M8 15C3 10 1 8 1 5c0-4 5.5-5 7-1 1.5-4 7-3 7 1 0 3-2 5-7 10z' },
  { sign: '♦', path: 'M8 .5 14 8l-6 7.5L2 8z' },
  { sign: '♣', path: 'M8 1a3.4 3.4 0 0 1 2.8 5.3A3.4 3.4 0 1 1 9 11c0 2 .6 3 1.7 4H5.3C6.4 14 7 13 7 11a3.4 3.4 0 1 1-1.8-4.7A3.4 3.4 0 0 1 8 1z' },
];
const CHIPS = [[10, '#2359b5'], [25, '#26824f'], [50, '#c8202f'], [100, '#1d2421']] as const;
const outcomeNames: Record<Outcome, string> = { blackjack: 'Blackjack!', win: 'Gewonnen', push: 'Gleichstand', lose: 'Verloren', bust: 'Überkauft' };

function CardFace({ card, id, open }: { card: Card | null; id: string; open?: boolean }) {
  const suit = suits[Math.floor((card ?? 0) / 13)]!;
  const mark = <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d={suit.path} /></svg>;
  return (
    <span className="bj-card" data-flip={id} data-from="shoe" data-turn={card === null ? undefined : ''} data-hidden={card === null} data-open={open} data-red={suit.sign === '♥' || suit.sign === '♦'} role="img" aria-label={card === null ? t('Verdeckte Karte') : `${suit.sign} ${ranks[card % 13]}`}>
      {card !== null && <><b>{ranks[card % 13]}{mark}</b>{mark}</>}
    </span>
  );
}
function Hand({ cards, owner, children }: { cards: (Card | null)[]; owner: string; children?: ReactNode }) {
  const seen = cards.filter((c) => c !== null);
  // Die zweite Karte der Bank wird umgedreht, sobald sie bekannt ist.
  const hidden = useRef(false);
  const turned = hidden.current && cards[1] !== null;
  if (cards[1] === null) hidden.current = true;
  if (cards.length === 0) hidden.current = false;
  return (
    <>
      <div className="bj-hand">{cards.map((c, i) => <CardFace key={`${owner}-${i}`} id={`${owner}-${i}`} card={c} open={turned && i === 1} />)}</div>
      {seen.length > 0 && <span className="flex flex-wrap items-center justify-center gap-1"><span className="bj-sum">{total(seen).sum}</span>{children}</span>}
    </>
  );
}
function Chips({ value }: { value: number }) {
  return <>{t('{n} Chips', { n: useCount(value) })}</>;
}

export default function Board({ view, players, you, result, sendMove, serverNow, playSound }: GameBoardProps<View, Move>) {
  const root = useRef<HTMLDivElement>(null);
  useFlip(root);
  const name = (id: string) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? '?'));
  const { round, phase } = view;
  const myChips = you ? view.chips[you] : undefined;
  const myTurn = !result && phase === 'play' && view.current === you;

  const count = view.dealer.length + Object.values(view.hands).flat().reduce((n, h) => n + h.cards.length, 0);
  const heard = useRef(count);
  useEffect(() => {
    if (count > heard.current) playSound('place');
    heard.current = count;
  }, [count, playSound]);
  const gain = you && phase === 'reveal' ? (view.outcomes[you]?.gain ?? 0) : 0;
  useEffect(() => {
    if (gain > 0) playSound('coin');
  }, [gain, round, playSound]);
  useEffect(() => {
    if (myTurn) playSound('turn');
  }, [myTurn, playSound]);

  // Der eigene Platz steht vorne, die Reihenfolge bleibt.
  const me = Math.max(0, view.order.indexOf(you ?? ''));
  const seats = [...view.order.slice(me), ...view.order.slice(0, me)];
  const stake = (id: string) => view.hands[id]?.reduce((n, h) => n + h.bet, 0) ?? view.bets[id]!;
  const mine = you ? activeHand(view.hands[you]) : undefined;
  const splittable = !!mine && canSplit(view.hands[you!]!, myChips!);
  const price = you && view.hands[you] ? insurancePrice(view.bets[you]!) : 0;
  const waiting = view.order.filter((id) => !view.bets[id] && view.chips[id]! >= MIN_BET);
  return (
    <div className="bj" ref={root}>
      <div className="bj-table">
        <div className="bj-top">
          <span className="text-sm">{t('Runde {n} von {total}', { n: round, total: view.rounds })}</span>
          <div className="bj-bank">
            <strong>{t('Bank')}</strong>
            <Hand key={round} cards={view.dealer} owner={`bank-${round}`} />
          </div>
          <span className="bj-shoe" data-spot="shoe" aria-hidden="true" />
        </div>
        <div className="bj-seats">
          {seats.map((id) => {
            const hands = view.hands[id];
            const active = phase === 'play' && id === view.current ? activeHand(hands) : undefined;
            const done = view.outcomes[id];
            return (
              <div key={id} className="bj-seat" aria-current={(!result && phase === 'play' && id === view.current) || undefined} data-out={!hands && !view.bets[id] && view.chips[id]! < MIN_BET}>
                <strong className="max-w-full truncate">{name(id)}</strong>
                <div className="bj-hands">
                  {(hands ?? [{ cards: [], bet: 0 }]).map((hand, i, { length }) => (
                    <div key={`${round}-${i}`} className="bj-one" data-active={length > 1 && hand === active}>
                      <Hand cards={hand.cards} owner={`${id}-${round}-${i}`}>
                        {length > 1 && !done && <span className="text-xs tabular-nums">{hand.bet}</span>}
                        {done?.hands[i] && <Result {...done.hands[i]} />}
                      </Hand>
                    </div>
                  ))}
                </div>
                {!!done?.insurance && <span className="text-xs">{t('Versicherung')} {signed(done.insurance)}</span>}
                <span className="flex flex-wrap items-center justify-center gap-x-2 text-sm tabular-nums">
                  <Chips value={view.chips[id]!} />
                  {view.bets[id] !== undefined && <span key={stake(id)} className="bj-bet" title={t('Einsatz: {n}', { n: stake(id) })}><i />{stake(id)}</span>}
                  {!!view.insurance[id] && !done && <span className="bj-bet" title={t('Versicherung')}>🛡️ {view.insurance[id]}</span>}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {!result && (
        <div className="bj-panel">
          <Clock until={view.until} now={serverNow} hidden={phase === 'dealer'} />
          {phase === 'bet' ? (
            myChips !== undefined && myChips >= MIN_BET && !view.bets[you!] ? <Bet key={round} chips={myChips} onBet={(amount) => sendMove({ type: 'bet', round, amount })} />
              : <p className="text-center">{myChips !== undefined && !view.bets[you!] ? t('Keine Chips mehr. Du schaust zu.') : t('Warte auf: {names}', { names: waiting.map(name).join(', ') })}</p>
          ) : phase === 'insure' ? (
            price > 0 && view.insurance[you!] === undefined && myChips! >= price ? (
              <>
                <p className="text-center font-semibold">{t('Die Bank zeigt ein Ass. Willst du dich versichern?')}</p>
                <div className="grid w-full max-w-md grid-cols-2 gap-2">
                  <button type="button" className="btn" onClick={() => sendMove({ type: 'insure', round, yes: false })}>{t('Nein danke')}</button>
                  <button type="button" className="btn btn-primary" onClick={() => sendMove({ type: 'insure', round, yes: true })}>{t('Für {n} versichern', { n: price })}</button>
                </div>
              </>
            ) : <p className="text-center">{t('Die Bank zeigt ein Ass. Die anderen überlegen …')}</p>
          ) : myTurn ? (
            <div className="grid w-full max-w-md grid-cols-2 gap-2">
              <button type="button" className="btn btn-primary text-lg" onClick={() => sendMove({ type: 'hit', round })}>{t('Karte')}</button>
              <button type="button" className="btn text-lg" onClick={() => sendMove({ type: 'stand', round })}>{t('Halten')}</button>
              {mine && mine.cards.length === 2 && myChips! >= mine.bet && <button type="button" className={`btn ${splittable ? '' : 'col-span-2'}`} onClick={() => sendMove({ type: 'double', round })}>{t('Verdoppeln')}</button>}
              {splittable && <button type="button" className="btn" onClick={() => sendMove({ type: 'split', round })}>{t('Teilen')}</button>}
            </div>
          ) : phase === 'reveal' ? (
            you && (view.ready.includes(you) ? <p className="text-center">{t('Du bist dabei. Gleich geht es weiter …')}</p> : <button type="button" className="btn btn-primary w-full max-w-md" onClick={() => sendMove({ type: 'ready', round })}>{t('Weiter')}</button>)
          ) : (
            <p className="text-center font-semibold" aria-live="polite">{phase === 'dealer' ? t('Die Bank ist dran …') : t('{name} ist dran', { name: name(view.current ?? '') })}</p>
          )}
        </div>
      )}
    </div>
  );
}

const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`;
function Result({ outcome, gain }: HandResult) {
  return <span className="bj-result" data-good={gain > 0} data-bad={gain < 0}>{t(outcomeNames[outcome])}{gain !== 0 && ` ${signed(gain)}`}</span>;
}

function Clock({ until, now, hidden }: { until: number; now(): number; hidden: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.ceil((until - now()) / 1000));
  return <span role="timer" aria-label={t('Noch {n} Sekunden', { n: left })} className={`font-display font-bold tabular-nums ${left <= 5 ? 'text-danger' : 'text-muted'}`} style={{ visibility: hidden ? 'hidden' : 'visible' }}>{left}</span>;
}

function Bet({ chips, onBet }: { chips: number; onBet(amount: number): void }) {
  const [amount, setAmount] = useState(MIN_BET);
  const [fresh, setFresh] = useState(true);
  const add = (n: number) => {
    setAmount(fresh ? n : amount + n);
    setFresh(false);
  };
  return (
    <>
      <p className="font-semibold">{t('Wie viel setzt du?')}</p>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {CHIPS.map(([n, color]) => (
          <button key={n} type="button" className="bj-chip" style={{ '--chip': color } as CSSProperties} disabled={(fresh ? 0 : amount) + n > chips} aria-label={t('{n} dazulegen', { n })} onClick={() => add(n)}>{n}</button>
        ))}
        <button type="button" className="btn px-3" aria-label={t('Alles setzen')} onClick={() => { setAmount(chips); setFresh(false); }}>{t('Alles')}</button>
      </div>
      <div className="flex w-full max-w-md gap-2">
        <button type="button" className="btn px-3" aria-label={t('Einsatz leeren')} disabled={fresh} onClick={() => { setAmount(MIN_BET); setFresh(true); }}>✕</button>
        <button type="button" className="btn btn-primary flex-1 text-lg" onClick={() => onBet(amount)}>{t('{n} setzen', { n: amount })}</button>
      </div>
    </>
  );
}
