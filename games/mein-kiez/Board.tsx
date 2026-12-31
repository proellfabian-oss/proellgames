import type { GameBoardProps } from '@spiele/game-sdk';
import { Dice, useRoll } from '@spiele/game-sdk/dice';
import { t, tMessage } from '@spiele/game-sdk/i18n';
import { useCount, useWalk } from '@spiele/game-sdk/motion';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import './board.css';
import { FIELDS, HOTEL, JAIL, JAIL_FEE, STATION_RENT, STREETS, TOKENS, WORKS_FACTOR } from './board-data.ts';
import { canBuild, canManage, canMortgage, canRedeem, canSell, currentOf, housePrice, mortgageOf, type Move, priceOf, redeemPrice, rentOf, type View } from './logic.ts';
import { Scene } from './Scene.tsx';
import { groupColor, TradeEditor, TradeOffer } from './Trade.tsx';

/** Feldnummer -> Rasterplatz: Start unten rechts, dann im Uhrzeigersinn wie beim Original */
const place = (i: number): [row: number, col: number] => (i <= 10 ? [10, 10 - i] : i < 20 ? [20 - i, 0] : i <= 30 ? [0, i - 20] : [i - 30, 10]);
const sideOf = (i: number) => (i % 10 === 0 ? 'corner' : (['bottom', 'left', 'top', 'right'] as const)[Math.floor(i / 10)]);
/** Eckfelder sind etwas größer als die anderen. Muss zum Raster in board.css passen. */
const CORNER = 1.25;
const center = (n: number) => ((n === 0 ? CORNER / 2 : n === 10 ? 9 + CORNER * 1.5 : CORNER + n - 0.5) / (9 + 2 * CORNER)) * 100;

const STEP_MS = 190;
/** Versatz in % der Figur, wenn mehrere auf einem Feld stehen */
const spots: [number, number][] = [[-24, -24], [24, 24], [-24, 24], [24, -24], [0, 0], [0, -40], [0, 40], [-40, 0]];

