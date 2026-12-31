import type { GameContext, GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';

const MAX_PIPS = 6;
/** Wer zuerst so viele Punkte hat, gewinnt. */
export const TARGET = 100;
const PAUSE_MS = 12_000;

export interface Tile {
  id: number;
  a: number;
  b: number;
}
const side = z.enum(['left', 'right']);
export type Side = z.infer<typeof side>;
const moveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('play'), tile: z.int(), side }),
  z.object({ type: z.literal('draw') }),
  z.object({ type: z.literal('pass') }),
  z.object({ type: z.literal('ready'), round: z.int() }),
]);
export type Move = z.infer<typeof moveSchema>;

export interface State {
  order: string[];
  bots: string[];
  round: number;
  scores: Record<string, number>;
  /** Ergebnis der Runde, solange die Steine offen liegen. Leere winners = Gleichstand, niemand punktet. */
  pause: { winners: string[]; points: number; until: number; ready: string[] } | null;
  hands: Record<string, Tile[]>;
  stock: Tile[];
  /** Von links nach rechts, so gedreht, dass die Seiten zusammenpassen */
  line: Tile[];
  turn: number;
  passes: number;
  last: { by: string; action: 'play' | 'draw' | 'pass' | 'open'; tile?: number } | null;
  /** null = läuft */
  winners: string[] | null;
}
export interface View extends Omit<State, 'hands' | 'stock' | 'winners' | 'passes' | 'bots'> {
  hand: Tile[] | null;
  counts: Record<string, number>;
  stock: number;
  /** Augen auf der Hand, erst nach der Runde */
  pips: Record<string, number> | null;
}

export const ends = (line: Tile[]) => ({ left: line[0]!.a, right: line.at(-1)!.b });
export function sides(tile: Tile, line: Tile[]): Side[] {
  const { left, right } = ends(line);
  return (['left', 'right'] as const).filter((s) => [tile.a, tile.b].includes(s === 'left' ? left : right));
}
const sum = (tiles: Tile[]) => tiles.reduce((n, t) => n + t.a + t.b, 0);
const canPlay = (state: State, id: string) => state.hands[id]!.some((t) => sides(t, state.line).length > 0);

function advance(state: State) {
  state.turn = (state.turn + 1) % state.order.length;
}
/** Wer die Runde gewinnt, bekommt die Augen der anderen, bei blockierter Kette abzüglich der eigenen. */
function finishRound(state: State, now: number) {
  const pips = state.order.map((id) => sum(state.hands[id]!));
  const low = Math.min(...pips);
  const best = state.order.filter((_, i) => pips[i] === low);
  const points = best.length === 1 ? pips.reduce((a, b) => a + b, 0) - 2 * low : 0;
  if (best.length === 1) state.scores[best[0]!]! += points;
  state.pause = { winners: best.length === 1 ? best : [], points, until: now + PAUSE_MS, ready: [] };
  if (state.scores[best[0]!]! >= TARGET) state.winners = best;
}
const humansReady = (state: State) => state.order.every((id) => state.bots.includes(id) || state.pause!.ready.includes(id));

function deal(state: State, random: GameContext['random']) {
  const tiles: Tile[] = [];
  for (let a = 0; a <= MAX_PIPS; a++) for (let b = a; b <= MAX_PIPS; b++) tiles.push({ id: tiles.length, a, b });
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j]!, tiles[i]!];
  }
  const { order } = state;
  const hands = Object.fromEntries(order.map((id) => [id, tiles.splice(0, order.length === 2 ? 7 : 5)]));
  // Doppelsteine zählen vor allen anderen, danach die Augensumme.
  const rank = (t: Tile) => (t.a === t.b ? 100 : 0) + t.a + t.b;
  const all = order.flatMap((id) => hands[id]!.map((tile) => ({ id, tile })));
  const opening = all.reduce((x, y) => (rank(y.tile) > rank(x.tile) ? y : x));
  hands[opening.id] = hands[opening.id]!.filter((t) => t.id !== opening.tile.id);
  Object.assign(state, {
    round: state.round + 1,
    pause: null,
    hands,
    stock: tiles,
    line: [opening.tile],
    turn: (order.indexOf(opening.id) + 1) % order.length,
    passes: 0,
    last: { by: opening.id, action: 'open', tile: opening.tile.id },
  } satisfies Partial<State>);
}

