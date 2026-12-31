import type { GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';

export const TRACK = 52;
export const PIECES = 4;
/** Felder je Farbe auf der Runde */
const QUARTER = TRACK / 4;
/** Ab hier läuft eine Figur in der eigenen Zielbahn, dort ist sie allein. */
export const LANE = TRACK - 1;
export const GOAL = LANE + 5;
/** Sicher sind je Farbe das Startfeld und das Sternfeld acht Schritte weiter. */
export const isSafe = (field: number) => field % QUARTER === 0 || field % QUARTER === 8;

const moveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('roll') }),
  z.object({ type: z.literal('move'), piece: z.int().min(0).max(PIECES - 1) }),
]);
export type Move = z.infer<typeof moveSchema>;

export interface State {
  order: string[];
  /** Platz (Farbe) je Spieler */
  seats: Record<string, number>;
  /** -1 = Haus, 0–50 = Schritte ab dem eigenen Start, 51–55 = Zielbahn, 56 = Ziel */
  pieces: Record<string, number[]>;
  turn: number;
  /** Gewürfelt und noch nicht gezogen */
  dice: number | null;
  /** Sechsen hintereinander in diesem Zug */
  sixes: number;
  /** bonus = noch ein Wurf fürs Schlagen oder Ankommen */
  last: { by: string; roll: number; stuck: boolean; burned?: boolean; captured?: string; bonus?: boolean } | null;
  rolls: number;
  winner: string | null;
}
export type View = State & { movable: number[] };

export const trackField = (seat: number, position: number) => (seat * QUARTER + position) % TRACK;
const onTrack = (position: number) => position >= 0 && position < LANE;

/** Fremde Figuren auf einem Feld der Runde */
const rivalsOn = (state: State, id: string, field: number) =>
  state.order.flatMap((other) => (other === id ? [] : state.pieces[other]!.flatMap((p, piece) => (onTrack(p) && trackField(state.seats[other]!, p) === field ? [{ id: other, piece }] : []))));

/** Zwei Figuren einer fremden Farbe auf einem ungeschützten Feld sperren den Weg. */
const isBlocked = (state: State, id: string, field: number) => {
  if (isSafe(field)) return false;
  const rivals = rivalsOn(state, id, field);
  return rivals.some((r, i) => rivals.findIndex((o) => o.id === r.id) !== i);
};

const target = (position: number, dice: number) => (position === -1 ? 0 : position + dice);

export function movable(state: State): number[] {
  if (state.dice === null) return [];
  const id = state.order[state.turn]!;
  const seat = state.seats[id]!;
  return state.pieces[id]!.flatMap((from, piece) => {
    if (from === -1) return state.dice === 6 ? [piece] : [];
    const to = target(from, state.dice!);
    if (to > GOAL) return [];
    for (let p = from + 1; p <= to && onTrack(p); p++) if (isBlocked(state, id, trackField(seat, p))) return [];
    return [piece];
  });
}

function nextTurn(state: State, sameAgain = false) {
  if (!sameAgain) {
    state.turn = (state.turn + 1) % state.order.length;
    state.sixes = 0;
  }
  state.dice = null;
}

