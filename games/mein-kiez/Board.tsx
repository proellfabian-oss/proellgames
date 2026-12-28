import type { GameBoardProps } from '@spiele/game-sdk';
import { Dice, useRoll } from '@spiele/game-sdk/dice';
import { t, tMessage } from '@spiele/game-sdk/i18n';
import { useCount, useWalk } from '@spiele/game-sdk/motion';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import './board.css';
import { FIELDS, LEVEL_FACTOR, LEVEL_NAMES, MAX_LEVEL, STREETS, TOKENS } from './board-data.ts';
import { expandCost, type Move, ownsStreet, rentOf, type View } from './logic.ts';
import { Scene } from './Scene.tsx';

/** Feldnummer -> Rasterplatz, im Uhrzeigersinn ab links oben */
const place = (i: number) => {
  const [row, col] = i < 7 ? [0, i] : i < 14 ? [i - 7, 7] : i < 21 ? [7, 21 - i] : [28 - i, 0];
  return { gridRow: row + 1, gridColumn: col + 1 };
};

const STEP_MS = 190;
/** Versatz in % des Feldes, wenn mehrere Figuren darauf stehen */
const spots: [number, number][] = [[-22, -20], [22, -20], [-22, 20], [22, 20], [0, 0], [0, -32]];
/** Gelaufen wird immer vorwärts, ein Feld nach dem anderen. */
const step = (shown: Record<string, number>, target: Record<string, number>) =>
  Object.fromEntries(Object.entries(target).map(([id, to]) => {
    const from = shown[id] ?? to;
    return [id, from === to ? to : (from + 1) % FIELDS.length];
  }));

