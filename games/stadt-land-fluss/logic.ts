import type { GameContext, GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';
import { botAnswers } from './bot-words.ts';
import { isKnown, normalize } from './check.ts';

// Hier anpassen
export const CATEGORIES = ['Stadt', 'Land', 'Fluss', 'Name', 'Tier', 'Beruf'];
const ROUNDS = 5;
const WRITE_MS = 90_000;
const AFTER_STOP_MS = 10_000;
const REVIEW_MS = 120_000;
/** Ohne Q, X und Y. */
const LETTERS = 'ABCDEFGHIJKLMNOPRSTUVWZ';
const POINTS = { only: 20, unique: 10, shared: 5 };
/** Puffer, damit die letzten Buchstaben noch ankommen. */
const LATE_MS = 1500;

export const MAX_ANSWER = 40;
const answers = z.array(z.string().max(200)).length(CATEGORIES.length);
const round = z.int();
const moveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('write'), round, answers }),
  z.object({ type: z.literal('stop'), round, answers }),
  z.object({
    type: z.literal('vote'),
    round,
    playerId: z.string().max(64),
    category: z.int().min(0).max(CATEGORIES.length - 1),
    /** true = gegen das Urteil der Wortprüfung */
    against: z.boolean(),
  }),
  z.object({ type: z.literal('ready'), round }),
]);
export type Move = z.infer<typeof moveSchema>;

export interface State {
  order: string[];
  /** Bots stimmen nicht ab. Fehlt in Partien von vor Version 1.1. */
  bots?: string[];
  phase: 'write' | 'review' | 'over';
  round: number;
  usedLetters: string;
  letter: string;
  until: number;
  stoppedBy: string | null;
  finished: string[];
  answers: Record<string, string[]>;
  /** Schlüssel "spieler:kategorie" -> wer dem Urteil der Wortprüfung widerspricht */
  rejects: Record<string, string[]>;
  ready: string[];
  totals: Record<string, number>;
}

export interface Entry {
  playerId: string;
  text: string;
  points: number;
  /** country = kein Land, unknown = nicht in der Wortliste */
  status: 'ok' | 'empty' | 'letter' | 'country' | 'unknown' | 'rejected';
  /** Wer dem Urteil der Wortprüfung widerspricht */
  against: string[];
  /** Wer darüber abstimmen darf */
  voters: string[];
}

export interface View {
  order: string[];
  phase: State['phase'];
  round: number;
  rounds: number;
  letter: string;
  until: number;
  categories: string[];
  stoppedBy: string | null;
  finished: string[];
  mine: string[] | null;
  /** Erst nach dem Schreiben gefüllt: Antworten je Kategorie. */
  review: Entry[][] | null;
  ready: string[];
  totals: Record<string, number>;
}

const clean = (s: string) => s.replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER);
/** Über eine Antwort entscheiden die anderen Menschen. Wer nur gegen Bots spielt, bestätigt unbekannte Wörter selbst. */
function votersFor(state: State, playerId: string, known: boolean): string[] {
  const humans = state.order.filter((id) => !state.bots?.includes(id));
  const others = humans.filter((id) => id !== playerId);
  return others.length || known ? others : humans;
}

function judge(state: State, playerId: string, category: number): Entry {
  const text = state.answers[playerId]?.[category] ?? '';
  const entry = (status: Entry['status'], voters: string[] = [], against: string[] = []): Entry => ({ playerId, text, status, voters, against, points: 0 });
  if (!text) return entry('empty');
  if (normalize(text)[0] !== state.letter.toLowerCase()) return entry('letter');
  const known = isKnown(CATEGORIES[category]!, text);
  // Die Länderliste ist vollständig, da gibt es nichts abzustimmen.
  if (!known && CATEGORIES[category] === 'Land') return entry('country');
  const voters = votersFor(state, playerId, known);
  const against = (state.rejects[`${playerId}:${category}`] ?? []).filter((id) => voters.includes(id));
  const overruled = against.length > voters.length / 2;
  return entry(known ? (overruled ? 'rejected' : 'ok') : overruled ? 'ok' : 'unknown', voters, against);
}

