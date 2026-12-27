import type { GameBoardProps } from '@spiele/game-sdk';
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import './board.css';
import type { Move, View } from './logic.ts';
import { insert, layOut, type Rack, reconcile, refit, ROWS } from './rack.ts';
import { arrange, colorOf, type Feature, finishes, isOkey, kindOf, numberOf, okeyOf, pairUp, penalty, valueOf } from './tiles.ts';
import { useDrag } from './useDrag.ts';

const colorNames = ['Rot', 'Blau', 'Schwarz', 'Gelb'];
const featureNames: Record<Feature, string> = { okey: 'Okey abgelegt', paare: 'sieben Paare', farbe: 'eine Farbe' };
/** Zeichen je Farbe, damit die Steine auch ohne Farbsehen unterscheidbar sind. */
const marks: ReactNode[] = [
  <circle cx="8" cy="8" r="7" />, <path d="M8 1 15 15H1z" />, <rect x="2" y="2" width="12" height="12" />, <path d="M8 0 16 8 8 16 0 8z" />,
];

const kindName = (kind: number) => `${colorNames[colorOf(kind)]} ${numberOf(kind)}`;
const tileName = (tile: number, okey: number) => {
  const kind = kindOf(tile);
  return kind === null ? `Falscher Okey, zählt als ${kindName(okey)}` : `${kindName(kind)}${kind === okey ? ', Okey' : ''}`;
};

function Tile({ tile, okey, fresh }: { tile: number; okey: number; fresh?: boolean }) {
  const kind = kindOf(tile);
  const face = kind ?? okey;
  return (
    <span className={`ok-tile ok-c${colorOf(face)} ${fresh ? 'ok-fresh' : ''}`} data-okey={isOkey(tile, okey)}>
      {kind === null ? <>✽<small>{numberOf(okey)}</small></> : numberOf(kind)}
      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">{marks[colorOf(face)]}</svg>
    </span>
  );
}

const Bowl = () => (
  <svg viewBox="0 0 40 26" aria-hidden="true">
    <ellipse cx="20" cy="8" rx="18" ry="6" fill="#7c3f16" />
    <g fill="#ffd25e" stroke="#c98a00"><circle cx="14" cy="7" r="4" /><circle cx="22" cy="5.5" r="4" /><circle cx="28" cy="8" r="4" /></g>
    <path d="M2 8c0 10 8 16 18 16S38 18 38 8c-3 4-10 6-18 6S5 12 2 8z" fill="#c9722e" />
  </svg>
);

