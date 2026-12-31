import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react';
import { t } from '../i18n.ts';
import { calm } from '../motion.ts';
import './drawing.css';
import { COLORS, decode, encode, ERASER, HEIGHT, inkOf, MAX_INK, MAX_PART, type Point, SIZES, type Stroke, WIDTH } from './strokes.ts';

// Zeichenfläche und Uhr für alle Spiele, in denen gezeichnet wird
const SEND_MS = 220;
type DrawMove = ({ type: 'draw'; turn: number } & Stroke) | { type: 'undo' | 'clear'; turn: number };

export function useSeconds(until: number, now: () => number) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((until - now()) / 1000));
}

/** Zeichnet höchstens limit Punkte. */
function paint(canvas: HTMLCanvasElement | null, strokes: Stroke[], limit = Number.POSITIVE_INFINITY) {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  const width = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio));
  if (canvas.width !== width) {
    canvas.width = width;
    canvas.height = Math.round((width * HEIGHT) / WIDTH);
  }
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.lineCap = ctx.lineJoin = 'round';
  let left = limit;
  for (const stroke of strokes) {
    if (left <= 0) return;
    const points = decode(stroke.points.slice(0, Math.min(stroke.points.length, left * 4)));
    left -= points.length;
    ctx.strokeStyle = COLORS[stroke.color]!;
    ctx.lineWidth = SIZES[stroke.size]!;
    ctx.beginPath();
    ctx.moveTo(...points[0]!);
    // Durch die Mittelpunkte gezogen wirkt die Linie rund statt eckig.
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i]!;
      const [nx, ny] = points[i + 1]!;
      ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    ctx.lineTo(...points.at(-1)!);
    ctx.stroke();
  }
}

/** Das Bild der anderen. Neue Striche wachsen gleichmäßig, obwohl sie in Stücken ankommen. */
export function Picture({ strokes }: { strokes: Stroke[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef<number | null>(null);
  useEffect(() => {
    const total = inkOf(strokes) / 4;
    // Wer mittendrin dazukommt, sieht das Bild sofort.
    if (shown.current === null || calm() || document.hidden) shown.current = total;
    shown.current = Math.min(shown.current, total);
    let frame = 0;
    const draw = () => {
      paint(canvas.current, strokes, Math.ceil(shown.current!));
      if (shown.current! >= total) return;
      shown.current = Math.min(total, shown.current! + Math.max(0.6, (total - shown.current!) * 0.07));
      frame = requestAnimationFrame(draw);
    };
    draw();
    const resize = new ResizeObserver(() => paint(canvas.current, strokes, Math.ceil(shown.current!)));
    resize.observe(canvas.current!);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, [strokes]);
  return <canvas ref={canvas} role="img" aria-label={t('Zeichenfläche')} />;
}

/** Zeichenfläche mit Werkzeug. Eigene Striche erscheinen sofort und gehen in kleinen Stücken an den Server. */
export function Easel({ turn, strokes: drawn, sendMove }: { turn: number; strokes: Stroke[]; sendMove(move: DrawMove): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>(drawn.map((s) => ({ ...s })));
  const nextId = useRef(Math.max(-1, ...drawn.map((s) => s.id)) + 1);
  const pointer = useRef<number | null>(null);
  const last = useRef<Point>([0, 0]);
  const waiting = useRef('');
  const [color, setColor] = useState(0);
  const [size, setSize] = useState(1);
  const [count, setCount] = useState(strokes.current.length);

  const flush = useRef(() => {});
  flush.current = () => {
    const stroke = strokes.current.at(-1);
    while (stroke && waiting.current) {
      sendMove({ type: 'draw', turn, id: stroke.id, color: stroke.color, size: stroke.size, points: waiting.current.slice(0, MAX_PART) });
      waiting.current = waiting.current.slice(MAX_PART);
    }
  };
  useEffect(() => {
    const timer = setInterval(() => flush.current(), SEND_MS);
    const resize = new ResizeObserver(() => paint(canvas.current, strokes.current));
    resize.observe(canvas.current!);
    return () => {
      clearInterval(timer);
      resize.disconnect();
    };
  }, []);

  function add(e: { clientX: number; clientY: number }, first = false) {
    const r = canvas.current!.getBoundingClientRect();
    const p: Point = [((e.clientX - r.left) / r.width) * WIDTH, ((e.clientY - r.top) / r.height) * HEIGHT];
    if (!first && Math.hypot(p[0] - last.current[0], p[1] - last.current[1]) < 7) return;
    if (inkOf(strokes.current) >= MAX_INK - 4) return;
    last.current = p;
    const code = encode([p]);
    strokes.current.at(-1)!.points += code;
    waiting.current += code;
  }
  function down(e: ReactPointerEvent) {
    if (pointer.current !== null || e.button !== 0) return;
    e.preventDefault();
    if (inkOf(strokes.current) >= MAX_INK - 4) return;
    flush.current();
    canvas.current!.setPointerCapture(e.pointerId);
    pointer.current = e.pointerId;
    strokes.current.push({ id: nextId.current++, color, size, points: '' });
    add(e, true);
    paint(canvas.current, strokes.current);
    setCount(strokes.current.length);
  }
  function move(e: ReactPointerEvent) {
    if (e.pointerId !== pointer.current) return;
    const steps = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const p of steps.length ? steps : [e]) add(p);
    paint(canvas.current, strokes.current);
  }
  function up(e: ReactPointerEvent) {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    flush.current();
  }
  function edit(type: 'undo' | 'clear') {
    flush.current();
    pointer.current = null;
    if (type === 'undo') strokes.current.pop();
    else strokes.current = [];
    sendMove({ type, turn });
    paint(canvas.current, strokes.current);
    setCount(strokes.current.length);
  }

  return (
    <>
      <div className="zr-paper" data-mine="true">
        <canvas ref={canvas} role="img" aria-label={t('Zeichenfläche')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      </div>
      <div className="zr-tools">
        {COLORS.map((c, i) => (
          <button key={c} type="button" className="zr-color" aria-pressed={color === i} aria-label={i === ERASER ? t('Radierer') : t('Farbe {n}', { n: i + 1 })} onClick={() => setColor(i)}>
            {i === ERASER ? <span aria-hidden="true">🧽</span> : <i style={{ background: c }} />}
          </button>
        ))}
        {SIZES.map((s, i) => (
          <button key={s} type="button" className="zr-size" aria-pressed={size === i} aria-label={t('Strichstärke {n}', { n: i + 1 })} onClick={() => setSize(i)}>
            <i style={{ width: `${4 + i * 6}px`, height: `${4 + i * 6}px` }} />
          </button>
        ))}
        <button type="button" className="zr-act font-semibold" disabled={count === 0} aria-label={t('Rückgängig')} title={t('Rückgängig')} onClick={() => edit('undo')}><span aria-hidden="true">↩️</span></button>
        <button type="button" className="zr-act font-semibold" disabled={count === 0} aria-label={t('Alles löschen')} title={t('Alles löschen')} onClick={() => edit('clear')}><span aria-hidden="true">🗑️</span></button>
      </div>
    </>
  );
}
