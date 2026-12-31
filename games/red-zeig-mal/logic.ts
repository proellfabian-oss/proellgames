import type { BotLevel, GameContext, GameDefinition } from '@spiele/game-sdk';
import { almost, COLORS, doodle, DOODLED, inkOf, loose, mask, MAX_INK, MAX_PART, normalize, SIZES, type Stroke, WORDS } from '@spiele/game-sdk/drawing';
import { z } from 'zod';
import { EMOJIS, LEVELS, MIME, SKETCH, TALK, type Triple } from './cards.ts';
import { fieldMode, GOAL, isOpen } from './track.ts';

// Hier anpassen
export const PICK_MS = 20_000;
/** So lange kann man sich den Begriff in Ruhe ansehen, dann läuft die Uhr von selbst los. */
export const READY_MS = 20_000;
export const PLAY_MS = 60_000;
export const RECAP_MS = 8_000;
/** Danach gewinnt, wer weiter vorne steht. Nur damit ein vergessenes Spiel irgendwann endet. */
export const MAX_ROUNDS = 80;
/** Nach so langer Zeit wird je ein Buchstabe verraten, höchstens zwei. */
export const HINT_MS = 18_000;
const HINTS = 2;
export const MAX_TEXT = 80;
const MAX_CLUES = 12;

export const MODES = ['talk', 'mime', 'draw'] as const;
export type Mode = (typeof MODES)[number];
export type Team = 0 | 1;
/** Je schwerer der Begriff, desto mehr Schritte */
export const STEPS = [3, 4, 5] as const;
export type Steps = (typeof STEPS)[number];
const DECKS: Record<Mode, Triple[]> = { talk: TALK, mime: MIME.map((m) => m.word), draw: [...WORDS, ...SKETCH] };
export const levelOf = (word: string): Steps => (LEVELS[5].has(word) ? 5 : LEVELS[4].has(word) ? 4 : 3);

/** turn ist die laufende Nummer des Begriffs. Nachzügler zum vorigen Begriff fallen dadurch auf. */
const turn = z.int();
const moveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pick'), turn, steps: z.literal(STEPS) }),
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
  /** go: Uhr starten, fail: aufgeben, next: nach der Auflösung gleich weiter */
  z.object({ type: z.enum(['undo', 'clear', 'go', 'fail', 'next']), turn }),
  /** Fertig, laut erraten. Raten beide Teams, muss das Team dabeistehen. */
  z.object({ type: z.literal('got'), turn, team: z.union([z.literal(0), z.literal(1)]).optional() }),
  z.object({ type: z.literal('guess'), turn, text: z.string().max(200) }),
]);
export type Move = z.infer<typeof moveSchema>;

interface Guess { by: string; text: string; right: boolean; near: boolean; turn: number }
export interface State {
  order: string[];
  bots: string[];
  team: Record<string, Team>;
  phase: 'pick' | 'ready' | 'play' | 'recap' | 'over';
  turn: number;
  /** Gespielte Runden und wie viele es insgesamt sind; die Teams wechseln sich ab */
  round: number;
  actor: string;
  /** Wie oft jemand schon dran war */
  played: Record<string, number>;
  /** Auf welchem Feld die Figur jedes Teams steht */
  pos: [number, number];
  mode: Mode;
  /** Beide Teams raten */
  open: boolean;
  steps: Steps;
  word: number;
  used: Record<Mode, number[]>;
  clues: string[];
  strokes: Stroke[];
  until: number;
  wordAt: number;
  hints: number;
  lots: number[];
  guesses: Guess[];
  /** Ausgang des letzten Begriffs; team null = nicht erraten */
  last: { word: Triple; team: Team | null; steps: number } | null;
}

export interface View extends Pick<State, 'order' | 'team' | 'phase' | 'turn' | 'round' | 'actor' | 'pos' | 'mode' | 'open' | 'steps' | 'clues' | 'strokes' | 'until' | 'guesses' | 'last'> {
  /** Für die spielende Person und das Team, das nur zuschaut */
  word: Triple | null;
  hint: Triple | null;
  guessers: string[];
  /** Teams, für die es „Fertig“ gibt: das eigene, auf Sternfeldern auch das andere, wenn dort ein Mensch rät */
  aloud: Team[];
  mayContinue: boolean;
}

const words = (state: State) => DECKS[state.mode][state.word]!;
const members = (state: State, team: Team) => state.order.filter((id) => state.team[id] === team);
/** Das eigene Team rät, auf offenen Feldern alle. Ist niemand mehr darin, helfen die anderen. */
function guessersOf(state: State): string[] {
  if (state.open) return state.order.filter((id) => id !== state.actor);
  const mates = members(state, state.team[state.actor]!).filter((id) => id !== state.actor);
  return mates.length ? mates : state.order.filter((id) => id !== state.actor);
}
function aloud(state: State): Team[] {
  const own = state.team[state.actor]!;
  if (!state.open) return [own];
  return ([0, 1] as const).filter((team) => guessersOf(state).some((id) => state.team[id] === team && (team === own || !state.bots.includes(id))));
}