export function score(state: State): Entry[][] {
  return CATEGORIES.map((_, category) => {
    const entries = state.order.map((playerId) => judge(state, playerId, category));
    const valid = entries.filter((e) => e.status === 'ok');
    for (const e of valid) {
      const same = valid.filter((v) => normalize(v.text) === normalize(e.text)).length;
      e.points = valid.length === 1 ? POINTS.only : same > 1 ? POINTS.shared : POINTS.unique;
    }
    return entries;
  });
}

function startRound(state: State, ctx: GameContext) {
  const left = [...LETTERS].filter((l) => !state.usedLetters.includes(l));
  state.letter = left[Math.floor(ctx.random() * left.length)]!;
  state.usedLetters += state.letter;
  state.phase = 'write';
  state.round++;
  state.until = ctx.now + WRITE_MS;
  state.stoppedBy = null;
  state.finished = [];
  state.answers = {};
  state.rejects = {};
  state.ready = [];
}

function startReview(state: State, now: number) {
  state.phase = 'review';
  state.until = now + REVIEW_MS;
}

function finishReview(state: State, ctx: GameContext) {
  for (const e of score(state).flat()) state.totals[e.playerId]! += e.points;
  if (state.round >= ROUNDS) state.phase = 'over';
  else startRound(state, ctx);
}

