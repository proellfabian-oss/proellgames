import { type MouseEvent, type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react';

/** Was gezogen wird: ein Stein vom Brett, der oberste vom Stapel oder der abgelegte Stein der Person davor */
export type Source = { from: 'rack' | 'stock' | 'offer'; tile: number | null };

const START_PX = 6;

/**
 * Ziehen mit Finger, Stift und Maus. Ziele tragen das Attribut data-drop.
 * Ohne Bewegung bleibt es ein normales Antippen.
 */
export function useDrag(accepts: (source: Source, target: string) => boolean, onDrop: (source: Source, target: string) => void) {
  const [drag, setDrag] = useState<{ source: Source; over: string | null; width: number } | null>(null);
  const ghost = useRef<HTMLSpanElement>(null);
  const moved = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  // Immer die neueste Fassung, denn während des Ziehens kann sich die Partie ändern.
  const latest = useRef({ accepts, onDrop });
  latest.current = { accepts, onDrop };
  useEffect(() => () => stop.current?.(), []);

  function start(e: ReactPointerEvent, source: Source) {
    if (e.button !== 0 || !e.isPrimary) return;
    stop.current?.();
    moved.current = false;
    const id = e.pointerId;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const lift = e.pointerType === 'mouse' ? 0.5 : 0.85; // unter dem Finger wäre der Stein nicht zu sehen
    const width = Math.max(38, e.currentTarget.querySelector('.ok-tile')?.getBoundingClientRect().width ?? 38);
    let over: string | null = null;

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (!moved.current && Math.hypot(ev.clientX - x0, ev.clientY - y0) < START_PX) return;
      const target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-drop]')?.dataset.drop ?? null;
      const next = target !== null && latest.current.accepts(source, target) ? target : null;
      if (!moved.current || next !== over) setDrag({ source, over: next, width });
      moved.current = true;
      over = next;
      const put = () => {
        if (ghost.current) ghost.current.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px) translate(-50%, ${-lift * 100}%) scale(1.12)`;
      };
      put();
      requestAnimationFrame(put); // beim ersten Mal entsteht das Element erst jetzt
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      stop.current?.();
      if (ev.type === 'pointerup' && moved.current && over !== null) latest.current.onDrop(source, over);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    stop.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      stop.current = null;
      setDrag(null);
    };
  }

  /** Nach dem Ziehen löst der Browser oft noch einen Klick aus; der darf nichts bewirken. */
  function onClickCapture(e: MouseEvent) {
    if (!moved.current) return;
    moved.current = false;
    e.stopPropagation();
  }
  return { drag, ghost, start, onClickCapture };
}
