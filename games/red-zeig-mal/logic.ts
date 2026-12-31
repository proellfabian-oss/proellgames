import type { BotLevel, GameContext, GameDefinition } from '@spiele/game-sdk';
import { almost, COLORS, doodle, DOODLED, inkOf, loose, mask, MAX_INK, MAX_PART, normalize, SIZES, type Stroke, WORDS } from '@spiele/game-sdk/drawing';
import { z } from 'zod';
import { EMOJIS, MIME, TALK, type Triple } from './cards.ts';

// Hier anpassen
export const PICK_MS = 20_000;
export const PLAY_MS = 60_000;
export const RECAP_MS = 8_000;
/** Nach so langer Zeit an einem Begriff wird je ein Buchstabe verraten, höchstens zwei. */
export const HINT_MS = 18_000;
const HINTS = 2;
export const SKIPS = 3;
export const MAX_TEXT = 80;
const MAX_CLUES = 12;

export const MODES = ['talk', 'mime', 'draw'] as const;
export type Mode = (typeof MODES)[number];
type Team = 0 | 1;
const DECKS: Record<Mode, Triple[]> = { talk: TALK, mime: MIME.map((m) => m.word), draw: WORDS };

/** turn ist die laufende Nummer des Begriffs. Nachzügler zum vorigen Begriff fallen dadurch auf. */
const turn = z.int();
const moveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pick'), turn, mode: z.enum(MODES) }),
  z.object({ type: z.literal('say'), turn, text: z.string().max(200) }),
  z.object({ type: z.literal('emoji'), turn, i: z.int().min(0).max(EMOJIS.length - 1) }),
  z.object({
    type: z.literal('draw'),
    turn,
    id: z.int().min(0).max(100_000),
    color: z.int().min(0).max(COLORS.length - 1),
    size: z.int().min(0).max(SIZES.length - 1),
    points: z.string().max(MAX_PART).regex(/^([0-9a-v]{4})+$/),
  }),
  z.object({ type: z.enum(['undo', 'clear', 'got', 'skip']), turn }),
  z.object({ type: z.literal('guess'), turn, text: z.string().max(200) }),
]);
export type Move = z.infer<typeof moveSchema>;

interface Guess { by: string; text: string; right: boolean; near: boolean; turn: number }
export interface State {
  order: string[];
  bots: string[];
  team: Record<string, Team>;
  phase: 'pick' | 'play' | 'recap' | 'over';
  turn: number;
  /** Gespielte Runden und wie viele es insgesamt sind; die Teams wechseln sich ab */
  round: number;
  rounds: number;
  actor: string;
  /** Wie oft jemand schon dran war */
  played: Record<string, number>;
  /** Was jemand noch nicht gemacht hat */
  modes: Record<string, Mode[]>;
  mode: Mode | null;
  word: number;
  used: Record<Mode, number[]>;
  clues: string[];
  strokes: Stroke[];
  until: number;
  wordAt: number;
  hints: number;
  lots: number[];
  skips: number;
  guesses: Guess[];
  done: { word: Triple; right: boolean }[];
  scores: [number, number];
}

export interface View extends Pick<State, 'order' | 'team' | 'phase' | 'turn' | 'round' | 'rounds' | 'actor' | 'mode' | 'clues' | 'strokes' | 'until' | 'skips' | 'guesses' | 'done' | 'scores'> {
  modes: Mode[] | null;
  /** Für die spielende Person und das Team, das nur zuschaut */
  word: Triple | null;
  hint: Triple | null;
  guessers: string[];
  /** Darf „Erraten“ antippen: nur wenn ein Mensch laut geraten haben kann */
  aloud: boolean;
}

const words = (state: State) => DECKS[state.mode!][state.word]!;
const members = (state: State, team: Team) => state.order.filter((id) => state.team[id] === team);
/** Das eigene Team rät. Ist niemand mehr darin, helfen die anderen. */
function guessersOf(state: State): string[] {
  const mates = members(state, state.team[state.actor]!).filter((id) => id !== state.actor);
  return mates.length ? mates : state.order.filter((id) => id !== state.actor);
}
const modesFor = (state: State, id: string): Mode[] => (state.bots.includes(id) ? ['mime', 'draw'] : [...MODES]);