export default function Board({ view: live, players, you, result, sendMove, playSound, serverNow }: GameBoardProps<View, Move>) {
  const { shown: rolled, rolling } = useRoll(live);
  /** Ein Feld nach dem anderen, bei weiten Wegen in Zweierschritten; in den Häfn geht es ohne Umweg. */
  const step = (shown: Record<string, number>, target: Record<string, number>) =>
    Object.fromEntries(Object.entries(target).map(([id, to]) => {
      const from = shown[id] ?? to;
      const ahead = (to - from + FIELDS.length) % FIELDS.length;
      if (ahead === 0 || (to === JAIL && rolled.jail[id] !== undefined)) return [id, to];
      return [id, (from + (ahead >= 37 ? -1 : ahead > 12 ? 2 : 1) + FIELDS.length) % FIELDS.length];
    }));
  const { shown: view, at, walking } = useWalk(rolled, (v) => v.position, step, STEP_MS);
  const busy = rolling || walking;
  const [open, setOpen] = useState<number | null>(null);
  const [trading, setTrading] = useState(false);
  const current = currentOf(view);
  const playing = !result && !!you && view.order.includes(you) && !view.out.includes(you);
  const myTurn = playing && current === you;
  const name = (id: string) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? '?'));
  const seat = (id: string) => view.order.indexOf(id);
  const alive = view.order.filter((id) => !view.out.includes(id) && at[id] !== undefined);
  const shown = open ?? view.auction?.field ?? (view.phase === 'buy' ? view.position[current]! : null);
  const latest = view.log.at(-1) ?? 'Servus und Merhaba in Linz!';
  const total = rolled.dice ? rolled.dice[0] + rolled.dice[1] : 0;
  const moving = current === you ? t('Du ziehst {n} Felder weiter …', { n: total }) : t('{name} zieht {n} Felder weiter …', { name: name(current), n: total });

  const heard = useRef(live.rolls);
  useEffect(() => {
    if (heard.current !== live.rolls) playSound('dice');
    heard.current = live.rolls;
  }, [live.rolls, playSound]);
  const steps = JSON.stringify(at);
  const seen = useRef(steps);
  useEffect(() => {
    if (seen.current !== steps) playSound('step');
    seen.current = steps;
  }, [steps, playSound]);
  const built = Object.values(view.lots).reduce((n, l) => n + l.houses, 0);
  const houses = useRef(built);
  useEffect(() => {
    if (built > houses.current) playSound('place');
    houses.current = built;
  }, [built, playSound]);
  useEffect(() => setOpen(null), [view.rolls]);
  const mayTrade = playing && !busy && canManage(view, you!) && view.debts.length === 0 && view.phase !== 'buy';
  useEffect(() => {
    if (!mayTrade) setTrading(false);
  }, [mayTrade]);

  return (
    <div className="mk">
      <div className="mk-frame">
        <div className="mk-board" role="group" aria-label={t('Spielfeld')}>
          {FIELDS.map((field, i) => {
            const lot = view.lots[i];
            const here = alive.filter((id) => at[id] === i);
            const [row, col] = place(i);
            return (
              <button
                key={i}
                type="button"
                className="mk-field board-cell"
                style={{ gridRow: row + 1, gridColumn: col + 1, ...(field.kind === 'street' && { '--street': STREETS[field.street]!.color }) } as CSSProperties}
                data-side={sideOf(i)}
                data-open={shown === i}
                data-here={!result && at[current] === i}
                data-mortgaged={lot?.mortgaged}
                aria-label={[t(field.name), lot && t('gehört {name}', { name: name(lot.owner) }), !!lot?.houses && buildingName(lot.houses), here.length > 0 && t('hier: {names}', { names: here.map(name).join(', ') })].filter(Boolean).join(', ')}
                onClick={() => setOpen(open === i ? null : i)}
              >
                <span className="mk-icon" aria-hidden="true">{field.icon}</span>
                {!lot && priceOf(i) > 0 && <span className="mk-price">{priceOf(i)}</span>}
                {field.kind === 'street' && (
                  <span className="mk-street">{lot && (lot.houses === HOTEL ? <i data-hotel="" /> : Array.from({ length: lot.houses }, (_, k) => <i key={k} />))}</span>
                )}
                {lot && <span key={lot.owner} className={`mk-owner mk-p${seat(lot.owner)}`} />}
              </button>
            );
          })}
          <div className="mk-center">
            <Scene />
            <Dice values={live.dice} count={2} rolls={live.rolls} rolling={rolling} canRoll={myTurn && !busy && view.phase === 'roll' && view.debts.length === 0 && !view.trade} onRoll={() => sendMove({ type: 'roll' })} />
            {shown !== null && !busy ? (
              <div key={`feld-${shown}`} className="mk-note mk-deed"><Deed view={view} field={shown} you={you} name={name} /></div>
            ) : (
              <div key={busy ? 'zug' : `${view.rolls}-${latest}`} className={`mk-note ${!busy && /^(Tratschfunk|Hauspost)/.test(latest) ? 'mk-card' : ''}`}>
                <p className="line-clamp-6 text-sm leading-snug" aria-live="polite">{rolling ? t('Die Würfel rollen …') : walking ? moving : tMessage(latest)}</p>
              </div>
            )}
          </div>
          <div className="mk-layer" aria-hidden="true">
            {alive.map((id) => {
              const [row, col] = place(at[id]!);
              const group = alive.filter((o) => at[o] === at[id]);
              const [dx, dy] = group.length > 1 ? spots[group.indexOf(id)]! : [0, 0];
              return (
                <span
                  key={id}
                  className={`mk-piece mk-p${seat(id)}`}
                  data-current={id === current}
                  data-hop={at[id]! % 2}
                  data-jail={view.jail[id] !== undefined}
                  style={{ '--step': `${STEP_MS}ms`, left: `${center(col)}%`, top: `${center(row)}%`, translate: `${dx - 50}% ${dy - 50}%`, scale: group.length > 1 ? '0.8' : '1' } as CSSProperties}
                >
                  <span className="mk-token">{TOKENS[seat(id)]}</span>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mx-auto mt-2 w-full max-w-xl short:mt-0">
        {!result && !busy && (trading ? (
          <TradeEditor view={view} you={you!} name={name} onCancel={() => setTrading(false)} onOffer={(move) => { sendMove(move); setTrading(false); }} />
        ) : (
          <Actions view={view} you={playing ? you : null} name={name} open={open} send={sendMove} now={serverNow} trade={mayTrade ? () => setTrading(true) : null} />
        ))}
        {!result && busy && <p className="grid min-h-12 place-items-center font-semibold">{current === you ? '…' : t('{name} ist dran', { name: name(current) })}</p>}
        <ul className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 short:grid-cols-2">
          {view.order.map((id, i) => {
            const out = view.out.includes(id);
            return (
              <li key={id} aria-current={(!result && id === current) || undefined} className={`min-w-0 rounded-xl border-2 px-2 py-1 ${!result && id === current ? 'border-accent bg-surface' : 'border-line'} ${out ? 'opacity-50' : ''}`}>
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={`mk-token flex-none mk-p${i}`}>{TOKENS[i]}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name(id)}{view.jail[id] !== undefined && ' 🔒'}{view.passes[id]!.length > 0 && ' 🎟️'}</span>
                  <span className="mk-money font-display font-bold tabular-nums" title={t('Vermögen: {n}', { n: view.wealth[id]! })}>{out ? t('raus') : <Money value={view.money[id]!} playSound={playSound} />}</span>
                </div>
                <div className="mk-lots" aria-hidden="true">
                  {FIELDS.map((_, f) => view.lots[f]?.owner === id && <i key={f} style={{ background: groupColor(f) }} data-mortgaged={view.lots[f].mortgaged} />)}
                </div>
              </li>
            );
          })}
        </ul>
        {playing && <Stop view={view} you={you!} send={sendMove} />}
        {view.log.length > 1 && (
          <ul className="mt-2 space-y-0.5 text-sm text-muted" aria-label={t('Verlauf')}>
            {[...view.log].reverse().slice(shown === null ? 1 : 0).map((line, i) => <li key={`${view.rolls}-${i}`}>{tMessage(line)}</li>)}
          </ul>
        )}
      </div>
    </div>
  );
}

const buildingName = (houses: number) => (houses === HOTEL ? t('Hotel') : t('Häuser: {n}', { n: houses }));

interface ActionsProps {
  view: View;
  /** null beim Zuschauen */
  you: string | null;
  name(id: string): string;
  open: number | null;
  send(move: Move): void;
  now(): number;
  trade: (() => void) | null;
}
/** Was gerade zu tun ist. Genau eine Sache steht im Vordergrund. */
function Actions({ view, you, name, open, send, now, trade }: ActionsProps) {
  const current = currentOf(view);
  const row = (children: ReactNode) => <div className="flex flex-wrap gap-2 [&>*]:flex-1">{children}</div>;
  const text = (children: ReactNode) => <p className="grid min-h-12 place-items-center text-center font-semibold" aria-live="polite">{children}</p>;

  if (view.auction) return <Auction view={view} auction={view.auction} you={you} name={name} send={send} now={now} />;
  if (view.trade) return <TradeOffer trade={view.trade} you={you} name={name} send={send} now={now} />;
  const [debt] = view.debts;
  if (debt && debt.from !== you) return text(t('{name} muss Geld beschaffen …', { name: name(debt.from) }));
  if (!you || (!debt && current !== you)) return text(t('{name} ist dran', { name: name(current) }));

  const mine = open !== null && view.lots[open]?.owner === you && canManage(view, you) && (
    <>
      {canBuild(view, you, open) && <button type="button" className="btn" onClick={() => send({ type: 'build', field: open })}>{t(view.lots[open]!.houses === HOTEL - 1 ? 'Hotel bauen (−{n})' : 'Haus bauen (−{n})', { n: housePrice(open) })}</button>}
      {canSell(view, you, open) && <button type="button" className="btn" onClick={() => send({ type: 'sell', field: open })}>{t('Verkaufen (+{n})', { n: housePrice(open) / 2 })}</button>}
      {canMortgage(view, you, open) && <button type="button" className="btn" onClick={() => send({ type: 'mortgage', field: open })}>{t('Hypothek (+{n})', { n: mortgageOf(open) })}</button>}
      {canRedeem(view, you, open) && <button type="button" className="btn" onClick={() => send({ type: 'redeem', field: open })}>{t('Auslösen (−{n})', { n: redeemPrice(open) })}</button>}
    </>
  );
  if (debt) {
    return (
      <>
        <p className="mb-2 text-center">{t('Du musst {n} Schilira zahlen, dir fehlen {m}. Tippe auf deine Orte, um Häuser zu verkaufen oder Hypotheken aufzunehmen.', { n: debt.amount, m: debt.amount - view.money[you]! })}</p>
        {row(<>{mine}<button type="button" className="btn btn-primary" onClick={() => send({ type: 'raise' })}>{t('Geld automatisch beschaffen')}</button></>)}
      </>
    );
  }
  if (view.phase === 'buy') {
    const price = priceOf(view.position[you]!);
    return (
      <>
        {row(<>
          {mine}
          <button type="button" className="btn" onClick={() => send({ type: 'auction' })}>{t('Versteigern')}</button>
          <button type="button" className="btn btn-primary" disabled={view.money[you]! < price} onClick={() => send({ type: 'buy' })}>{t('Kaufen ({n})', { n: price })}</button>
        </>)}
      </>
    );
  }
  const deal = trade && view.order.length - view.out.length > 1 && <button type="button" className="btn" onClick={trade}>{t('Handeln')}</button>;
  if (view.phase === 'end') {
    return <>{row(<>{mine}{deal}<button type="button" className="btn btn-primary" onClick={() => send({ type: 'end' })}>{t('Zug beenden')}</button></>)}</>;
  }
  const jailed = view.jail[you];
  return (
    <>
      {text(jailed !== undefined ? t('Du sitzt im Häfn. Versuch {n} von 3: Würfle einen Pasch.', { n: jailed + 1 }) : t(view.doubles > 0 ? 'Pasch! Tippe noch einmal auf die Würfel' : 'Du bist dran: Tippe auf die Würfel'))}
      {row(<>
        {mine}
        {jailed !== undefined && view.passes[you]!.length > 0 && <button type="button" className="btn" onClick={() => send({ type: 'pass' })}>{t('Freikarte zeigen')}</button>}
        {jailed !== undefined && view.money[you]! >= JAIL_FEE && <button type="button" className="btn" onClick={() => send({ type: 'bail' })}>{t('{n} zahlen', { n: JAIL_FEE })}</button>}
        {deal}
      </>)}
    </>
  );
}

function Auction({ view, auction, you, name, send, now }: { view: View; auction: NonNullable<View['auction']>; you: string | null; name(id: string): string; send(move: Move): void; now(): number }) {
  const { field, bid, by, passed } = auction;
  const may = !!you && !passed.includes(you) && by !== you;
  return (
    <div className="grid gap-2 text-center">
      <p aria-live="polite">
        <strong>{t('Versteigerung: {name}', { name: t(FIELDS[field]!.name) })}</strong> <Clock until={auction.until} now={now} />
        <br />{by ? t('Höchstes Gebot: {n} von {name}', { n: bid, name: name(by) }) : t('Noch kein Gebot')}
      </p>
      {may ? (
        <div className="grid grid-cols-4 gap-2">
          {[10, 50, 100].map((n) => <button key={n} type="button" className="btn btn-primary px-1" disabled={bid + n > view.money[you]!} onClick={() => send({ type: 'bid', field, amount: bid + n })}>{bid + n}</button>)}
          <button type="button" className="btn px-1" onClick={() => send({ type: 'leave' })}>{t('Passen')}</button>
        </div>
      ) : you && <p className="grid min-h-12 place-items-center font-semibold">{by === you ? t('Du bietest am meisten.') : t('Du bist ausgestiegen.')}</p>}
    </div>
  );
}

export function Clock({ until, now }: { until: number; now(): number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.ceil((until - now()) / 1000));
  return <span role="timer" aria-label={t('Noch {n} Sekunden', { n: left })} className={`font-display font-bold tabular-nums ${left <= 5 ? 'text-danger' : 'text-muted'}`}>{left}</span>;
}

/** Früher aufhören: Erst wenn alle Menschen zustimmen, wird abgerechnet. */
function Stop({ view, you, send }: { view: View; you: string; send(move: Move): void }) {
  const [asking, setAsking] = useState(false);
  const people = view.order.filter((id) => !view.out.includes(id) && !view.bots.includes(id));
  const ready = view.stop.includes(you);
  return (
    <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-sm">
      {asking && !ready ? (
        <>
          <span>{t('Jetzt aufhören? Es gewinnt das größte Vermögen.')}</span>
          <button type="button" className="btn min-h-10 py-1" onClick={() => setAsking(false)}>{t('Weiterspielen')}</button>
          <button type="button" className="btn btn-danger min-h-10 py-1" onClick={() => { setAsking(false); send({ type: 'stop', yes: true }); }}>{t('Ja, abrechnen')}</button>
        </>
      ) : (
        <button type="button" className="btn min-h-10 py-1 text-muted" aria-pressed={ready} onClick={() => (ready ? send({ type: 'stop', yes: false }) : setAsking(true))}>
          {ready ? t('Doch weiterspielen') : t('Abrechnen')}{view.stop.length > 0 && ` (${view.stop.length}/${people.length})`}
        </button>
      )}
    </div>
  );
}

function Money({ value, playSound }: { value: number; playSound(name: 'coin'): void }) {
  const shown = useCount(value);
  const [change, setChange] = useState({ value, by: 0, n: 0 });
  // Änderung schon beim Zeichnen merken, damit sie zusammen mit der neuen Zahl erscheint
  if (change.value !== value) setChange({ value, by: value - change.value, n: change.n + 1 });
  useEffect(() => {
    if (change.by > 0) playSound('coin');
  }, [change.n, change.by, playSound]);
  return (
    <>
      {shown}
      {change.n > 0 && <span key={change.n} className="mk-delta" data-minus={change.by < 0} aria-hidden="true">{change.by > 0 ? `+${change.by}` : `−${-change.by}`}</span>}
    </>
  );
}

/** Besitzkarte des Feldes */
function Deed({ view, field, you, name }: { view: View; field: number; you: string | null; name(id: string): string }) {
  const f = FIELDS[field]!;
  const lot = view.lots[field];
  const price = priceOf(field);
  return (
    <>
      <strong className="font-display leading-tight">{t(f.name)}</strong>
      {f.kind === 'street' && <span className="rounded-full px-2 text-xs font-semibold text-white" style={{ background: STREETS[f.street]!.color }}>{t(STREETS[f.street]!.name)}</span>}
      {price > 0 && (
        <p className="text-sm leading-snug">
          {lot ? <>{lot.owner === you ? t('Gehört dir') : t('Gehört {name}', { name: name(lot.owner) })}{lot.mortgaged ? ` · ${t('Hypothek')}` : lot.houses > 0 && ` · ${buildingName(lot.houses)}`}</> : <>{t('Preis:')} <b>{price}</b></>}
          {lot && !lot.mortgaged && f.kind !== 'works' && <> · {t('Miete:')} <b>{rentOf(view, field)}</b></>}
        </p>
      )}
      {f.kind === 'street' && (
        <table className="mk-rents">
          <tbody>
            <tr>{[t('leer'), '1', '2', '3', '4', t('Hotel')].map((h) => <th key={h}>{h}</th>)}</tr>
            <tr>{f.rent.map((n, i) => <td key={i} data-now={lot && !lot.mortgaged && lot.houses === i}>{n}</td>)}</tr>
          </tbody>
        </table>
      )}
      {f.kind === 'street' && <p className="text-xs text-muted">{t('Haus: {n} · Hypothek: {m}', { n: housePrice(field), m: mortgageOf(field) })}</p>}
      {f.kind === 'station' && <p className="text-xs">{t('Miete mit 1 bis 4 Bahnhöfen: {list}', { list: STATION_RENT.join(', ') })}</p>}
      {f.kind === 'works' && <p className="text-xs">{t('Miete: Wurf mal {n}, mit beiden Werken mal {m}', { n: WORKS_FACTOR[0]!, m: WORKS_FACTOR[1]! })}</p>}
      <p className={`text-xs italic leading-tight ${price > 0 ? 'mk-joke' : ''}`}>{tMessage(f.info)}</p>
    </>
  );
}