function startRound(state: State, ctx: GameContext) {
  if (state.pos.some((p) => p >= GOAL) || state.round >= MAX_ROUNDS || state.order.length < 2) {
    state.phase = 'over';
    return;
  }
  const team = (state.round % 2) as Team;
  // Dran ist, wer im Team bisher am seltensten war.
  const next = members(state, team).reduce((a, b) => (state.played[b]! < state.played[a]! ? b : a));
  state.played[next]!++;
  state.round++;
  state.turn++;
  const field = state.pos[team];
  const mode = fieldMode(field);
  // Bots können nichts erklären, sie zeigen es stattdessen.
  Object.assign(state, { phase: 'pick', actor: next, mode: mode === 'talk' && state.bots.includes(next) ? 'mime' : mode, open: isOpen(field), clues: [], strokes: [], guesses: [], until: ctx.now + PICK_MS } satisfies Partial<State>);
}

function pick(state: State, steps: Steps, ctx: GameContext) {
  const { mode } = state;
  // Bots zeichnen nur, wofür sie eine Vorlage haben.
  const range = mode === 'draw' && state.bots.includes(state.actor) ? DOODLED : DECKS[mode].length;
  const all = Array.from({ length: range }, (_, i) => i).filter((i) => range === DOODLED || levelOf(DECKS[mode][i]![0]) === steps);
  let pool = all.filter((i) => !state.used[mode].includes(i));
  if (!pool.length) {
    state.used[mode] = state.used[mode].filter((i) => !all.includes(i));
    pool = all;
  }
  state.word = pool[Math.floor(ctx.random() * pool.length)]!;
  state.used[mode].push(state.word);
  state.turn++;
  Object.assign(state, { phase: 'ready', steps: range === DOODLED ? 3 : steps, until: ctx.now + READY_MS, hints: 0, lots: Array.from({ length: HINTS }, () => ctx.random()) } satisfies Partial<State>);
}

const go = (state: State, now: number) => void Object.assign(state, { phase: 'play', until: now + PLAY_MS, wordAt: now } satisfies Partial<State>);

/** team null = nicht erraten */
function finish(state: State, team: Team | null, now: number) {
  const steps = team === null ? 0 : Math.min(state.steps, GOAL - state.pos[team]);
  if (team !== null) state.pos[team] += steps;
  state.last = { word: words(state), team, steps };
  state.phase = 'recap';
  state.until = now + RECAP_MS;
}

