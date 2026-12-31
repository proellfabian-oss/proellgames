import type { GameContext, GameDefinition } from '@spiele/game-sdk';
import { almost, loose, normalize } from '@spiele/game-sdk/drawing';
import { z } from 'zod';
import { FIGURES, QUESTIONS, type Triple } from './figures.ts';

// Hier anpassen
export const WRITE_MS = 75_000;
export const ASK_MS = 60_000;
export const VOTE_MS = 25_000;
export const ROUNDS = 12;
/** So viele Fragen am Stück, solange die Antwort „Ja“ ist */
export const MAX_ASK = 5;
export const MAX_NAME = 40;
export const MAX_QUESTION = 120;

/** step zählt jeden Schritt. Nachzügler zum vorigen fallen dadurch auf. */
const step = z.int();
const VOTES = ['ja', 'nein', 'egal'] as const;
export type Vote = (typeof VOTES)[number];
const moveSchema = z.discriminatedUnion('type', [
  /** Ohne Text sucht der Server eine freie Figur aus. */
  z.object({ type: z.literal('write'), text: z.string().max(200) }),
  /** i: fertige Frage, text: eigene Frage, keins von beiden: laut gefragt */
  z.object({ type: z.literal('ask'), step, i: z.int().min(0).max(QUESTIONS.length - 1).optional(), text: z.string().max(400).optional() }),
  z.object({ type: z.literal('vote'), step, vote: z.enum(VOTES) }),
  z.object({ type: z.literal('guess'), step, text: z.string().max(200) }),
  z.object({ type: z.literal('pass'), step }),
]);
export type Move = z.infer<typeof moveSchema>;

interface Question { i: number | null; text: string | null }
export interface Note extends Question {
  /** Bei Vermutungen: der genannte Name steht in text */
  kind: 'ask' | 'guess';
  answer: Vote;
}
export interface State {
  order: string[];
  bots: string[];
  phase: 'write' | 'ask' | 'vote' | 'over';
  step: number;
  /** Wer für wen schreibt */
  writes: Record<string, string>;
  figures: Record<string, Triple>;
  asker: string;
  round: number;
  /** Fragen in diesem Zug */
  asked: number;
  question: Question | null;
  votes: Record<string, Vote>;
  notes: Record<string, Note[]>;
  /** In welcher Runde jemand sich erkannt hat */
  solved: Record<string, number>;
  last: { by: string; note: Note } | null;
  until: number;
}
export interface View extends Pick<State, 'order' | 'phase' | 'step' | 'asker' | 'round' | 'asked' | 'question' | 'votes' | 'notes' | 'solved' | 'last' | 'until'> {
  /** null = eigener Zettel, noch unbekannt, oder noch nicht geschrieben */
  figures: Record<string, Triple | null>;
  writeFor: string | null;
  /** Wer schon einen Zettel hat */
  ready: string[];
}

const clean = (text: string, max: number) => text.replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);
const known = (name: string) => FIGURES.find((f) => f.name.some((n) => normalize(n) === normalize(name)));

/** Ein Tippfehler ist erlaubt, und bei mehreren Wörtern genügt das letzte: „Einstein“. */
export function isFigure(figure: Triple, guess: string): boolean {
  const g = normalize(guess);
  // „Kedi“ ist die Katze und nicht der Gestiefelte Kater.
  const other = known(guess);
  if (other && other.name[0] !== figure[0]) return false;
  return figure.some((name) => {
    const n = normalize(name);
    const last = normalize(name.split(/\s+/).at(-1)!);
    return g === n || loose(guess) === loose(name) || (n.length >= 5 && almost(n, g)) || (last.length >= 4 && (g === last || g.endsWith(n)));
  });
}

function randomFigure(state: State, ctx: GameContext): Triple {
  const taken = Object.values(state.figures).map((f) => f[0]);
  const free = FIGURES.filter((f) => !taken.includes(f.name[0]));
  return free[Math.floor(ctx.random() * free.length)]!.name;
}

function begin(state: State, asker: string, now: number) {
  state.phase = 'ask';
  state.asker = asker;
  state.asked = 0;
  state.question = null;
  state.votes = {};
  state.until = now + ASK_MS;
  state.step++;
}

/** Weiter ab dieser Stelle in der Reihenfolge. Am Rundenende ist Schluss, wenn höchstens eine Person noch rätselt. */
function goOn(state: State, from: number, now: number) {
  for (let i = from; ; i++) {
    if (i >= state.order.length) {
      i = 0;
      state.round++;
      if (state.order.filter((id) => !state.solved[id]).length <= 1 || state.round > ROUNDS) {
        state.phase = 'over';
        return;
      }
    }
    if (!state.solved[state.order[i]!]) return begin(state, state.order[i]!, now);
  }
}
const nextPerson = (state: State, now: number) => goOn(state, state.order.indexOf(state.asker) + 1, now);

function startIfReady(state: State, now: number) {
  if (state.order.every((id) => state.figures[id])) goOn(state, 0, now);
}

