import type { GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';

export const TRACK = 40;
export const PIECES = 4;
/** Felder je Platz auf der Runde: Start der Plätze 0–3 */
const QUARTER = TRACK / 4;
const LAST = TRACK + PIECES - 1;

const moveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('roll') }),
  z.object({ type: z.literal('move'), piece: z.int().min(0).max(PIECES - 1) }),
]);
export type Move = z.infer<typeof moveSchema>;

export interface State {
  order: string[];
  /** Platz (Farbe) je Spieler */
  seats: Record<string, number>;
  /** -1 = Haus, 0–39 = Schritte ab dem eigenen Start, 40–43 = Ziel */
  pieces: Record<string, number[]>;
  turn: number;
  /** Gewürfelt und noch nicht gezogen */
  dice: number | null;
  tries: number;
  last: { by: string; roll: number; stuck: boolean; captured?: string } | null;
  rolls: number;
  winner: string | null;
}
export type View = State & { movable: number[] };

export const trackField = (seat: number, position: number) => (seat * QUARTER + position) % TRACK;

export function movable(state: State): number[] {
  if (state.dice === null) return [];
  const id = state.order[state.turn]!;
  const mine = state.pieces[id]!;
  const options = mine.flatMap((position, piece) => {
    if (position === -1) return state.dice === 6 && !mine.includes(0) ? [piece] : [];
    const to = position + state.dice!;
    if (to > LAST || mine.includes(to)) return [];
    // Im Ziel wird nicht übersprungen.
    return mine.some((p) => p >= TRACK && p > position && p < to) ? [] : [piece];
  });
  // Mit einer 6 muss eine Figur heraus, wenn das möglich ist.
  const leaving = options.filter((piece) => mine[piece] === -1);
  return leaving.length > 0 ? leaving.slice(0, 1) : options;
}

/** Drei Versuche, wenn sich auch mit 1 bis 5 nichts bewegen ließe. */
function triesFor(state: State): number {
  return [1, 2, 3, 4, 5].some((dice) => movable({ ...state, dice }).length > 0) ? 1 : 3;
}

function nextTurn(state: State, sameAgain = false) {
  if (!sameAgain) state.turn = (state.turn + 1) % state.order.length;
  state.dice = null;
  state.tries = triesFor(state);
}