function startRound(state: State, ctx: GameContext) {
  if (state.round >= state.rounds || state.order.length < 2) {
    state.phase = 'over';
    return;
  }
  const team = (state.round % 2) as Team;
  // Dran ist, wer im Team bisher am seltensten war.
  const next = members(state, team).reduce((a, b) => (state.played[b]! < state.played[a]! ? b : a));
  state.played[next]!++;
  state.round++;
  state.turn++;
  if (!state.modes[next]?.length) state.modes[next] = modesFor(state, next);
  Object.assign(state, { phase: 'pick', actor: next, mode: null, clues: [], strokes: [], guesses: [], done: [], skips: SKIPS, until: ctx.now + PICK_MS } satisfies Partial<State>);
}

function nextWord(state: State, ctx: GameContext) {
  const mode = state.mode!;
  // Bots zeichnen nur, wofür sie eine Vorlage haben.
  const range = mode === 'draw' && state.bots.includes(state.actor) ? DOODLED : DECKS[mode].length;
  const free = () => Array.from({ length: range }, (_, i) => i).filter((i) => !state.used[mode].includes(i));
  let pool = free();
  if (!pool.length) {
    state.used[mode] = [];
    pool = free();
  }
  state.word = pool[Math.floor(ctx.random() * pool.length)]!;
  state.used[mode].push(state.word);
  state.turn++;
  Object.assign(state, { clues: [], strokes: [], hints: 0, wordAt: ctx.now, lots: Array.from({ length: HINTS }, () => ctx.random()) } satisfies Partial<State>);
}

function pick(state: State, mode: Mode, ctx: GameContext) {
  state.modes[state.actor] = state.modes[state.actor]!.filter((m) => m !== mode);
  state.mode = mode;
  state.phase = 'play';
  state.until = ctx.now + PLAY_MS;
  nextWord(state, ctx);
}

function solved(state: State, ctx: GameContext) {
  state.done.push({ word: words(state), right: true });
  state.scores[state.team[state.actor]!]++;
  nextWord(state, ctx);
}

function recap(state: State, now: number) {
  state.done.push({ word: words(state), right: false });
  state.phase = 'recap';
  state.until = now + RECAP_MS;
}

const clean = (text: string) => text.replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
/** Auch „die Sonne“ gilt für „Sonne“. */
export function hits(word: string, guess: string): boolean {
  const same = (a: string, b: string) => a === b || (a.length >= 4 && b.includes(a) && b.length <= a.length + 4);
  return same(normalize(word), normalize(guess)) || same(loose(word), loose(guess));
}
/** Enthält die Erklärung den Begriff oder ein Wort daraus, in einer der drei Sprachen? */
export function forbidden(card: Triple, text: string): boolean {
  const said = text.split(/[^\p{L}\p{N}]+/u).map(loose).filter(Boolean);
  const all = said.join('');
  return card.some((word) => {
    const whole = loose(word);
    if (whole.length >= 4 ? all.includes(whole) : said.includes(whole)) return true;
    return word.split(/[^\p{L}]+/u).map(loose).some((part) => part.length >= 4 && said.some((s) => s.includes(part)));
  });
}

/** Wie oft Bots raten und worauf sie achten. Emojis verstehen sie, Texte und Bilder nicht. */
const GUESSING: Record<BotLevel, { often: number; length: boolean; hints: boolean; clues: boolean }> = {
  leicht: { often: 0.1, length: false, hints: false, clues: true },
  mittel: { often: 0.16, length: true, hints: false, clues: true },
  schwer: { often: 0.26, length: true, hints: true, clues: true },
};