export default function Board({ view: live, players, you, result, sendMove, playSound }: GameBoardProps<View, Move>) {
  const { shown: rolled, rolling } = useRoll(live);
  const { shown: view, at, walking } = useWalk(rolled, (v) => v.position, step, STEP_MS);
  const busy = rolling || walking;
  const [open, setOpen] = useState<number | null>(null);
  const current = view.order[view.turn]!;
  const myTurn = !result && current === you;
  const name = (id: string) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? '?'));
  const seat = (id: string) => view.order.indexOf(id);
  const deciding = view.phase === 'buy' || view.phase === 'expand';
  const alive = view.order.filter((id) => !view.out.includes(id) && at[id] !== undefined);
  const field = view.position[current]!;
  const shown = open ?? (deciding ? field : null);
  const latest = view.log.at(-1) ?? 'Servus und Merhaba im Grätzel!';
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
  useEffect(() => setOpen(null), [view.rolls]);

  return (
    <div className="mk">
      <div className="mk-frame">
        <div className="mk-board" role="group" aria-label={t('Spielfeld')}>
          {FIELDS.map((field, i) => {
            const shop = view.shops[i];
            const here = alive.filter((id) => at[id] === i);
            return (
              <button
                key={i}
                type="button"
                className="mk-field board-cell"
                style={{ ...place(i), ...(field.kind === 'shop' && { '--street': STREETS[field.street]!.color }) } as CSSProperties}
                data-open={shown === i}
                data-here={!result && at[current] === i}
                data-corner={i % 7 === 0}
                aria-label={[t(field.name), shop && t('gehört {name}', { name: name(shop.owner) }), here.length > 0 && t('hier: {names}', { names: here.map(name).join(', ') })].filter(Boolean).join(', ')}
                onClick={() => setOpen(open === i ? null : i)}
              >
                {field.kind === 'shop' && <span className="mk-street" />}
                <span className="mk-icon" aria-hidden="true">{field.icon}</span>
                {shop ? (
                  <span key={shop.owner} className={`mk-owner mk-p${seat(shop.owner)}`}>
                    {shop.level === MAX_LEVEL ? <i data-palace="" /> : Array.from({ length: shop.level }, (_, k) => <i key={k} />)}
                  </span>
                ) : (
                  field.kind === 'shop' && <span className="mk-price">{priceOf(i)}</span>
                )}
              </button>
            );
          })}
          <div className="mk-center">
            <Scene />
            <Dice values={live.dice} count={2} rolls={live.rolls} rolling={rolling} canRoll={myTurn && !busy && view.phase === 'roll'} onRoll={() => sendMove({ type: 'roll' })} />
            {shown !== null && !busy ? (
              <div key={`feld-${shown}`} className="mk-note flex flex-col items-center gap-0.5"><Details view={view} field={shown} you={you} name={name} /></div>
            ) : (
              <div key={busy ? 'zug' : `${view.rolls}-${view.log.length}-${latest}`} className={`mk-note ${!busy && latest.startsWith('Tratschfunk') ? 'mk-card' : ''}`}>
                <span className="block text-xs text-muted">{t('Runde {n} von {total}', { n: view.round, total: view.rounds })} · {t('Trinkgeld-Glas: {n}', { n: view.pot ?? 0 })}</span>
                <p className="line-clamp-4 text-sm leading-snug" aria-live="polite">{rolling ? t('Die Würfel rollen …') : walking ? moving : tMessage(latest)}</p>
              </div>
            )}
          </div>
          <div className="mk-layer" aria-hidden="true">
            {alive.map((id) => {
              const { gridRow, gridColumn } = place(at[id]!);
              const group = alive.filter((o) => at[o] === at[id]);
              const [dx, dy] = group.length > 1 ? spots[group.indexOf(id)]! : [0, 0];
              return (
                <span
                  key={id}
                  className={`mk-piece mk-p${seat(id)}`}
                  data-current={id === current}
                  data-hop={at[id]! % 2}
                  style={{ '--step': `${STEP_MS}ms`, left: `calc((100% + 2px) / 8 * ${gridColumn - 1})`, top: `calc((100% + 2px) / 8 * ${gridRow - 1})`, translate: `${dx}% ${dy}%`, scale: group.length > 1 ? '0.72' : '1' } as CSSProperties}
                >
                  <span className="mk-token">{TOKENS[seat(id)]}</span>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mx-auto mt-2 w-full max-w-xl short:mt-0">
        {!result && (
          <div className="flex gap-2">
            {myTurn && deciding && !busy ? (
              <>
                <button type="button" className="btn flex-1" onClick={() => sendMove({ type: 'skip' })}>{t('Nein danke')}</button>
                <button type="button" className="btn btn-primary flex-1" onClick={() => sendMove({ type: view.phase as 'buy' | 'expand' })}>
                  {view.phase === 'buy' ? t('Kaufen ({n})', { n: priceOf(field) }) : t('Ausbauen ({n})', { n: expandCost(field) })}
                </button>
              </>
            ) : (
              <p className="grid min-h-12 flex-1 place-items-center text-center font-semibold" aria-live="polite">
                {!myTurn ? t('{name} ist dran', { name: name(current) }) : busy ? '…' : t('Du bist dran: Tippe auf die Würfel')}
              </p>
            )}
          </div>
        )}
        <ul className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 short:grid-cols-2">
          {view.order.map((id, i) => {
            const out = view.out.includes(id);
            return (
              <li key={id} aria-current={(!result && id === current) || undefined} className={`flex min-w-0 items-center gap-1.5 rounded-xl border-2 px-2 py-1 ${!result && id === current ? 'border-accent bg-surface' : 'border-line'} ${out ? 'opacity-50' : ''}`}>
                <span className={`mk-token flex-none mk-p${i}`}>{TOKENS[i]}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name(id)}</span>
                <span className="mk-money font-display font-bold tabular-nums" title={t('Vermögen: {n}', { n: view.wealth[id]! })}>{out ? t('raus') : <Money value={view.money[id]!} playSound={playSound} />}</span>
              </li>
            );
          })}
        </ul>
        {view.log.length > 1 && (
          <ul className="mt-2 space-y-0.5 text-sm text-muted" aria-label={t('Verlauf')}>
            {[...view.log].reverse().slice(shown === null ? 1 : 0).map((line, i) => <li key={`${view.rolls}-${i}`}>{tMessage(line)}</li>)}
          </ul>
        )}
      </div>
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

const priceOf = (field: number) => {
  const f = FIELDS[field]!;
  return f.kind === 'shop' ? STREETS[f.street]!.price : 0;
};

function Details({ view, field, you, name }: { view: View; field: number; you: string | null; name(id: string): string }) {
  const f = FIELDS[field]!;
  if (f.kind !== 'shop') {
    return (
      <>
        <strong className="font-display text-lg leading-tight">{t(f.name)}</strong>
        <p className="text-sm leading-snug">{tMessage(f.info)}</p>
      </>
    );
  }
  const shop = view.shops[field];
  const street = STREETS[f.street]!;
  return (
    <>
      <strong className="font-display text-lg leading-tight">{t(f.name)}</strong>
      <span className="rounded-full px-2.5 text-sm font-semibold text-white" style={{ background: street.color }}>{t(street.name)}</span>
      <p className="text-sm leading-snug">
        {shop ? (
          <>
            {shop.owner === you ? t('Gehört dir') : t('Gehört {name}', { name: name(shop.owner) })}
            {` · ${t(LEVEL_NAMES[shop.level]!)}`}
            <br />{t('Miete:')} <b>{rentOf(view, field)}</b>{ownsStreet(view, shop.owner, f.street) && ` ${t('(ganze Straße)')}`}
          </>
        ) : (
          <>{t('Preis:')} <b>{street.price}</b></>
        )}
      </p>
      <p className="text-xs italic leading-tight short:hidden">{t(f.info)}</p>
      <p className="text-xs text-muted short:hidden">{t('Miete je Stufe: {list}', { list: LEVEL_FACTOR.map((x) => Math.round(street.price * 0.2) * x).join(', ') })}<br />{t('Ausbau: {n}', { n: expandCost(field) })}</p>
    </>
  );
}
