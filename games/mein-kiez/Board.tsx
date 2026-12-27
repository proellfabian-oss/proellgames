import type { GameBoardProps } from '@spiele/game-sdk';
import { Dice, useRoll } from '@spiele/game-sdk/dice';
import { useEffect, useRef, useState } from 'react';
import './board.css';
import { FIELDS, LEVEL_FACTOR, STREETS } from './board-data.ts';
import { expandCost, type Move, ownsStreet, rentOf, type View } from './logic.ts';

/** Feldnummer -> Rasterplatz, im Uhrzeigersinn ab links oben */
const place = (i: number) => {
  const [row, col] = i < 7 ? [0, i] : i < 14 ? [i - 7, 7] : i < 21 ? [7, 21 - i] : [28 - i, 0];
  return { gridRow: row + 1, gridColumn: col + 1 };
};

export default function Board({ view: live, players, you, result, sendMove, playSound }: GameBoardProps<View, Move>) {
  const { shown: view, rolling } = useRoll(live);
  const [open, setOpen] = useState<number | null>(null);
  const current = view.order[view.turn]!;
  const myTurn = !result && current === you;
  const name = (id: string) => (id === you ? 'Du' : (players.find((p) => p.id === id)?.name ?? '?'));
  const seat = (id: string) => view.order.indexOf(id);
  const deciding = view.phase === 'buy' || view.phase === 'expand';
  const at = view.position[current]!;
  const shown = open ?? (deciding ? at : null);

  const heard = useRef(live.rolls);
  useEffect(() => {
    if (heard.current !== live.rolls) playSound('dice');
    heard.current = live.rolls;
  }, [live.rolls, playSound]);
  const seen = useRef(view.rolls);
  useEffect(() => {
    if (seen.current !== view.rolls) playSound('place');
    seen.current = view.rolls;
    setOpen(null);
  }, [view.rolls, playSound]);

  return (
    <div className="mk">
      <div className="mk-board" role="group" aria-label="Spielfeld">
        {FIELDS.map((field, i) => {
          const shop = view.shops[i];
          const here = view.order.filter((id) => view.position[id] === i && !view.out.includes(id));
          return (
            <button
              key={i}
              type="button"
              className="mk-field board-cell"
              style={place(i)}
              data-open={shown === i}
              aria-label={`${field.name}${shop ? `, gehört ${name(shop.owner)}` : ''}${here.length ? `, hier: ${here.map(name).join(', ')}` : ''}`}
              onClick={() => setOpen(open === i ? null : i)}
            >
              {field.kind === 'shop' && <span className="mk-street" style={{ background: STREETS[field.street]!.color }} />}
              <span className="mk-icon" aria-hidden="true">{field.icon}</span>
              {shop && <span className={`mk-owner mk-p${seat(shop.owner)}`}>{Array.from({ length: shop.level }, (_, k) => <i key={k} />)}</span>}
              <span className="mk-tokens" data-many={here.length > 2}>{here.map((id) => <span key={id} className={`mk-token mk-p${seat(id)}`}>{seat(id) + 1}</span>)}</span>
            </button>
          );
        })}
        <div className="mk-center">
          <Dice values={live.dice} count={2} rolls={live.rolls} rolling={rolling} canRoll={myTurn && !rolling && view.phase === 'roll'} onRoll={() => sendMove({ type: 'roll' })} />
          {shown !== null && !rolling ? (
            <Details view={view} field={shown} name={name} />
          ) : (
            <>
              <span className="text-sm text-muted">Runde {view.round} von {view.rounds}</span>
              <p className="line-clamp-4 text-sm leading-snug" aria-live="polite">{rolling ? 'Die Würfel rollen …' : (view.log.at(-1) ?? 'Willkommen im Viertel!')}</p>
            </>
          )}
        </div>
      </div>

      <div className="mx-auto mt-2 w-full max-w-xl short:mt-0">
        {!result && (
          <div className="flex gap-2">
            {myTurn && deciding && !rolling ? (
              <>
                <button type="button" className="btn flex-1" onClick={() => sendMove({ type: 'skip' })}>Nein danke</button>
                <button type="button" className="btn btn-primary flex-1" onClick={() => sendMove({ type: view.phase as 'buy' | 'expand' })}>
                  {view.phase === 'buy' ? `Kaufen (${priceOf(at)})` : `Ausbauen (${expandCost(at)})`}
                </button>
              </>
            ) : (
              <p className="grid min-h-12 flex-1 place-items-center text-center font-semibold" aria-live="polite">
                {!myTurn ? `${name(current)} ist dran` : rolling ? '…' : 'Du bist dran: Tippe auf die Würfel'}
              </p>
            )}
          </div>
        )}
        <ul className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 short:grid-cols-2">
          {view.order.map((id, i) => {
            const out = view.out.includes(id);
            return (
              <li key={id} aria-current={(!result && id === current) || undefined} className={`flex min-w-0 items-center gap-1.5 rounded-xl border-2 px-2 py-1 ${!result && id === current ? 'border-accent bg-surface' : 'border-line'} ${out ? 'opacity-50' : ''}`}>
                <span className={`mk-token flex-none mk-p${i}`}>{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name(id)}</span>
                <span className="font-display font-bold tabular-nums" title={`Vermögen: ${view.wealth[id]}`}>{out ? 'raus' : view.money[id]}</span>
              </li>
            );
          })}
        </ul>
        {view.log.length > 1 && (
          <ul className="mt-2 space-y-0.5 text-sm text-muted" aria-label="Verlauf">
            {[...view.log].reverse().slice(shown === null ? 1 : 0).map((line, i) => <li key={`${view.rolls}-${i}`}>{line}</li>)}
          </ul>
        )}
      </div>
    </div>
  );
}

const priceOf = (field: number) => {
  const f = FIELDS[field]!;
  return f.kind === 'shop' ? STREETS[f.street]!.price : 0;
};

function Details({ view, field, name }: { view: View; field: number; name(id: string): string }) {
  const f = FIELDS[field]!;
  if (f.kind !== 'shop') {
    return (
      <>
        <strong className="font-display text-lg leading-tight">{f.name}</strong>
        <p className="text-sm leading-snug">{f.info}</p>
      </>
    );
  }
  const shop = view.shops[field];
  const street = STREETS[f.street]!;
  return (
    <>
      <strong className="font-display text-lg leading-tight">{f.name}</strong>
      <span className="rounded-full px-2.5 text-sm font-semibold text-white" style={{ background: street.color }}>{street.name}</span>
      <p className="text-sm leading-snug">
        {shop ? (
          <>
            Gehört {shop.owner && name(shop.owner) === 'Du' ? 'dir' : name(shop.owner)}
            {shop.level > 0 && `, Stufe ${shop.level}`}
            <br />Miete: <b>{rentOf(view, field)}</b>{ownsStreet(view, shop.owner, f.street) && ' (ganze Straße)'}
          </>
        ) : (
          <>Preis: <b>{street.price}</b></>
        )}
      </p>
      <p className="text-xs text-muted short:hidden">Miete je Stufe: {LEVEL_FACTOR.map((x) => Math.round(street.price * 0.2) * x).join(', ')}<br />Ausbau: {expandCost(field)}</p>
    </>
  );
}