/** Nach der Auflösung geht es weiter, wenn die Person tippt, die dran war. Nach einem Bot darf es jeder Mensch. */
const mayContinue = (state: State, id: string) => state.order.includes(id) && (id === state.actor || state.bots.includes(state.actor) || !state.order.includes(state.actor));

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
    description: 'Zwei Teams ziehen übers Spielbrett: erklären, vorspielen, zeichnen.',
    rules: [
      'Zwei Teams ziehen abwechselnd mit ihrer Figur übers Spielbrett. Wer mit wem spielt, teilt der Gastgeber in der Lobby ein.',
      'Das Feld, auf dem eure Figur steht, bestimmt die Aufgabe: Reden, Zeigen oder Malen.',
      'Wer dran ist, wählt, wie schwer der Begriff sein soll: Leichte bringen 3 Schritte, mittlere 4, schwere 5.',
      `Schau dir den Begriff in Ruhe an und tippe auf „Los geht’s“. Dann läuft die Zeit: ${PLAY_MS / 1000} Sekunden für einen Begriff. Errät ihn das Team, zieht die Figur weiter, sonst bleibt sie stehen.`,
      'Reden: Erklär den Begriff laut oder schreib die Erklärung. Der Begriff selbst und Teile davon sind tabu.',
      'Zeigen: Spiel den Begriff ohne Worte vor. Sitzt ihr nicht zusammen, nimm Emojis.',
      'Malen: Zeichne den Begriff, ohne Buchstaben und Zahlen.',
      'Auf Feldern mit Stern raten beide Teams. Die Schritte bekommt, wer den Begriff zuerst errät.',
      'Das Team tippt seine Vermutungen ein. Ruft es jemand laut, tippt die Person, die dran ist, auf „Fertig“.',
      'Bots erklären nichts mit Worten, sie zeigen es dann mit Emojis. Gesprochenes verstehen sie nicht: Tippe auf „Fertig“, wenn du gut erklärt hast.',
      'Es gewinnt das Team, das zuerst im Ziel ist.',
    ],
    minPlayers: 4,
    maxPlayers: 12,
    teams: { names: ['Team Rot', 'Team Blau'], min: 2 },
  },
  moveSchema,

  setup(ctx) {
    const order = ctx.players.map((p) => p.id);
    const state: State = {
      order, bots: ctx.players.filter((p) => p.bot).map((p) => p.id), team: Object.fromEntries(ctx.players.map((p, i) => [p.id, p.team ?? ((i % 2) as Team)])),
      phase: 'pick', turn: 0, round: 0, actor: '', played: Object.fromEntries(order.map((id) => [id, 0])), pos: [0, 0], mode: 'talk', open: false, steps: 3,
      word: 0, used: { talk: [], mime: [], draw: [] }, clues: [], strokes: [], until: 0, wordAt: 0, hints: 0, lots: [], guesses: [], last: null,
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
      if (right) finish(state, state.open ? state.team[playerId]! : state.team[state.actor]!, ctx.now);
      return { ok: true, state };
    }

    if (move.type === 'next') {
      if (state.phase !== 'recap') return { ok: true, state };
      if (!mayContinue(state, playerId)) return { ok: false, error: 'Gerade ist jemand anderes dran.' };
      startRound(state, ctx);
      return { ok: true, state };
    }
    if (playerId !== state.actor) return { ok: false, error: 'Gerade ist jemand anderes dran.' };
    if (move.type === 'pick') {
      if (state.phase !== 'pick') return { ok: true, state };
      pick(state, move.steps, ctx);
      return { ok: true, state };
    }
    if (move.type === 'go') {
      if (state.phase === 'ready') go(state, ctx.now);
      return { ok: true, state };
    }
    if (state.phase !== 'play') return { ok: true, state };

    switch (move.type) {
      case 'got': {
        const team = state.open ? move.team : state.team[state.actor]!;
        if (team === undefined || !aloud(state).includes(team)) return { ok: false, error: 'Bots müssen selbst raten.' };
        finish(state, team, ctx.now);
        break;
      }
      case 'fail':
        finish(state, null, ctx.now);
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
    const { order, team, phase, turn, round, actor, pos, mode, open, steps, clues, strokes, until, guesses, last } = state;
    // Partien aus 1.4 kannten noch kein Spielbrett. Der Raum beendet sie, wenn hier ein Fehler kommt.
    if (!pos) throw new TypeError('Spielstand aus einer älteren Version');
    return {
      order, team, phase, turn, round, actor, pos, mode, open, steps, clues, strokes, until, guesses, last,
      word: (playing || phase === 'ready') && knows ? words(state) : null,
      hint: playing ? (words(state).map((w) => mask(w, state.lots.slice(0, state.hints))) as Triple) : null,
      guessers,
      aloud: aloud(state),
      mayContinue: phase === 'recap' && playerId !== null && mayContinue(state, playerId),
    };
  },

  getResult(state) {
    if (state.phase !== 'over') return null;
    const score = (id: string) => state.pos[state.team[id]!];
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
      pick(state, 3, ctx);
    } else if (state.phase === 'ready') go(state, ctx.now);
    else if (state.phase === 'recap') startRound(state, ctx);
    else if (state.phase === 'play') {
      if (ctx.now < state.until) state.hints++;
      else finish(state, null, ctx.now);
    }
    return state;
  },

  bot(view, playerId, { random, level }) {
    const { turn, phase, mode } = view;
    if (playerId === view.actor) {
      if (phase === 'pick') return { type: 'pick', turn, steps: STEPS[level === 'leicht' ? 0 : Math.floor(random() * 3)]! };
      if (phase === 'ready') return { type: 'go', turn };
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
    // Die Stufe ist allen bekannt und engt die Auswahl ein.
    let deck = DECKS[mode].filter((w) => levelOf(w[0]) === view.steps);
    if (mode === 'mime' && clues) {
      const known = MIME.filter((m) => view.clues.every((c) => m.clue.includes(c))).map((m) => m.word);
      if (known.length) deck = known;
    }
    const fits = deck.filter(([w]) => !tried.includes(w) && (!(length || mode === 'draw') || w.length === hint.length) && (!hints || [...hint].every((c, i) => c === '_' || c === w[i])));
    return fits.length ? { type: 'guess', turn, text: fits[Math.floor(random() * fits.length)]![0] } : null;
  },

  onPlayerLeft(state, playerId, ctx) {
    state.order = state.order.filter((id) => id !== playerId);
    if (state.order.length < 2) {
      state.phase = 'over';
      return state;
    }
    // Die Einteilung bleibt, solange jedes Team spielen kann. Nie die Person verschieben, die gerade dran ist.
    for (;;) {
      const [small, large] = [members(state, 0), members(state, 1)].sort((a, b) => a.length - b.length) as [string[], string[]];
      if (small.length >= 2 || (small.length === 1 && large.length < 3)) break;
      const moved = large.filter((id) => id !== state.actor).at(-1)!;
      state.team[moved] = state.team[moved] === 0 ? 1 : 0;
    }
    if (playerId === state.actor && state.phase !== 'recap') {
      // Die Runde beginnt mit der nächsten Person desselben Teams neu.
      state.round--;
      startRound(state, ctx);
    }
    return state;
  },
};