export const stadtLandFluss: GameDefinition<State, Move, View> = {
  meta: {
    id: 'stadt-land-fluss',
    name: 'Stadt, Land, Fluss',
    description: 'Ein Buchstabe, sechs Begriffe, alle gleichzeitig.',
    rules: [
      `Ihr spielt ${ROUNDS} Runden. In jeder Runde sucht ihr zu einem Buchstaben: ${CATEGORIES.join(', ')}.`,
      `Ihr habt ${WRITE_MS / 1000} Sekunden. Wer alles ausgefüllt hat, tippt auf „Stopp!“. Die anderen haben dann noch ${AFTER_STOP_MS / 1000} Sekunden.`,
      'Danach wird geprüft. Falsche Anfangsbuchstaben und Länder, die es nicht gibt, zählen nie. Wörter, die das Spiel nicht kennt, zählen erst, wenn mehr als die Hälfte der anderen sie bestätigt.',
      'Umgekehrt könnt ihr eine Antwort gemeinsam ablehnen. Spielst du nur gegen Bots, bestätigst du unbekannte Wörter selbst.',
      `${POINTS.only} Punkte: Nur du hast eine gültige Antwort. ${POINTS.unique} Punkte: Niemand sonst hat dieselbe. ${POINTS.shared} Punkte: Jemand hat dieselbe Antwort.`,
      'Umlaute zählen als Grundbuchstabe: Österreich passt zu O.',
    ],
    minPlayers: 2,
    maxPlayers: 10,
  },
  moveSchema,

  setup(ctx) {
    const state: State = {
      order: ctx.players.map((p) => p.id),
      bots: ctx.players.filter((p) => p.bot).map((p) => p.id),
      phase: 'write',
      round: 0,
      usedLetters: '',
      letter: '',
      until: 0,
      stoppedBy: null,
      finished: [],
      answers: {},
      rejects: {},
      ready: [],
      totals: Object.fromEntries(ctx.players.map((p) => [p.id, 0])),
    };
    startRound(state, ctx);
    return state;
  },

  applyMove(state, move, playerId, ctx) {
    if (!state.order.includes(playerId)) return { ok: false, error: 'Du spielst nicht mehr mit.' };
    // Nachzügler aus der vorigen Runde oder Phase sind normal und werden still ignoriert.
    if (move.round !== state.round) return { ok: true, state };

    if (move.type === 'write' || move.type === 'stop') {
      if (state.phase !== 'write' || state.finished.includes(playerId)) return { ok: true, state };
      const mine = move.answers.map(clean);
      if (move.type === 'stop') {
        if (mine.some((a) => !a)) return { ok: false, error: 'Fülle zuerst alle Felder aus.' };
        state.finished.push(playerId);
        if (!state.stoppedBy) {
          state.stoppedBy = playerId;
          state.until = Math.min(state.until, ctx.now + AFTER_STOP_MS);
        }
      }
      state.answers[playerId] = mine;
      if (state.finished.length === state.order.length) startReview(state, ctx.now);
      return { ok: true, state };
    }

    if (state.phase !== 'review') return { ok: true, state };
    if (move.type === 'ready') {
      if (!state.ready.includes(playerId)) state.ready.push(playerId);
      if (state.ready.length === state.order.length) finishReview(state, ctx);
      return { ok: true, state };
    }
    if (!state.order.includes(move.playerId)) return { ok: false, error: 'Diese Person spielt nicht mit.' };
    if (!judge(state, move.playerId, move.category).voters.includes(playerId)) {
      return { ok: false, error: move.playerId === playerId ? 'Über die eigene Antwort entscheiden die anderen.' : 'Darüber wird nicht abgestimmt.' };
    }
    const key = `${move.playerId}:${move.category}`;
    const voters = (state.rejects[key] ?? []).filter((id) => id !== playerId);
    state.rejects[key] = move.against ? [...voters, playerId] : voters;
    return { ok: true, state };
  },

  viewFor: (state, playerId) => ({
    order: state.order,
    phase: state.phase,
    round: state.round,
    rounds: ROUNDS,
    letter: state.letter,
    until: state.until,
    categories: CATEGORIES,
    stoppedBy: state.stoppedBy,
    finished: state.finished,
    mine: playerId && state.order.includes(playerId) ? (state.answers[playerId] ?? CATEGORIES.map(() => '')) : null,
    review: state.phase === 'write' ? null : score(state),
    ready: state.ready,
    totals: state.totals,
  }),

  getResult(state) {
    if (state.phase !== 'over') return null;
    const ranking = state.order
      .map((playerId) => ({ playerId, score: state.totals[playerId]! }))
      .sort((a, b) => b.score - a.score);
    const best = ranking[0]!.score;
    const winners = ranking.filter((r) => r.score === best).map((r) => r.playerId);
    return { winners: winners.length === ranking.length && ranking.length > 1 ? [] : winners, ranking };
  },

  nextTimer: (state) =>
    state.phase === 'over' ? null : state.until + (state.phase === 'write' ? LATE_MS : 0),

  onTimer(state, ctx) {
    if (state.phase === 'write') startReview(state, ctx.now);
    else if (state.phase === 'review') finishReview(state, ctx);
    return state;
  },

  bot(view, playerId, { random, level }) {
    if (!view.order.includes(playerId)) return null;
    if (view.phase === 'review') return view.ready.includes(playerId) ? null : { type: 'ready', round: view.round };
    if (view.phase !== 'write' || view.mine?.some((a) => a)) return null;
    // Schreibt irgendwann im Lauf der Runde, spätestens nach „Stopp!“. Ruft selbst nie Stopp.
    if (!view.stoppedBy && random() > 0.08) return null;
    return { type: 'write', round: view.round, answers: botAnswers(view.letter, random, level) };
  },

  onPlayerLeft(state, playerId, ctx) {
    const without = (ids: string[]) => ids.filter((id) => id !== playerId);
    state.order = without(state.order);
    state.finished = without(state.finished);
    state.ready = without(state.ready);
    for (const key of Object.keys(state.rejects)) state.rejects[key] = without(state.rejects[key]!);
    delete state.answers[playerId];
    delete state.totals[playerId];
    if (state.order.length < 2) state.phase = 'over';
    else if (state.phase === 'write' && state.finished.length === state.order.length) startReview(state, ctx.now);
    else if (state.phase === 'review' && state.ready.length === state.order.length) finishReview(state, ctx);
    return state;
  },
};
