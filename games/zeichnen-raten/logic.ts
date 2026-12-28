import type { BotLevel, GameContext, GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';
import { doodle } from './doodles.ts';
import { COLORS, inkOf, MAX_INK, MAX_PART, SIZES, type Stroke } from './strokes.ts';
import { DOODLED, WORDS } from './words.ts';

// Hier anpassen
const CHOOSE_MS = 15_000;
const DRAW_MS = 80_000;
const REVEAL_MS = 6_000;
/** Ab so vielen Personen zeichnet jede nur einmal statt zweimal. */
const SHORT_FROM = 6;
/** Bei diesem Anteil der Zeit wird je ein Buchstabe verraten. */
const HINTS_AT = [0.5, 0.75];
const POINTS = { guess: 50, speed: 100, drawer: 60 };
export const MAX_GUESS = 40;

const turn = z.int();
const moveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('choose'), turn, word: z.int().min(0).max(2) }),
  z.object({
    type: z.literal('draw'),
    turn,
    /** Dieselbe Nummer wie der letzte Strich: Der Strich geht weiter. */
    id: z.int().min(0).max(100_000),
    color: z.int().min(0).max(COLORS.length - 1),
    size: z.int().min(0).max(SIZES.length - 1),
    points: z.string().max(MAX_PART).regex(/^([0-9a-v]{4})+$/),
  }),
  z.object({ type: z.literal('undo'), turn }),
  z.object({ type: z.literal('clear'), turn }),
  z.object({ type: z.literal('guess'), turn, text: z.string().max(200) }),
]);
export type Move = z.infer<typeof moveSchema>;

export interface Guess { by: string; text: string; right: boolean; near: boolean }
export interface State {
  order: string[];
  bots: string[];
  /** Wer danach noch zeichnet */
  queue: string[];
  phase: 'choose' | 'draw' | 'reveal' | 'over';
  turn: number;
  turns: number;
  drawer: string;
  /** Nummern in WORDS */
  choices: number[];
  word: number | null;
  used: number[];
  strokes: Stroke[];
  started: number;
  until: number;
  hints: number;
  /** Zufallszahlen für die verratenen Buchstaben */
  lots: number[];
  guesses: Guess[];
  solved: string[];
  /** Punkte dieser Runde */
  gained: Record<string, number>;
  totals: Record<string, number>;
}

type Triple = [de: string, en: string, tr: string];
export interface View {
  order: string[];
  phase: State['phase'];
  turn: number;
  turns: number;
  drawer: string;
  choices: Triple[] | null;
  /** Nur für die zeichnende Person, wer es erraten hat, und beim Auflösen */
  word: Triple | null;
  /** Je Sprache: "_" für jeden verdeckten Buchstaben */
  hint: Triple | null;
  strokes: Stroke[];
  until: number;
  guesses: { by: string; text: string | null; right: boolean; near: boolean }[];
  solved: string[];
  gained: Record<string, number>;
  totals: Record<string, number>;
}

/** Vergleichsform: ohne Groß/klein, Akzente, Leer- und Bindestriche. ae/oe/ue gelten wie Umlaute. */
export function normalize(text: string): string {
  return text.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/ı/g, 'i')
    .normalize('NFD').replace(/[^a-z0-9]/g, '');
}
const loose = (text: string) => normalize(text).replace(/([aou])e/g, '$1');

/** Höchstens ein Buchstabe falsch, zu viel oder zu wenig */
export function almost(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || Math.max(a.length, b.length) < 4) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1);
}

function mask(word: string, state: State): string {
  const letters = [...word].flatMap((c, i) => (/\p{L}/u.test(c) ? [i] : []));
  const open = new Set<number>();
  for (const lot of state.lots.slice(0, letters.length > 3 ? state.hints : 0)) {
    const left = letters.filter((i) => !open.has(i));
    open.add(left[Math.floor(lot * left.length)]!);
  }
  return [...word].map((c, i) => (letters.includes(i) && !open.has(i) ? '_' : c)).join('');
}

function startTurn(state: State, ctx: GameContext) {
  const next = state.queue.shift();
  if (!next || state.order.length < 2) {
    state.phase = 'over';
    return;
  }
  // Bots bekommen nur Begriffe, für die sie eine Zeichnung haben.
  const range = state.bots.includes(next) ? DOODLED : WORDS.length;
  const pool = Array.from({ length: range }, (_, i) => i).filter((i) => !state.used.includes(i));
  Object.assign(state, {
    phase: 'choose', drawer: next, word: null, strokes: [], hints: 0, guesses: [], solved: [], gained: {},
    choices: Array.from({ length: 3 }, () => pool.splice(Math.floor(ctx.random() * pool.length), 1)[0]!),
    lots: HINTS_AT.map(() => ctx.random()), started: ctx.now, until: ctx.now + CHOOSE_MS,
  } satisfies Partial<State>);
  state.turn++;
}