export const domino: GameDefinition<State, Move, View> = {
  meta: {
    id: 'domino',
    name: 'Domino',
    description: 'Passende Steine anlegen und die Hand leeren.',
    rules: [
      'Zu zweit bekommt jede Person 7 Steine, zu dritt oder viert 5. Der höchste Doppelstein eröffnet automatisch.',
      'Lege reihum einen Stein an ein Ende der Kette. Die Augenzahlen müssen übereinstimmen.',
      'Passt keiner, ziehst du, bis einer passt. Ist der Vorrat leer, setzt du aus.',
      'Wer zuerst alle Steine gelegt hat, gewinnt die Runde und bekommt so viele Punkte, wie die anderen noch Augen auf der Hand haben.',
      'Kann niemand mehr legen, gewinnt die Runde, wer die wenigsten Augen hat. Die eigenen Augen werden abgezogen, bei Gleichstand gibt es keine Punkte.',
      `Wer zuerst ${TARGET} Punkte hat, gewinnt das Spiel.`,
    ],
    minPlayers: 2,
    maxPlayers: 4,
  },
  moveSchema,

  setup({ players, random }) {
    const order = players.map((p) => p.id);
    const state: State = {
      order, bots: players.filter((p) => p.bot).map((p) => p.id), round: 0, scores: Object.fromEntries(order.map((id) => [id, 0])), pause: null,
      hands: {}, stock: [], line: [], turn: 0, passes: 0, last: null, winners: null,
    };
    deal(state, random);
    return state;
  },

  applyMove(state, move, playerId, { random, now }) {
    if (move.type === 'ready') {
      // Nachzügler aus der vorigen Runde werden still ignoriert.
      if (state.pause && move.round === state.round && state.order.includes(playerId) && !state.pause.ready.includes(playerId)) {
        state.pause.ready.push(playerId);
        if (humansReady(state)) deal(state, random);
      }
      return { ok: true, state };
    }
    if (state.pause) return { ok: false, error: 'Die Runde ist vorbei.' };
    if (state.order[state.turn] !== playerId) return { ok: false, error: 'Du bist gerade nicht am Zug.' };
    const hand = state.hands[playerId]!;

    if (move.type === 'play') {
      const index = hand.findIndex((t) => t.id === move.tile);
      const tile = hand[index];
      if (!tile) return { ok: false, error: 'Diesen Stein hast du nicht.' };
      if (!sides(tile, state.line).includes(move.side)) return { ok: false, error: 'Der Stein passt hier nicht.' };
      const { left, right } = ends(state.line);
      const flipped = { ...tile, a: tile.b, b: tile.a };
      if (move.side === 'left') state.line.unshift(tile.b === left ? tile : flipped);
      else state.line.push(tile.a === right ? tile : flipped);
      hand.splice(index, 1);
      state.passes = 0;
      state.last = { by: playerId, action: 'play', tile: tile.id };
      if (hand.length === 0) finishRound(state, now);
      else advance(state);
      return { ok: true, state };
    }

    if (canPlay(state, playerId)) return { ok: false, error: 'Du hast einen passenden Stein.' };
    if (move.type === 'draw') {
      const tile = state.stock.pop();
      if (!tile) return { ok: false, error: 'Der Vorrat ist leer.' };
      hand.push(tile);
      state.last = { by: playerId, action: 'draw' };
      return { ok: true, state };
    }
    if (state.stock.length > 0) return { ok: false, error: 'Zieh zuerst einen Stein.' };
    state.last = { by: playerId, action: 'pass' };
    if (++state.passes >= state.order.length) finishRound(state, now);
    else advance(state);
    return { ok: true, state };
  },

  viewFor(state, playerId) {
    if (!state.scores) throw new TypeError('Spielstand aus einer älteren Version');
    return {
      order: state.order,
      round: state.round,
      scores: state.scores,
      pause: state.pause,
      line: state.line,
      turn: state.turn,
      last: state.last,
      stock: state.stock.length,
      hand: (playerId && state.hands[playerId]) || null,
      counts: Object.fromEntries(state.order.map((id) => [id, state.hands[id]!.length])),
      pips: state.pause && Object.fromEntries(state.order.map((id) => [id, sum(state.hands[id]!)])),
    };
  },

  getResult: (state) =>
    state.winners && { winners: state.winners, ranking: state.order.map((playerId) => ({ playerId, score: state.scores[playerId]! })).sort((a, b) => b.score - a.score) },

  nextTimer: (state) => (state.winners ? null : (state.pause?.until ?? null)),
  onTimer(state, { random }) {
    deal(state, random);
    return state;
  },

  botPace: 1.4,
  bot(view, playerId, { random, level }) {
    if (view.pause || view.order[view.turn] !== playerId || !view.hand) return null;
    const options = view.hand.filter((t) => sides(t, view.line).length > 0);
    if (options.length === 0) return { type: view.stock > 0 ? 'draw' : 'pass' };
    if (level === 'leicht') {
      const tile = options[Math.floor(random() * options.length)]!;
      return { type: 'play', tile: tile.id, side: sides(tile, view.line)[0]! };
    }
    if (level === 'schwer') {
      // Enden bevorzugen, die zur eigenen Hand passen und bei anderen selten sind
      const visible = [...view.hand, ...view.line];
      let best: { move: Move; value: number } | null = null;
      for (const tile of options) {
        for (const side of sides(tile, view.line)) {
          const { left, right } = ends(view.line);
          const at = side === 'left' ? left : right;
          const open = [tile.a === at ? tile.b : tile.a, side === 'left' ? right : left];
          const others = view.hand.filter((t) => t.id !== tile.id);
          const own = others.filter((t) => open.includes(t.a) || open.includes(t.b)).length;
          const unseen = [...new Set(open)].reduce((n, pip) => n + MAX_PIPS + 1 - visible.filter((t) => t.a === pip || t.b === pip).length, 0);
          const value = own * 3 - unseen * 1.5 + (tile.a + tile.b) * 0.4 + (tile.a === tile.b ? 3 : 0) + random() * 0.5;
          if (!best || value > best.value) best = { move: { type: 'play', tile: tile.id, side }, value };
        }
      }
      return best!.move;
    }
    // Schwere Steine und Doppelsteine zuerst loswerden
    const worth = (t: Tile) => t.a + t.b + (t.a === t.b ? 3 : 0) + random() * 3;
    const tile = options.reduce((x, y) => (worth(y) > worth(x) ? y : x));
    const fits = sides(tile, view.line);
    return { type: 'play', tile: tile.id, side: fits[Math.floor(random() * fits.length)]! };
  },

  onPlayerLeft(state, playerId, { random }) {
    const index = state.order.indexOf(playerId);
    if (index < 0) return state;
    state.order.splice(index, 1);
    state.stock.unshift(...state.hands[playerId]!);
    delete state.hands[playerId];
    delete state.scores[playerId];
    state.passes = 0;
    if (index < state.turn) state.turn--;
    state.turn %= state.order.length;
    if (state.order.length === 1) state.winners = [...state.order];
    else if (state.pause && humansReady(state)) deal(state, random);
    return state;
  },
};