const wide = '(min-width: 640px)';
/** Plätze je Reihe des Steinbretts */
function useColumns() {
  const [columns, set] = useState(() => (matchMedia(wide).matches ? 13 : 10));
  useEffect(() => {
    const media = matchMedia(wide);
    const update = () => set(media.matches ? 13 : 10);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return columns;
}

/**
 * Gespielt wird gegen den Uhrzeigersinn: Die nächste Person sitzt rechts, die vorige links.
 * Jede legt in die Ecke rechts von sich ab. Index = Abstand in Zugreihenfolge.
 */
const seatPlaces = ['me', 'right', 'top', 'left'];
const pilePlaces = ['br', 'tr', 'tl', 'bl'];

export default function Board({ view, players, you, result, sendMove, playSound }: GameBoardProps<View, Move>) {
  const okey = okeyOf(view.indicator);
  const hand = view.hand;
  const current = view.order[view.turn]!;
  const myTurn = !result && current === you && (view.phase === 'draw' || view.phase === 'discard');
  const mayDraw = myTurn && view.phase === 'draw';
  const mayDiscard = myTurn && view.phase === 'discard';
  const name = (id: string) => (id === you ? 'Du' : (players.find((p) => p.id === id)?.name ?? '?'));

  // ---- Ordnung auf dem Brett
  const columns = useColumns();
  const [picked, setPicked] = useState<number | null>(null);
  const [saved, setSaved] = useState<{ round: number; columns: number; rack: Rack } | null>(null);
  const wanted = useRef<number | null>(null);
  const sorted = (by: 'melds' | 'pairs') => {
    const { groups, rest } = (by === 'melds' ? arrange : pairUp)(hand ?? [], okey);
    return layOut([...groups].sort((a, b) => b.length - a.length), rest.sort((a, b) => (valueOf(a, okey) ?? 99) - (valueOf(b, okey) ?? 99)), columns);
  };
  const handKey = hand?.join() ?? '';
  const rack = useMemo(() => {
    // Neue Partie: automatisch ordnen. Danach bestimmt die Person die Ordnung.
    if (saved?.round !== view.round) return sorted('melds');
    const same = saved.columns === columns ? saved.rack : refit(saved.rack, saved.columns, columns);
    return reconcile(same, hand ?? [], columns, wanted.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, handKey, view.round, view.indicator, columns]);
  useEffect(() => {
    if (saved?.round === view.round && saved.columns === columns && saved.rack.every((t, i) => t === rack[i])) return;
    wanted.current = null;
    setSaved({ round: view.round, columns, rack });
  }, [rack, saved, view.round, columns]);
  const setRack = (next: Rack) => setSaved({ round: view.round, columns, rack: next });

  const wins = useMemo(() => (hand && mayDiscard ? finishes(hand, okey) : []), [handKey, mayDiscard, okey]);
  const selected = picked !== null && hand?.includes(picked) ? picked : null;
  const win = wins.find((w) => w.tile === selected) ?? wins[0];

  const moves = Object.values(view.discards).reduce((n, d) => n + d.length, 0) * 200 + view.stock;
  const heard = useRef(moves);
  useEffect(() => {
    if (heard.current !== moves) playSound('place');
    heard.current = moves;
  }, [moves, playSound]);

  // ---- Züge, gleich für Ziehen und Antippen
  const offer = view.discards[view.previous]?.at(-1);
  function draw(from: 'stock' | 'discard', slot: number | null = null) {
    if (!mayDraw || (from === 'discard' && offer === undefined)) return;
    wanted.current = slot;
    sendMove({ type: 'draw', from });
  }
  function discard(tile: number) {
    if (!mayDiscard) return;
    setPicked(null);
    sendMove({ type: 'discard', tile });
  }
  const { drag, ghost, start, onClickCapture } = useDrag(
    ({ from, tile }, target) => {
      const onRack = target.startsWith('slot') || target === 'rack';
      if (from !== 'rack') return mayDraw && onRack;
      return target.startsWith('slot') || (mayDiscard && (target === 'finish' || (target === 'discard' && tile !== view.taken)));
    },
    ({ from, tile }, target) => {
      const slot = target.startsWith('slot') ? Number(target.slice(4)) : null;
      if (from !== 'rack') return draw(from === 'stock' ? 'stock' : 'discard', slot);
      setPicked(null);
      if (slot !== null) setRack(insert(rack, tile!, slot, columns));
      else if (target === 'discard') discard(tile!);
      else sendMove({ type: 'finish', tile: tile! });
    },
  );

  function tap(slot: number) {
    const tile = rack[slot]!;
    if (selected === null) return setPicked(tile);
    if (tile !== selected) setRack(insert(rack, selected, slot, columns));
    setPicked(null);
  }

  if (view.result) return <Reveal view={view} okey={okey} you={you} name={name} onReady={() => sendMove({ type: 'ready' })} />;

  const status = !myTurn
    ? `${name(current)} ist dran`
    : mayDraw
      ? offer === undefined ? 'Zieh einen Stein vom Stapel' : 'Zieh vom Stapel oder nimm links'
      : 'Leg einen Stein rechts ab';
  const n = view.order.length;
  const base = Math.max(0, view.order.indexOf(you ?? ''));
  const around = view.order.map((_, i) => view.order[(base + i) % n]!);

  return (
    <div className="ok" onClickCapture={onClickCapture}>
      <div className="ok-table">
        {around.map((id, i) => {
          const at = seatPlaces[i]!;
          return (
            <div key={id} className="ok-seat" data-at={at} style={{ gridArea: at }} aria-current={(!result && id === current) || undefined}>
              <b>{name(id)}</b>
              <span className="whitespace-nowrap">{view.points[id]} Punkte{view.shownBy === id && <span title="Hat die Gösterge gezeigt"> ★</span>}</span>
            </div>
          );
        })}

        {around.map((id, i) => {
          const at = pilePlaces[i]!;
          const pile = view.discards[id] ?? [];
          const top = pile.at(-1);
          const content = top === undefined ? <span className="ok-hole" /> : <Tile key={top} tile={top} okey={okey} fresh />;
          const look = { className: 'ok-pile', style: { gridArea: at }, 'data-at': at, 'data-many': pile.length > 1 };
          if (hand && id === you) {
            const ok = mayDiscard && selected !== null && selected !== view.taken;
            return (
              <button key={id} type="button" {...look} data-drop="discard" data-mine data-ok={mayDiscard && (drag?.source.from === 'rack' || ok)} data-over={drag?.over === 'discard'} aria-disabled={!ok} aria-label={selected === null ? 'Deine Ablage. Wähle zuerst einen Stein.' : `${tileName(selected, okey)} ablegen`} onClick={() => ok && discard(selected)}>
                {content}
                <span>{mayDiscard ? 'Ablegen' : 'Ablage'}</span>
              </button>
            );
          }
          if (hand && id === view.previous && myTurn && top !== undefined) {
            return (
              <button key={id} type="button" {...look} data-drag={mayDraw || undefined} data-ok={mayDraw} aria-disabled={!mayDraw} aria-label={`${tileName(top, okey)} von ${name(id)} nehmen`} onPointerDown={(e) => mayDraw && start(e, { from: 'offer', tile: top })} onClick={() => draw('discard')}>
                {content}
                <span>{mayDraw ? 'Nehmen' : ' '}</span>
              </button>
            );
          }
          return <div key={id} {...look} role="img" aria-label={`Ablage von ${name(id)}: ${top === undefined ? 'leer' : tileName(top, okey)}`}>{content}</div>;
        })}

        <div className="ok-mid" style={{ gridArea: 'mid' }} data-drop="finish" data-ok={drag?.source.from === 'rack' && mayDiscard} data-over={drag?.over === 'finish'}>
          <div className="ok-center">
            <button type="button" className="ok-pile ok-stock" data-drag={mayDraw || undefined} data-ok={mayDraw} aria-disabled={!mayDraw} aria-label={`Vom Stapel ziehen, noch ${view.stock} Steine`} onPointerDown={(e) => mayDraw && start(e, { from: 'stock', tile: null })} onClick={() => draw('stock')}>
              <span className="ok-tile ok-back">{view.stock}</span>
            </button>
            <span role="img" aria-label={`Gösterge ${tileName(view.indicator, okey)}. Okey ist ${kindName(okey)}`}><Tile tile={view.indicator} okey={okey} /></span>
          </div>
          {drag?.source.from === 'rack' && mayDiscard ? (
            <strong>Zum Beenden hierher</strong>
          ) : (
            <>
              <span>Okey: <b className="whitespace-nowrap">{kindName(okey)}</b><span className="opacity-80 short:block"> · {view.round}/{view.handsTotal}</span></span>
              <span className="ok-pot" role="img" aria-label={`Im Çanak: ${view.pot} Punkte`}><Bowl />{view.pot}</span>
            </>
          )}
        </div>
      </div>

      {hand && (
        <div className="ok-bottom">
          <div className="ok-bar">
            <button type="button" className="btn" aria-label="Nach Gruppen ordnen" onClick={() => setRack(sorted('melds'))}>Gruppen</button>
            {win ? (
              <button type="button" className="btn btn-primary" aria-label={`Beenden mit ${tileName(win.tile, okey)}`} onClick={() => sendMove({ type: 'finish', tile: win.tile })}>
                Beenden (−{penalty(win.features)}{win.features.length > 0 && ' + Çanak'})
              </button>
            ) : view.canShow ? (
              <button type="button" className="btn btn-primary" onClick={() => sendMove({ type: 'show' })}>Gösterge zeigen</button>
            ) : (
              <p aria-live="polite">{status}</p>
            )}
            <button type="button" className="btn" aria-label="Nach Paaren ordnen" onClick={() => setRack(sorted('pairs'))}>Paare</button>
          </div>
          <div className="ok-rack" data-drop="rack" role="group" aria-label="Dein Steinbrett">
            {Array.from({ length: ROWS }, (_, row) => (
              <div key={row} className="ok-row" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
                {rack.slice(row * columns, (row + 1) * columns).map((t, column) => {
                  const slot = row * columns + column;
                  const drop = { 'data-drop': `slot${slot}`, 'data-over': drag?.over === `slot${slot}` };
                  if (t === null && selected === null) return <span key={slot} className="ok-slot" {...drop} />;
                  return (
                    <button
                      key={slot}
                      type="button"
                      className="ok-slot board-cell"
                      {...drop}
                      data-drag={t !== null || undefined}
                      data-lifted={t !== null && drag?.source.tile === t && drag.source.from === 'rack'}
                      data-new={t !== null && t === view.drawn && myTurn}
                      aria-pressed={t !== null && t === selected}
                      aria-label={t === null ? `Freier Platz ${slot + 1}` : tileName(t, okey)}
                      onPointerDown={(e) => t !== null && start(e, { from: 'rack', tile: t })}
                      onClick={() => tap(slot)}
                    >
                      {t !== null && <Tile tile={t} okey={okey} />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {!hand && !result && <p className="mt-2 text-center font-semibold">{status}</p>}

      {drag && (
        <span ref={ghost} className="ok-ghost" style={{ '--ok-w': `${drag.width}px` } as CSSProperties}>
          {drag.source.tile === null ? <span className="ok-tile ok-back" /> : <Tile tile={drag.source.tile} okey={okey} />}
        </span>
      )}
    </div>
  );
}

function Reveal({ view, okey, you, name, onReady }: { view: View; okey: number; you: string | null; name(id: string): string; onReady(): void }) {
  const r = view.result!;
  const waiting = view.order.filter((id) => !view.ready.includes(id));
  const ready = !!you && view.ready.includes(you);
  return (
    <div className="ok">
      <div className="rounded-2xl border border-line bg-surface p-4 text-center">
        <p className="text-sm text-muted">Partie {view.round} von {view.handsTotal}</p>
        <h3 className="text-xl">{r.by === null ? 'Der Stapel ist leer' : `${name(r.by)} ${r.by === you ? 'beendest' : 'beendet'} die Partie`}</h3>
        {r.by === null ? (
          <p className="mt-1">Niemand gewinnt. Der Çanak bleibt stehen.</p>
        ) : (
          <>
            <p className="mt-1">
              {r.features.length > 0 && <strong>{r.features.map((f) => featureNames[f]).join(' + ')}: </strong>}
              Alle anderen verlieren {r.loss} Punkte.
            </p>
            <p className="mb-3 font-semibold">{r.pot > 0 ? `Dazu ${r.pot} ${r.pot === 1 ? 'Punkt' : 'Punkte'} aus dem Çanak!` : 'Der Çanak bleibt stehen.'}</p>
            <div className="ok-groups">
              {r.groups.map((g, i) => <span key={i} className="flex gap-0.5">{g.map((t) => <span key={t} role="img" aria-label={tileName(t, okey)}><Tile tile={t} okey={okey} /></span>)}</span>)}
            </div>
          </>
        )}
        <ul className="mx-auto mt-4 max-w-xs">
          {[...view.order].sort((a, b) => view.points[b]! - view.points[a]!).map((id) => (
            <li key={id} className="flex justify-between border-t border-line py-1.5"><span>{name(id)}</span><b>{view.points[id]} Punkte</b></li>
          ))}
        </ul>
        {view.phase === 'reveal' && view.hand && (
          <button type="button" className="btn btn-primary mt-3 w-full max-w-sm text-lg" disabled={ready} onClick={onReady}>
            {ready ? `Warten auf ${waiting.map(name).join(', ')}` : 'Nächste Partie'}
          </button>
        )}
      </div>
    </div>
  );
}