function choose(state: State, index: number, now: number) {
  state.word = state.choices[index]!;
  state.used.push(state.word);
  state.phase = 'draw';
  state.started = now;
  state.until = now + DRAW_MS;
}

function finishTurn(state: State, now: number) {
  const others = state.order.filter((id) => id !== state.drawer).length;
  if (state.solved.length > 0 && others > 0) state.gained[state.drawer] = Math.round((POINTS.drawer * state.solved.length) / others);
  for (const [id, points] of Object.entries(state.gained)) if (id in state.totals) state.totals[id]! += points;
  state.phase = 'reveal';
  state.until = now + REVEAL_MS;
}
const allSolved = (state: State) => state.order.every((id) => id === state.drawer || state.solved.includes(id));

/** Wie oft Bots raten und ob sie auf die Hinweise achten. Das Bild selbst können sie nicht deuten. */
const GUESSING: Record<BotLevel, { often: number; hints: boolean; length: boolean }> = {
  leicht: { often: 0.1, hints: false, length: false },
  mittel: { often: 0.13, hints: false, length: true },
  schwer: { often: 0.2, hints: true, length: true },
};

export const zeichnenRaten: GameDefinition<State, Move, View> = {
  meta: {
    id: 'zeichnen-raten',
    name: 'Zeichnen und Raten',
    description: 'Eine Person zeichnet, alle anderen raten um die Wette.',
    rules: [
      'Reihum zeichnet eine Person. Sie wählt einen von drei Begriffen und zeichnet ihn mit Finger, Stift oder Maus. Buchstaben und Zahlen sind tabu.',
      `Alle anderen tippen gleichzeitig, was sie sehen. Dafür sind ${DRAW_MS / 1000} Sekunden Zeit. Nach einer Weile werden bis zu zwei Buchstaben verraten.`,
      'Groß und klein ist egal, und du darfst auf Deutsch, Englisch oder Türkisch raten.',
      `Je schneller du es errätst, desto mehr Punkte bekommst du: ${POINTS.guess} bis ${POINTS.guess + POINTS.speed}.`,
      `Wer zeichnet, bekommt bis zu ${POINTS.drawer} Punkte, je nachdem, wie viele es erraten.`,
      `Jede Person zeichnet zweimal, ab ${SHORT_FROM} Personen einmal. Danach gewinnt, wer die meisten Punkte hat.`,
    ],
    minPlayers: 2,
    maxPlayers: 10,
  },
  moveSchema,

  setup(ctx) {
    const order = ctx.players.map((p) => p.id);
    const queue = order.length >= SHORT_FROM ? [...order] : [...order, ...order];
    const state: State = {
      order, bots: ctx.players.filter((p) => p.bot).map((p) => p.id), queue, phase: 'choose', turn: 0, turns: queue.length, drawer: '', choices: [], word: null, used: [],
      strokes: [], started: 0, until: 0, hints: 0, lots: [], guesses: [], solved: [], gained: {}, totals: Object.fromEntries(order.map((id) => [id, 0])),
    };
    startTurn(state, ctx);
    return state;
  },

  applyMove(state, move, playerId, ctx) {
    if (!state.order.includes(playerId)) return { ok: false, error: 'Du spielst nicht mehr mit.' };
    // Nachzügler aus der vorigen Runde sind normal und werden still ignoriert.
    if (move.turn !== state.turn) return { ok: true, state };

    if (move.type === 'guess') {
      if (state.phase !== 'draw' || state.solved.includes(playerId)) return { ok: true, state };
      if (playerId === state.drawer) return { ok: false, error: 'Du zeichnest gerade, raten müssen die anderen.' };
      const text = move.text.replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim().slice(0, MAX_GUESS);
      if (!normalize(text)) return { ok: true, state };
      const words = WORDS[state.word!]!;
      const right = words.some((w) => normalize(w) === normalize(text) || loose(w) === loose(text));
      const near = !right && words.some((w) => almost(normalize(w), normalize(text)));
      state.guesses = [...state.guesses, { by: playerId, text, right, near }].slice(-40);
      if (right) {
        state.solved.push(playerId);
        state.gained[playerId] = POINTS.guess + Math.round(POINTS.speed * Math.max(0, Math.min(1, (state.until - ctx.now) / DRAW_MS)));
        if (allSolved(state)) finishTurn(state, ctx.now);
      }
      return { ok: true, state };
    }

    if (playerId !== state.drawer) return { ok: false, error: 'Gerade zeichnet jemand anderes.' };
    if (move.type === 'choose') {
      if (state.phase === 'choose') choose(state, move.word, ctx.now);
      return { ok: true, state };
    }
    if (state.phase !== 'draw') return { ok: true, state };
    if (move.type === 'undo') state.strokes.pop();
    else if (move.type === 'clear') state.strokes = [];
    else {
      if (inkOf(state.strokes) + move.points.length > MAX_INK) return { ok: false, error: 'Das Blatt ist voll. Nimm etwas zurück oder lösche es.' };
      const last = state.strokes.at(-1);
      if (last?.id === move.id) last.points += move.points;
      else state.strokes.push({ id: move.id, color: move.color, size: move.size, points: move.points });
    }
    return { ok: true, state };
  },

  viewFor(state, playerId) {
    const word = state.word === null ? null : WORDS[state.word]!;
    const drawing = playerId === state.drawer;
    const knows = state.phase === 'reveal' || state.phase === 'over' || drawing || (playerId !== null && state.solved.includes(playerId));
    return {
      order: state.order,
      phase: state.phase,
      turn: state.turn,
      turns: state.turns,
      drawer: state.drawer,
      choices: state.phase === 'choose' && drawing ? state.choices.map((i) => WORDS[i]!) : null,
      word: knows ? word : null,
      hint: word && (word.map((w) => mask(w, state)) as Triple),
      strokes: state.strokes,
      until: state.until,
      guesses: state.guesses.map((g) => ({ by: g.by, text: g.right && !knows ? null : g.text, right: g.right, near: g.near && g.by === playerId })),
      solved: state.solved,
      gained: state.phase === 'draw' ? {} : state.gained,
      totals: state.totals,
    };
  },

  getResult(state) {
    if (state.phase !== 'over') return null;
    const ranking = state.order.map((playerId) => ({ playerId, score: state.totals[playerId]! })).sort((a, b) => b.score - a.score);
    const winners = ranking.filter((r) => r.score === ranking[0]?.score).map((r) => r.playerId);
    return { winners: winners.length === ranking.length && ranking.length > 1 ? [] : winners, ranking };
  },

  nextTimer(state) {
    if (state.phase === 'over') return null;
    const hint = state.phase === 'draw' ? HINTS_AT[state.hints] : undefined;
    return hint === undefined ? state.until : state.started + DRAW_MS * hint;
  },
  onTimer(state, ctx) {
    if (state.phase === 'choose') choose(state, Math.floor(ctx.random() * 3), ctx.now);
    else if (state.phase === 'reveal') startTurn(state, ctx);
    else if (state.phase === 'draw') {
      if (state.hints < HINTS_AT.length && ctx.now < state.until) state.hints++;
      else finishTurn(state, ctx.now);
    }
    return state;
  },

  bot(view, playerId, { random, level }) {
    const { turn, phase } = view;
    if (playerId === view.drawer) {
      if (phase === 'choose') return { type: 'choose', turn, word: Math.floor(random() * 3) };
      const next = phase === 'draw' && view.word ? doodle(view.word[0])?.[view.strokes.length] : undefined;
      return next ? { type: 'draw', turn, ...next } : null;
    }
    if (phase !== 'draw' || !view.hint || view.strokes.length === 0 || view.solved.includes(playerId)) return null;
    const { often, hints, length } = GUESSING[level];
    if (random() > often) return null;
    const hint = view.hint[0];
    const tried = view.guesses.map((g) => g.text);
    const fits = WORDS.filter(([w]) => !tried.includes(w) && (!length || w.length === hint.length) && (!hints || [...hint].every((c, i) => c === '_' || c === w[i])));
    return fits.length ? { type: 'guess', turn, text: fits[Math.floor(random() * fits.length)]![0] } : null;
  },

  onPlayerLeft(state, playerId, ctx) {
    const without = (ids: string[]) => ids.filter((id) => id !== playerId);
    const before = state.queue.length;
    state.order = without(state.order);
    state.queue = without(state.queue);
    state.solved = without(state.solved);
    state.turns -= before - state.queue.length;
    delete state.totals[playerId];
    delete state.gained[playerId];
    if (state.order.length < 2) state.phase = 'over';
    else if (state.phase === 'choose' || state.phase === 'draw') {
      if (playerId === state.drawer) startTurn(state, ctx);
      else if (state.phase === 'draw' && allSolved(state)) finishTurn(state, ctx.now);
    }
    return state;
  },
};