export const ludo: GameDefinition<State, Move, View> = {
  meta: {
    id: 'ludo',
    name: 'Ludo',
    description: 'Vier Figuren einmal herum und sicher ins Ziel.',
    rules: [
      'Würfle und ziehe eine deiner vier Figuren. Mit einer 6 kommt eine Figur aus dem Haus, und du darfst noch einmal würfeln.',
      'Kannst du nur mit einer 6 weiter, hast du drei Versuche.',
      'Landest du auf einer fremden Figur, muss sie zurück ins Haus. Auf eigene Figuren darfst du nicht ziehen.',
      'Nach einer Runde geht es in die vier Zielfelder deiner Farbe. Dort darf keine Figur übersprungen werden, und die Augenzahl muss genau passen.',
      'Wer zuerst alle vier Figuren im Ziel hat, gewinnt.',
    ],
    minPlayers: 2,
    maxPlayers: 4,
  },
  moveSchema,

  setup({ players }) {
    const seats = players.length === 2 ? [0, 2] : [0, 1, 2, 3];
    return {
      order: players.map((p) => p.id),
      seats: Object.fromEntries(players.map((p, i) => [p.id, seats[i]!])),
      pieces: Object.fromEntries(players.map((p) => [p.id, Array(PIECES).fill(-1)])),
      turn: 0,
      dice: null,
      tries: 3,
      last: null,
      rolls: 0,
      winner: null,
    };
  },

  applyMove(state, move, playerId, { random }) {
    if (state.order[state.turn] !== playerId) return { ok: false, error: 'Du bist gerade nicht am Zug.' };

    if (move.type === 'roll') {
      if (state.dice !== null) return { ok: false, error: 'Ziehe zuerst eine Figur.' };
      const roll = 1 + Math.floor(random() * 6);
      state.dice = roll;
      state.rolls++;
      state.tries--;
      const stuck = movable(state).length === 0;
      state.last = { by: playerId, roll, stuck };
      if (stuck) {
        if (roll === 6) nextTurn(state, true);
        else if (state.tries > 0) state.dice = null;
        else nextTurn(state);
      }
      return { ok: true, state };
    }

    if (!movable(state).includes(move.piece)) return { ok: false, error: 'Diese Figur kann nicht ziehen.' };
    const mine = state.pieces[playerId]!;
    const from = mine[move.piece]!;
    const to = from === -1 ? 0 : from + state.dice!;
    mine[move.piece] = to;
    if (to < TRACK) {
      const field = trackField(state.seats[playerId]!, to);
      for (const id of state.order) {
        if (id === playerId) continue;
        const hit = state.pieces[id]!.findIndex((p) => p >= 0 && p < TRACK && trackField(state.seats[id]!, p) === field);
        if (hit >= 0) {
          state.pieces[id]![hit] = -1;
          state.last!.captured = id;
        }
      }
    }
    if (mine.every((p) => p >= TRACK)) state.winner = playerId;
    else nextTurn(state, state.dice === 6);
    return { ok: true, state };
  },

  viewFor: (state) => ({ ...state, movable: movable(state) }),
  getResult: (state) => (state.winner ? { winners: [state.winner] } : null),

  /** Nach einem Zug warten, bis die Figur gelaufen und eine geschlagene zu Hause ist, sonst bis der Würfel liegt. */
  botPace: ({ last, dice }) => (last && !last.stuck && dice === null ? 0.7 + last.roll * 0.38 + (last.captured ? 1 : 0) : 1.8),
  bot(view, playerId, { random, level }) {
    if (view.order[view.turn] !== playerId) return null;
    if (view.dice === null) return { type: 'roll' };
    if (level === 'leicht') return { type: 'move', piece: view.movable[Math.floor(random() * view.movable.length)]! };
    const seat = view.seats[playerId]!;
    /** Fremde Figuren, die dieses Feld mit einem Wurf erreichen */
    const threats = (position: number) => {
      if (position < 0 || position >= TRACK) return 0;
      const field = trackField(seat, position);
      return view.order.filter((id) => id !== playerId).flatMap((id) => view.pieces[id]!.map((p) => ({ id, p }))).filter(({ id, p }) => {
        const distance = p === -1 ? 0 : (field - trackField(view.seats[id]!, p) + TRACK) % TRACK;
        return p >= 0 && p < TRACK && distance >= 1 && distance <= 6 && p + distance < TRACK;
      }).length;
    };
    const worth = (piece: number) => {
      const from = view.pieces[playerId]![piece]!;
      const to = from === -1 ? 0 : from + view.dice!;
      const captures = to < TRACK && view.order.some((id) => id !== playerId && view.pieces[id]!.some((p) => p >= 0 && p < TRACK && trackField(view.seats[id]!, p) === trackField(seat, to)));
      if (level === 'schwer') {
        const loss = threats(to) * (to + 10) - threats(from) * (from + 10);
        return (captures ? 60 : 0) + (from < TRACK && to >= TRACK ? 25 : 0) + (from === 0 ? 20 : 0) + from * 0.3 - loss * 0.6 + random();
      }
      return (captures ? 100 : 0) + (from < TRACK && to >= TRACK ? 60 : 0) + (from === 0 ? 30 : 0) + from + random() * 8;
    };
    return { type: 'move', piece: view.movable.reduce((a, b) => (worth(b) > worth(a) ? b : a)) };
  },

  onPlayerLeft(state, playerId) {
    const index = state.order.indexOf(playerId);
    if (index < 0) return state;
    const wasTurn = index === state.turn;
    state.order.splice(index, 1);
    delete state.pieces[playerId];
    if (state.order.length === 1) return { ...state, turn: 0, dice: null, winner: state.order[0]! };
    if (index < state.turn) state.turn--;
    state.turn %= state.order.length;
    if (wasTurn) nextTurn(state, true);
    return state;
  },
};
