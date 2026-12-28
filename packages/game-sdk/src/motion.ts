import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import './motion.css';

/** Wer am Gerät „weniger Bewegung“ eingestellt hat, sieht alles sofort am Ziel. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Mitte und Breite eines Elements, gemessen ohne laufende Animationen */
interface Place { x: number; y: number; w: number }

function placeIn(root: HTMLElement, el: HTMLElement): Place {
  const corner = (from: HTMLElement) => {
    let x = 0;
    let y = 0;
    for (let e: HTMLElement | null = from; e; e = e.offsetParent as HTMLElement | null) {
      x += e.offsetLeft + (e === from ? 0 : e.clientLeft);
      y += e.offsetTop + (e === from ? 0 : e.clientTop);
    }
    return [x, y] as const;
  };
  const [rx, ry] = corner(root);
  const [x, y] = corner(el);
  return { x: x - rx + el.offsetWidth / 2, y: y - ry + el.offsetHeight / 2, w: el.offsetWidth };
}

const FLY_MS = 480;
const SHIFT_MS = 300;
const STAGGER_MS = 75;
const EASE = 'cubic-bezier(0.3, 0.7, 0.25, 1)';

/** Bogen von einem Punkt zum Platz des Elements. Nutzt translate/scale/rotate und lässt das transform aus dem CSS in Ruhe. */
function arc(dx: number, dy: number, scale: number, turn: boolean): Keyframe[] {
  const lift = Math.min(38, Math.hypot(dx, dy) * 0.14);
  const flip = (deg: number) => (turn ? { rotate: `y ${deg}deg` } : {});
  return [
    { translate: `${dx}px ${dy}px`, scale: `${scale}`, zIndex: 30, ...flip(180) },
    { translate: `${dx / 2}px ${dy / 2 - lift}px`, scale: `${((1 + scale) / 2) * 1.08}`, zIndex: 30, ...flip(90) },
    { translate: '0px 0px', scale: '1', zIndex: 30, ...flip(0) },
  ];
}

/**
 * Lässt Karten und Steine zu ihrem neuen Platz gleiten, statt zu springen.
 *
 * - data-flip="schlüssel": Wechselt das Element den Platz, gleitet es dorthin, auch wenn es an anderer Stelle neu entsteht (Hand -> Tisch).
 * - data-from="ort": Ein ganz neues Element kommt vom Element mit data-spot="ort" geflogen.
 * - data-turn: Dabei dreht es sich von der Rückseite (::after) auf die Vorderseite.
 *
 * Die Rückgabe setzt einen Startpunkt von Hand, z. B. die Stelle, an der ein gezogener Stein losgelassen wurde.
 */
export function useFlip(root: RefObject<HTMLElement | null>) {
  const before = useRef<{ width: number; places: Map<string, Place> } | null>(null);
  const starts = useRef(new Map<string, { place: Place; until: number }>());

  useLayoutEffect(() => {
    const box = root.current;
    if (!box) return;
    const old = before.current?.width === box.offsetWidth ? before.current.places : null;
    const resized = before.current !== null && old === null;
    const places = new Map<string, Place>();
    const spots = new Map<string, Place | null>();
    const spot = (name: string) => {
      if (!spots.has(name)) {
        const el = box.querySelector<HTMLElement>(`[data-spot="${CSS.escape(name)}"]`);
        spots.set(name, el && placeIn(box, el));
      }
      return spots.get(name);
    };
    const start = (key: string) => {
      const hit = starts.current.get(key);
      starts.current.delete(key);
      return hit && hit.until > performance.now() ? hit.place : undefined;
    };
    let fresh = 0;
    for (const el of box.querySelectorAll<HTMLElement>('[data-flip]')) {
      const key = el.dataset.flip!;
      const now = placeIn(box, el);
      places.set(key, now);
      if (calm() || resized) continue;
      const last = old?.get(key);
      if (last && Math.hypot(last.x - now.x, last.y - now.y) < 2) continue;
      const source = last ? undefined : el.dataset.from;
      const from = start(key) ?? last ?? (source && (start(`spot:${source}`) ?? spot(source)));
      if (!from) continue;
      // Ist das Element noch unterwegs, geht es von dort weiter, wo man es gerade sieht.
      const [tx = 0, ty = 0] = last ? getComputedStyle(el).translate.split(' ').map((v) => Number.parseFloat(v) || 0) : [];
      const far = !last || Math.abs(from.w - now.w) > 2;
      const turn = !last && el.dataset.turn !== undefined;
      const timing: KeyframeAnimationOptions = {
        duration: far ? FLY_MS : SHIFT_MS,
        delay: last ? 0 : Math.min(fresh++, 14) * STAGGER_MS,
        easing: EASE,
        fill: 'backwards',
      };
      for (const a of el.getAnimations()) if (a.id === 'flip') a.cancel();
      const frames = far
        ? arc(from.x + tx - now.x, from.y + ty - now.y, now.w ? from.w / now.w : 1, turn)
        : [{ translate: `${from.x + tx - now.x}px ${from.y + ty - now.y}px` }, { translate: '0px 0px' }];
      el.animate(frames, { ...timing, id: 'flip' });
      // Offene Steine erst zeigen, wenn sie losfliegen; sonst lägen sie sichtbar auf dem Stapel.
      if (!last && !turn && timing.delay) el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1 }], { ...timing, id: 'flip' });
      if (turn) el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { ...timing, id: 'flip', pseudoElement: '::after' });
    }
    before.current = { width: box.offsetWidth, places };
  });

  return (key: string, el: Element | null) => {
    const box = root.current?.getBoundingClientRect();
    if (!box || !el) return;
    const r = el.getBoundingClientRect();
    starts.current.set(key, { place: { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, w: r.width }, until: performance.now() + 2000 });
  };
}