export const ludo: GameDefinition<State, Move, View> = {
  meta: {
    id: 'ludo',
    name: 'Ludo',
    description: 'Vier Figuren einmal herum und sicher ins Ziel.',
    rules: [
      'Würfle und ziehe eine deiner vier Figuren. Aus dem Haus kommt eine Figur nur mit einer 6.',
      'Nach einer 6 würfelst du noch einmal. Bei der dritten 6 hintereinander verfällt der Wurf, und dein Zug ist vorbei.',
      'Landest du auf einer fremden Figur, muss sie zurück ins Haus. Dafür würfelst du noch einmal, ebenso, wenn eine Figur im Ziel ankommt.',
      'Auf Feldern mit Stern und auf den farbigen Startfeldern ist jede Figur sicher.',
      'Zwei Figuren derselben Farbe auf einem Feld ohne Schutz sind eine Sperre. Andere können sie weder schlagen noch überholen.',
      'Nach einer Runde geht es durch die Bahn deiner Farbe in die Mitte. Die letzte Augenzahl muss genau passen.',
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
      sixes: 0,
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
      if (roll === 6) state.sixes++;
      const burned = state.sixes === 3;
      const stuck = burned || movable(state).length === 0;
      state.last = { by: playerId, roll, stuck, ...(burned && { burned }) };
      if (stuck) nextTurn(state, roll === 6 && !burned);
      return { ok: true, state };
    }

    if (!movable(state).includes(move.piece)) return { ok: false, error: 'Diese Figur kann nicht ziehen.' };
    const mine = state.pieces[playerId]!;
    const to = target(mine[move.piece]!, state.dice!);
    mine[move.piece] = to;
    let bonus = to === GOAL;
    if (onTrack(to)) {
      const field = trackField(state.seats[playerId]!, to);
      if (!isSafe(field)) {
        for (const hit of rivalsOn(state, playerId, field)) {
          state.pieces[hit.id]![hit.piece] = -1;
          state.last!.captured = hit.id;
          bonus = true;
        }
      }
    }
    if (mine.every((p) => p === GOAL)) state.winner = playerId;
    else {
      if (bonus) state.last!.bonus = true;
      nextTurn(state, bonus || state.dice === 6);
    }
    return { ok: true, state };
  },

  viewFor(state) {
    if (state.sixes === undefined) throw new TypeError('Spielstand aus einer älteren Version');
    return { ...state, movable: movable(state) };
  },
  getResult: (state) => (state.winner ? { winners: [state.winner] } : null),

  /** Nach einem Zug warten, bis die Figur gelaufen und eine geschlagene zu Hause ist, sonst bis der Würfel liegt. */
  botPace: ({ last, dice }) => (last && !last.stuck && dice === null ? 0.7 + last.roll * 0.38 + (last.captured ? 1 : 0) : 1.8),
  bot(view, playerId, { random, level }) {
    if (view.order[view.turn] !== playerId) return null;
    if (view.dice === null) return { type: 'roll' };
    if (level === 'leicht') return { type: 'move', piece: view.movable[Math.floor(random() * view.movable.length)]! };
    const seat = view.seats[playerId]!;
    const mine = view.pieces[playerId]!;
    /** Fremde Figuren, die eine einzelne Figur auf diesem Feld mit einem Wurf schlagen können */
    const threats = (position: number, piece: number) => {
      if (!onTrack(position)) return 0;
      const field = trackField(seat, position);
      if (isSafe(field) || mine.some((p, i) => i !== piece && p === position)) return 0;
      return view.order.filter((id) => id !== playerId).flatMap((id) => view.pieces[id]!.map((p) => ({ id, p }))).filter(({ id, p }) => {
        if (!onTrack(p)) return false;
        const distance = (field - trackField(view.seats[id]!, p) + TRACK) % TRACK;
        return distance >= 1 && distance <= 6 && p + distance < LANE;
      }).length;
    };
    const worth = (piece: number) => {
      const from = mine[piece]!;
      const to = target(from, view.dice!);
      const field = trackField(seat, to);
      const captures = onTrack(to) && !isSafe(field) && rivalsOn(view, playerId, field).length > 0;
      const gain = (captures ? 60 : 0) + (to === GOAL ? 40 : 0) + (from < LANE && to >= LANE ? 20 : 0) + (from === -1 ? 30 : 0);
      if (level === 'mittel') return gain + from * 0.5 + random() * 15;
      const loss = threats(to, piece) * (to + 10) - threats(from, piece) * (from + 10);
      return gain + (onTrack(to) && isSafe(field) ? 8 : 0) + from * 0.3 - loss * 0.6 + random();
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
    if (wasTurn) {
      state.sixes = 0;
      state.dice = null;
    }
    return state;
  },
};
