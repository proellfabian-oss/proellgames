import type { GameBoardProps } from '@spiele/game-sdk';
import { getLang, LANGUAGES, t } from '@spiele/game-sdk/i18n';
import { calm } from '@spiele/game-sdk/motion';
import { type FormEvent, type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react';
import './board.css';
import type { Move, View } from './logic.ts';
import { COLORS, decode, encode, ERASER, HEIGHT, inkOf, MAX_INK, MAX_PART, type Point, SIZES, type Stroke, WIDTH } from './strokes.ts';

type Props = GameBoardProps<View, Move>;
const SEND_MS = 220;
const mineOf = (words: [string, string, string]) => words[Object.keys(LANGUAGES).indexOf(getLang())] ?? words[0];

export default function Board(props: Props) {
  const { view, players, you, result, sendMove, serverNow, playSound } = props;
  const name = (id: string) => (id === you ? t('Du') : (players.find((p) => p.id === id)?.name ?? '?'));
  const drawing = !result && you === view.drawer;
  const playing = !!you && view.order.includes(you);
  const left = useSeconds(view.until, serverNow);
  const total = { choose: 15, draw: 80, reveal: 6, over: 1 }[view.phase];

  const solved = useRef(view.solved.length);
  useEffect(() => {
    if (view.solved.length > solved.current) playSound('coin');
    solved.current = view.solved.length;
  }, [view.solved.length, playSound]);
  useEffect(() => {
    if (view.phase === 'choose' && drawing) playSound('turn');
  }, [view.phase, view.turn, drawing, playSound]);

  const title = view.phase === 'choose' || result ? '' : view.phase === 'reveal'
    ? t('Es war: {word}', { word: mineOf(view.word!) })
    : drawing ? t('Zeichne: {word}', { word: mineOf(view.word!) }) : view.word ? mineOf(view.word) : null;

  return (
    <div className="zr" data-drawing={drawing && view.phase === 'draw'}>
      <div>
        <div className="flex min-h-8 items-baseline justify-between gap-3 short:min-h-0">
          {title === null ? (
            <strong className="zr-word zr-hint" aria-label={t('Gesuchter Begriff: {hint}', { hint: mineOf(view.hint!) })}>{mineOf(view.hint!)}</strong>
          ) : <strong className="zr-word">{title || (result ? '' : t('Bild {n} von {total}', { n: view.turn, total: view.turns }))}</strong>}
          {!result && <span className="flex-none text-sm text-muted">{view.phase === 'choose' ? '' : `${view.turn}/${view.turns} · `}<b role="timer" aria-label={t('Noch {n} Sekunden', { n: left })} className="font-display text-lg tabular-nums text-text">{left}</b></span>}
        </div>
        {!result && <div className="zr-time" data-late={view.phase === 'draw' && left <= 10}><i style={{ width: `${Math.min(100, (left / total) * 100)}%` }} /></div>}
        {drawing && view.phase === 'draw' ? <Easel key={view.turn} view={view} sendMove={sendMove} /> : (
          <div className="zr-paper">
            <Picture key={view.turn} strokes={view.strokes} />
            {view.phase === 'choose' && !result && (
              <div className="zr-over">
                {view.choices ? (
                  <>
                    <p className="text-lg font-semibold">{t('Was möchtest du zeichnen?')}</p>
                    {view.choices.map((w, i) => <button key={w[0]} type="button" className="btn btn-primary w-56 max-w-full" onClick={() => sendMove({ type: 'choose', turn: view.turn, word: i })}>{mineOf(w)}</button>)}
                  </>
                ) : <p className="text-lg font-semibold">{t('{name} sucht einen Begriff aus …', { name: name(view.drawer) })}</p>}
              </div>
            )}
          </div>
        )}
      </div>

      <div>
        {!drawing && view.phase === 'draw' && playing && !result && (
          view.solved.includes(you) ? <p className="mt-2 text-center font-semibold">{t('Richtig! Warte auf die anderen.')}</p> : <GuessForm key={view.turn} view={view} sendMove={sendMove} />
        )}
        {view.phase === 'reveal' && view.solved.length === 0 && <p className="mt-2 text-center">{t('Niemand hat es erraten.')}</p>}
        {view.phase === 'reveal' && !!you && !drawing && !!view.gained[you] && <p className="mt-2 text-center font-semibold">{t('Richtig! Du bekommst {n} Punkte.', { n: view.gained[you] })}</p>}
        <ul className="zr-log" aria-live="polite">
          {view.guesses.map((g, i) => ({ ...g, i })).reverse().map((g) => (
            <li key={`${view.turn}-${g.i}`} data-right={g.right} data-near={g.near}>
              {g.right ? (g.by === you ? t('Du hast es erraten!') : t('{name} hat es erraten!', { name: name(g.by) })) : <><b>{name(g.by)}:</b> {g.text}{g.near && <em> · {t('Knapp daneben!')}</em>}</>}
            </li>
          ))}
        </ul>
        {view.phase === 'draw' && view.guesses.length === 0 && <p className="text-center text-sm text-muted">{t('Tipps erscheinen hier.')}</p>}
        {!result && (
          <ul className="mt-2 flex flex-wrap justify-center gap-1.5">
            {[...view.order].sort((a, b) => view.totals[b]! - view.totals[a]!).map((id) => (
              <li key={id} aria-current={id === view.drawer || undefined} className={`flex max-w-44 items-center gap-1.5 rounded-xl border-2 px-2 py-0.5 text-sm ${id === view.drawer ? 'border-accent bg-surface' : 'border-line'}`}>
                {id === view.drawer && <span role="img" aria-label={t('{name} zeichnet', { name: name(id) })}>✏️</span>}
                {view.solved.includes(id) && <span aria-hidden="true">✅</span>}
                <span className="truncate font-semibold">{name(id)}</span>
                <b className="font-display tabular-nums">{view.totals[id]}</b>
                {view.phase === 'reveal' && !!view.gained[id] && <span className="zr-plus">+{view.gained[id]}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function useSeconds(until: number, now: () => number) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((until - now()) / 1000));
}

function GuessForm({ view, sendMove }: Pick<Props, 'view' | 'sendMove'>) {
  const [text, setText] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    sendMove({ type: 'guess', turn: view.turn, text });
    setText('');
  }
  return (
    <form className="mt-2 flex gap-2" onSubmit={submit}>
      <input className="field" value={text} onChange={(e) => setText(e.target.value)} maxLength={40} placeholder={t('Was ist das?')} aria-label={t('Was ist das?')} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="send" />
      <button className="btn btn-primary flex-none">{t('Raten')}</button>
    </form>
  );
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
function Picture({ strokes }: { strokes: Stroke[] }) {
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
function Easel({ view, sendMove }: Pick<Props, 'view' | 'sendMove'>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>(view.strokes.map((s) => ({ ...s })));
  const nextId = useRef(Math.max(-1, ...view.strokes.map((s) => s.id)) + 1);
  const pointer = useRef<number | null>(null);
  const last = useRef<Point>([0, 0]);
  const waiting = useRef('');
  const [color, setColor] = useState(0);
  const [size, setSize] = useState(1);
  const [count, setCount] = useState(strokes.current.length);
  const { turn } = view;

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