/** Schickt ein Bild ohne Bedeutung über den Tisch, z. B. eine verdeckte Karte zu einer anderen Person. */
export function fly(root: HTMLElement | null, from: string, to: string, className: string, delay = 0) {
  const find = (name: string) => root?.querySelector(`[data-spot="${CSS.escape(name)}"]`);
  const a = find(from)?.getBoundingClientRect();
  const b = find(to)?.getBoundingClientRect();
  if (!a?.width || !b?.width || calm() || document.hidden) return;
  const el = document.createElement('span');
  el.className = `fly ${className}`;
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { left: `${b.left + b.width / 2 - a.width / 2}px`, top: `${b.top + b.height / 2 - a.height / 2}px`, width: `${a.width}px`, height: `${a.height}px` });
  document.body.append(el);
  const frames = arc(a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2, 1, false);
  frames[1] = { ...frames[1], opacity: 1 };
  frames[2] = { ...frames[2], scale: '0.35', opacity: 0.4 };
  const flight = el.animate(frames, { duration: FLY_MS, delay, easing: EASE, fill: 'both' });
  flight.onfinish = flight.oncancel = () => el.remove();
}

type Positions = Record<string, number>;
const same = (a: Positions, b: Positions) => Object.keys(b).every((k) => a[k] === b[k]) && Object.keys(a).length === Object.keys(b).length;

/**
 * Lässt Figuren Feld für Feld laufen. Bis sie angekommen sind, bleibt die übrige Ansicht (Geld, Knöpfe) auf dem alten Stand.
 * step liefert aus der gezeigten Stellung und dem Ziel die nächste Stellung.
 */
export function useWalk<V>(view: V, positions: (view: V) => Positions, step: (shown: Positions, target: Positions) => Positions, ms: number) {
  const target = positions(view);
  const [{ at, done }, set] = useState({ at: target, done: true });
  const held = useRef(view);
  const arrived = same(at, target);
  const walking = !arrived || !done;
  const latest = useRef({ target, step });
  latest.current = { target, step };
  useEffect(() => {
    if (!walking) held.current = view;
  });
  useEffect(() => {
    if (!walking) return;
    const next = () => {
      const { target: goal, step: go } = latest.current;
      set(arrived ? { at, done: true } : calm() ? { at: goal, done: true } : { at: go(at, goal), done: false });
    };
    // Der erste Schritt beginnt sofort, jeder weitere, wenn der vorige fertig ist.
    const timer = setTimeout(next, done ? 0 : ms);
    return () => clearTimeout(timer);
  }, [at, done, walking, arrived, ms]);
  return { shown: walking ? held.current : view, at, walking };
}

/** Zählt sichtbar von der alten zur neuen Zahl. */
export function useCount(value: number, ms = 600) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    if (calm() || document.hidden) {
      current.current = value;
      setShown(value);
      return;
    }
    const begin = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const p = Math.min(1, Math.max(0, now - begin) / ms);
      current.current = Math.round(from + (value - from) * (1 - (1 - p) ** 3));
      setShown(current.current);
      if (p < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}