function note(state: State, entry: Note) {
  state.notes[state.asker]!.push(entry);
  state.last = { by: state.asker, note: entry };
}

function countVotes(state: State, now: number) {
  const votes = Object.values(state.votes);
  const yes = votes.filter((v) => v === 'ja').length;
  const no = votes.filter((v) => v === 'nein').length;
  const answer: Vote = yes > no ? 'ja' : no > yes ? 'nein' : 'egal';
  note(state, { ...state.question!, kind: 'ask', answer });
  if (answer === 'nein' || state.asked >= MAX_ASK) return nextPerson(state, now);
  const { asked } = state;
  begin(state, state.asker, now);
  state.asked = asked;
}
const allVoted = (state: State) => state.order.every((id) => id === state.asker || state.votes[id]);

export const werBinIch: GameDefinition<State, Move, View> = {
  meta: {
    id: 'wer-bin-ich',
    name: 'Wer bin ich?',
    description: 'Alle kennen deinen Zettel, nur du nicht. Frag dich schlau!',
    rules: [
      'Jede Person schreibt eine Figur auf den Zettel einer anderen. Fällt dir nichts ein, tippe auf „Vorschlag“.',
      'Danach siehst du alle Zettel, nur deinen eigenen nicht.',
      'Bist du dran, stell eine Frage, die man mit Ja oder Nein beantworten kann: getippt, aus der Liste oder laut.',
      `Alle anderen antworten, die Mehrheit zählt. Bei „Ja“ darfst du weiterfragen, höchstens ${MAX_ASK} Fragen am Stück. Bei „Nein“ ist die nächste Person dran.`,
      'Glaubst du zu wissen, wer du bist? Dann rate. Liegst du falsch, ist dein Zug vorbei.',
      `Es gewinnt, wer sich in der frühesten Runde erkennt. Schluss ist, wenn nur noch eine Person rätselt, spätestens nach ${ROUNDS} Runden.`,
      'Bots verstehen nur die Fragen aus der Liste.',
    ],
    minPlayers: 2,
    maxPlayers: 10,
  },
  moveSchema,

  setup(ctx) {
    const order = ctx.players.map((p) => p.id);
    return {
      order, bots: ctx.players.filter((p) => p.bot).map((p) => p.id), phase: 'write', step: 0, writes: Object.fromEntries(order.map((id, i) => [id, order[(i + 1) % order.length]!])),
      figures: {}, asker: order[0]!, round: 1, asked: 0, question: null, votes: {}, notes: Object.fromEntries(order.map((id) => [id, []])), solved: {}, last: null, until: ctx.now + WRITE_MS,
    };
  },

  applyMove(state, move, playerId, ctx) {
    if (!state.order.includes(playerId)) return { ok: false, error: 'Du spielst nicht mehr mit.' };

    if (move.type === 'write') {
      const target = state.writes[playerId];
      if (state.phase !== 'write' || !target || state.figures[target]) return { ok: true, state };
      const text = clean(move.text, MAX_NAME);
      if (text && !normalize(text)) return { ok: false, error: 'Schreib einen Namen mit Buchstaben.' };
      state.figures[target] = text ? (known(text)?.name ?? [text, text, text]) : randomFigure(state, ctx);
      startIfReady(state, ctx.now);
      return { ok: true, state };
    }

    // Zu spät für den vorigen Schritt: normal, wird still ignoriert.
    if (move.step !== state.step) return { ok: true, state };
    if (move.type === 'vote') {
      if (playerId === state.asker) return { ok: false, error: 'Antworten müssen die anderen.' };
      if (state.phase !== 'vote') return { ok: true, state };
      state.votes[playerId] = move.vote;
      if (allVoted(state)) countVotes(state, ctx.now);
      return { ok: true, state };
    }

    if (playerId !== state.asker) return { ok: false, error: 'Du bist gerade nicht am Zug.' };
    if (state.phase !== 'ask') return { ok: true, state };
    if (move.type === 'pass') nextPerson(state, ctx.now);
    else if (move.type === 'guess') {
      const text = clean(move.text, MAX_NAME);
      if (!normalize(text)) return { ok: true, state };
      const right = isFigure(state.figures[playerId]!, text);
      note(state, { kind: 'guess', i: null, text, answer: right ? 'ja' : 'nein' });
      if (right) state.solved[playerId] = state.round;
      nextPerson(state, ctx.now);
    } else {
      const text = move.i === undefined ? clean(move.text ?? '', MAX_QUESTION) || null : null;
      if (move.i === undefined && state.order.every((id) => id === playerId || state.bots.includes(id))) return { ok: false, error: 'Bots verstehen nur die Fragen aus der Liste.' };
      state.question = { i: move.i ?? null, text };
      state.phase = 'vote';
      state.votes = {};
      state.asked++;
      state.step++;
      state.until = ctx.now + VOTE_MS;
    }
    return { ok: true, state };
  },

  viewFor(state, playerId) {
    const { order, phase, step: at, asker, round, asked, question, votes, notes, solved, last, until } = state;
    const open = (id: string) => {
      if (phase === 'over' || solved[id]) return true;
      // Wer nur zuschaut, könnte es verraten; der eigene Zettel bleibt immer geheim.
      if (playerId === null || !order.includes(playerId) || id === playerId) return false;
      return phase !== 'write' || state.writes[playerId] === id;
    };
    const target = playerId === null ? undefined : state.writes[playerId];
    return {
      order, phase, step: at, asker, round, asked, question, votes, notes, solved, last, until,
      figures: Object.fromEntries(order.map((id) => [id, open(id) ? (state.figures[id] ?? null) : null])),
      writeFor: phase === 'write' && target && !state.figures[target] ? target : null,
      ready: order.filter((id) => state.figures[id]),
    };
  },

  getResult(state) {
    if (state.phase !== 'over') return null;
    const score = (id: string) => (state.solved[id] ? ROUNDS + 1 - state.solved[id] : 0);
    const best = Math.max(...state.order.map(score));
    const winners = state.order.filter((id) => score(id) === best);
    return {
      winners: winners.length === state.order.length && winners.length > 1 ? [] : winners,
      ranking: state.order.map((playerId) => ({ playerId, score: score(playerId) })).sort((a, b) => b.score - a.score),
    };
  },

  nextTimer: (state) => (state.phase === 'over' ? null : state.until),
  onTimer(state, ctx) {
    if (state.phase === 'write') {
      for (const id of state.order) state.figures[id] ??= randomFigure(state, ctx);
      startIfReady(state, ctx.now);
    } else if (state.phase === 'vote') countVotes(state, ctx.now);
    else nextPerson(state, ctx.now);
    return state;
  },

  botPace: (state) => (state.phase === 'ask' ? 2.5 : 1),
  bot(view, playerId, { random, level }) {
    const any = <T>(items: T[]) => items[Math.floor(random() * items.length)]!;
    if (view.phase === 'write') return view.writeFor ? { type: 'write', text: '' } : null;
    if (view.phase === 'vote') {
      if (playerId === view.asker || view.votes[playerId]) return null;
      const figure = FIGURES.find((f) => f.name[0] === view.figures[view.asker]?.[0]);
      const q = view.question?.i;
      return { type: 'vote', step: view.step, vote: !figure || q === null || q === undefined ? 'egal' : figure.tags.includes(QUESTIONS[q]!.tag) ? 'ja' : 'nein' };
    }
    if (view.phase !== 'ask' || playerId !== view.asker) return null;

    const mine = view.notes[playerId]!;
    const others = Object.values(view.figures).map((f) => f?.[0]);
    const fits = FIGURES.filter((f) => !others.includes(f.name[0]) && mine.every((n) => {
      if (n.kind === 'guess') return !f.name.includes(n.text!);
      return n.i === null || n.answer === 'egal' || f.tags.includes(QUESTIONS[n.i]!.tag) === (n.answer === 'ja');
    }));
    const fresh = QUESTIONS.flatMap((q, i) => (mine.some((n) => n.i === i) ? [] : [{ i, yes: fits.filter((f) => f.tags.includes(q.tag)).length }]));
    const useful = fresh.filter((q) => q.yes > 0 && q.yes < fits.length);
    const sure = { leicht: 4, mittel: 2, schwer: 1 }[level];
    if (fits.length && (fits.length <= sure || !useful.length)) return { type: 'guess', step: view.step, text: any(fits).name[0] };
    // Leicht fragt drauflos, mittel nur Sinnvolles, schwer teilt den Rest möglichst in der Mitte.
    const pool = level === 'leicht' || !useful.length ? fresh : useful;
    if (!pool.length) return { type: 'pass', step: view.step };
    const half = (q: { yes: number }) => Math.abs(q.yes - fits.length / 2);
    return { type: 'ask', step: view.step, i: (level === 'schwer' ? pool.reduce((a, b) => (half(b) < half(a) ? b : a)) : any(pool)).i };
  },

  onPlayerLeft(state, playerId, ctx) {
    const at = state.order.indexOf(playerId);
    state.order = state.order.filter((id) => id !== playerId);
    const target = state.writes[playerId];
    delete state.writes[playerId];
    delete state.figures[playerId];
    delete state.solved[playerId];
    delete state.votes[playerId];
    for (const [by, to] of Object.entries(state.writes)) if (to === playerId) delete state.writes[by];
    if (state.last?.by === playerId) state.last = null;
    if (state.order.length < 2) state.phase = 'over';
    else if (state.phase === 'write') {
      if (target && state.order.includes(target)) state.figures[target] ??= randomFigure(state, ctx);
      startIfReady(state, ctx.now);
    } else if (state.phase !== 'over') {
      if (playerId === state.asker) goOn(state, at, ctx.now);
      else if (state.phase === 'vote' && allVoted(state)) countVotes(state, ctx.now);
    }
    return state;
  },
};