export const redZeigMal: GameDefinition<State, Move, View> = {
  meta: {
    id: 'red-zeig-mal',
    name: 'Red, zeig, mal!',
    description: 'Zwei Teams erklären, spielen vor und zeichnen um die Wette.',
    rules: [
      'Ihr spielt in zwei Teams, die sich abwechseln. Eine Person ist dran, ihr Team rät. Das andere Team sieht den Begriff und passt auf, dass alles fair bleibt.',
      `Wer dran ist, wählt eine Aufgabe und hat ${PLAY_MS / 1000} Sekunden für so viele Begriffe wie möglich. Jeder erratene Begriff bringt eurer Gondel einen Punkt.`,
      'Reden: Erklär den Begriff laut oder schreib die Erklärung. Der Begriff selbst und Teile davon sind tabu.',
      'Zeigen: Spiel den Begriff ohne Worte vor. Sitzt ihr nicht zusammen, nimm Emojis.',
      'Malen: Zeichne den Begriff, ohne Buchstaben und Zahlen.',
      'Das Team tippt seine Vermutungen ein. Ruft es jemand laut, tippt die Person, die dran ist, auf „Erraten“.',
      `Du kannst je Runde ${SKIPS} Begriffe überspringen. Erst wenn du alle drei Aufgaben hattest, darfst du eine noch einmal wählen.`,
      'Am Ende gewinnt das Team mit den meisten Punkten.',
    ],
    minPlayers: 4,
    maxPlayers: 12,
  },
  moveSchema,

  setup(ctx) {
    const order = ctx.players.map((p) => p.id);
    const largest = Math.ceil(order.length / 2);
    const state: State = {
      order, bots: ctx.players.filter((p) => p.bot).map((p) => p.id), team: Object.fromEntries(order.map((id, i) => [id, (i % 2) as Team])),
      phase: 'pick', turn: 0, round: 0, rounds: 2 * (largest === 2 ? 4 : largest), actor: '', played: Object.fromEntries(order.map((id) => [id, 0])), modes: {},
      mode: null, word: 0, used: { talk: [], mime: [], draw: [] }, clues: [], strokes: [], until: 0, wordAt: 0, hints: 0, lots: [], skips: 0, guesses: [], done: [], scores: [0, 0],
    };
    startRound(state, ctx);
    return state;
  },

  applyMove(state, move, playerId, ctx) {
    if (!state.order.includes(playerId)) return { ok: false, error: 'Du spielst nicht mehr mit.' };
    // Zu spät für den vorigen Begriff: normal, wird still ignoriert.
    if (move.turn !== state.turn) return { ok: true, state };

    if (move.type === 'guess') {
      if (state.phase !== 'play') return { ok: true, state };
      if (!guessersOf(state).includes(playerId)) return { ok: false, error: 'Gerade rät das andere Team.' };
      const text = clean(move.text);
      if (!normalize(text)) return { ok: true, state };
      const card = words(state);
      const right = card.some((w) => hits(w, text));
      const near = !right && card.some((w) => almost(normalize(w), normalize(text)));
      state.guesses = [...state.guesses, { by: playerId, text, right, near, turn: state.turn }].slice(-30);
      if (right) solved(state, ctx);
      return { ok: true, state };
    }

    if (playerId !== state.actor) return { ok: false, error: 'Gerade ist jemand anderes dran.' };
    if (move.type === 'pick') {
      if (state.phase !== 'pick') return { ok: true, state };
      if (!state.modes[playerId]!.includes(move.mode)) return { ok: false, error: 'Diese Aufgabe hattest du schon.' };
      pick(state, move.mode, ctx);
      return { ok: true, state };
    }
    if (state.phase !== 'play') return { ok: true, state };

    switch (move.type) {
      case 'got':
        if (!guessersOf(state).some((id) => !state.bots.includes(id))) return { ok: false, error: 'Bots müssen selbst raten.' };
        solved(state, ctx);
        break;
      case 'skip':
        if (state.skips < 1) return { ok: false, error: 'Du kannst nichts mehr überspringen.' };
        state.skips--;
        state.done.push({ word: words(state), right: false });
        nextWord(state, ctx);
        break;
      case 'say': {
        const text = clean(move.text);
        if (state.mode !== 'talk' || !text) return { ok: true, state };
        if (forbidden(words(state), text)) return { ok: false, error: 'Der Begriff selbst ist tabu. Erklär ihn anders.' };
        state.clues = [...state.clues, text].slice(-MAX_CLUES);
        break;
      }
      case 'emoji':
        if (state.mode === 'mime') state.clues = [...state.clues, EMOJIS[move.i]!].slice(-MAX_CLUES);
        break;
      case 'undo':
        if (state.mode === 'mime') state.clues.pop();
        else state.strokes.pop();
        break;
      case 'clear':
        state.strokes = [];
        break;
      case 'draw': {
        if (state.mode !== 'draw') break;
        if (inkOf(state.strokes) + move.points.length > MAX_INK) return { ok: false, error: 'Das Blatt ist voll. Nimm etwas zurück oder lösche es.' };
        const last = state.strokes.at(-1);
        if (last?.id === move.id) last.points += move.points;
        else state.strokes.push({ id: move.id, color: move.color, size: move.size, points: move.points });
      }
    }
    return { ok: true, state };
  },

  viewFor(state, playerId) {
    const playing = state.phase === 'play';
    const guessers = guessersOf(state);
    const knows = playerId !== null && state.order.includes(playerId) && !guessers.includes(playerId);
    const { order, team, phase, turn, round, rounds, actor, mode, clues, strokes, until, skips, guesses, done, scores } = state;
    return {
      order, team, phase, turn, round, rounds, actor, mode, clues, strokes, until, skips, guesses, done, scores,
      modes: phase === 'pick' && playerId === actor ? state.modes[actor]! : null,
      word: playing && knows ? words(state) : null,
      hint: playing ? (words(state).map((w) => mask(w, state.lots.slice(0, state.hints))) as Triple) : null,
      guessers,
      aloud: guessers.some((id) => !state.bots.includes(id)),
    };
  },

  getResult(state) {
    if (state.phase !== 'over') return null;
    const score = (id: string) => state.scores[state.team[id]!];
    const best = Math.max(...state.order.map(score));
    const winners = state.order.filter((id) => score(id) === best);
    return {
      winners: winners.length === state.order.length && winners.length > 1 ? [] : winners,
      ranking: state.order.map((playerId) => ({ playerId, score: score(playerId) })).sort((a, b) => b.score - a.score),
    };
  },

  nextTimer(state) {
    if (state.phase === 'over') return null;
    const hint = state.wordAt + HINT_MS * (state.hints + 1);
    return state.phase === 'play' && state.hints < HINTS && hint < state.until ? hint : state.until;
  },
  onTimer(state, ctx) {
    if (state.phase === 'pick') {
      const modes = state.modes[state.actor]!;
      pick(state, modes[Math.floor(ctx.random() * modes.length)]!, ctx);
    } else if (state.phase === 'recap') startRound(state, ctx);
    else if (state.phase === 'play') {
      if (ctx.now < state.until) state.hints++;
      else recap(state, ctx.now);
    }
    return state;
  },

  bot(view, playerId, { random, level }) {
    const { turn, phase, mode } = view;
    if (playerId === view.actor) {
      if (phase === 'pick') return { type: 'pick', turn, mode: view.modes![Math.floor(random() * view.modes!.length)]! };
      if (phase !== 'play' || !view.word) return null;
      if (mode === 'draw') {
        const next = doodle(view.word[0])?.[view.strokes.length];
        return next ? { type: 'draw', turn, ...next } : null;
      }
      // Nicht alles auf einmal zeigen, sonst bleibt nichts zu raten.
      const next = MIME.find((m) => m.word[0] === view.word![0])?.clue[view.clues.length];
      return next && random() < 0.35 ? { type: 'emoji', turn, i: EMOJIS.indexOf(next) } : null;
    }
    if (phase !== 'play' || !view.hint || !view.guessers.includes(playerId)) return null;
    if (view.clues.length === 0 && view.strokes.length === 0) return null;
    const { often, hints, length, clues } = GUESSING[level];
    if (random() > often) return null;
    const hint = view.hint[0];
    const tried = view.guesses.filter((g) => g.turn === turn).map((g) => g.text);
    let deck = DECKS[mode!];
    if (mode === 'mime' && clues) {
      const known = MIME.filter((m) => view.clues.every((c) => m.clue.includes(c))).map((m) => m.word);
      if (known.length) deck = known;
    }
    const fits = deck.filter(([w]) => !tried.includes(w) && (!length || w.length === hint.length) && (!hints || [...hint].every((c, i) => c === '_' || c === w[i])));
    return fits.length ? { type: 'guess', turn, text: fits[Math.floor(random() * fits.length)]![0] } : null;
  },

  onPlayerLeft(state, playerId, ctx) {
    state.order = state.order.filter((id) => id !== playerId);
    if (state.order.length < 2) {
      state.phase = 'over';
      return state;
    }
    // Teams wieder ausgleichen, aber nie die Person verschieben, die gerade dran ist.
    for (;;) {
      const [a, b] = [members(state, 0), members(state, 1)];
      if (Math.abs(a.length - b.length) < 2) break;
      const [from, to] = a.length > b.length ? [a, 1 as const] : [b, 0 as const];
      state.team[from.filter((id) => id !== state.actor).at(-1)!] = to;
    }
    if (playerId === state.actor && state.phase !== 'recap') {
      // Die Runde beginnt mit der nächsten Person desselben Teams neu.
      state.round--;
      startRound(state, ctx);
    }
    return state;
  },
};
