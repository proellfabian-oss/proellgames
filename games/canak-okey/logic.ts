import type { GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';
import { botMove } from './bot.ts';
import { type Finish, finishes, HAND, kindOf, okeyOf, penalty, TILES } from './tiles.ts';

// Zahlen zum Anpassen
export const START_POINTS = 20;
export const HANDS = 5;
/** So viel legt jede Person vor jeder Partie in den Çanak. */
export const ANTE = 1;

const tile = z.int().min(0).max(TILES - 1);
const moveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('draw'), from: z.enum(['stock', 'discard']) }),
  z.object({ type: z.literal('discard'), tile }),
  z.object({ type: z.literal('finish'), tile }),
  z.object({ type: z.literal('show') }),
  z.object({ type: z.literal('ready') }),
]);
export type Move = z.infer<typeof moveSchema>;

export interface HandResult extends Finish {
  /** null = Der Stapel war leer, niemand gewinnt. */
  by: string | null;
  loss: number;
  /** Gewonnener Çanak, 0 = er bleibt stehen */
  pot: number;
}

export interface State {
  order: string[];
  points: Record<string, number>;
  pot: number;
  /** Laufende Nummer der Partie, ab 1 */
  round: number;
  starter: number;
  turn: number;
  phase: 'draw' | 'discard' | 'reveal' | 'over';
  hands: Record<string, number[]>;
  stock: number[];
  indicator: number;
  discards: Record<string, number[]>;
  /** Wer in dieser Partie schon am Zug war; danach darf die Gösterge nicht mehr gezeigt werden. */
  acted: string[];
  shownBy: string | null;
  /** Zuletzt gezogener Stein */
  drawn: number | null;
  /** Vom Nachbarn genommen: darf nicht gleich wieder abgelegt werden */
  taken: number | null;
  result: HandResult | null;
  ready: string[];
}
export interface View extends Omit<State, 'hands' | 'stock' | 'acted'> {
  hand: number[] | null;
  counts: Record<string, number>;
  stock: number;
  /** Wessen Ablage die Person am Zug nehmen darf */
  previous: string;
  canShow: boolean;
  handsTotal: number;
}

const previousOf = (order: string[], turn: number) => order[(turn + order.length - 1) % order.length]!;

function deal(state: State, random: () => number) {
  const tiles = Array.from({ length: TILES }, (_, i) => i);
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j]!, tiles[i]!];
  }
  // Ein falscher Okey kann nicht Gösterge sein.
  state.indicator = tiles.splice(tiles.findIndex((t) => kindOf(t) !== null), 1)[0]!;
  state.hands = {};
  state.discards = {};
  state.order.forEach((id, i) => {
    state.hands[id] = tiles.splice(0, HAND + (i === state.starter ? 1 : 0));
    state.discards[id] = [];
    state.points[id]! -= ANTE;
    state.pot += ANTE;
  });
  Object.assign(state, { stock: tiles, turn: state.starter, phase: 'discard', acted: [], shownBy: null, drawn: null, taken: null, result: null, ready: [] });
}

const lose = (state: State, id: string, amount: number) => {
  state.points[id] = Math.max(0, state.points[id]! - amount);
};

function endHand(state: State, result: HandResult) {
  state.result = result;
  const last = state.round >= HANDS || state.order.some((id) => state.points[id] === 0);
  state.phase = last ? 'over' : 'reveal';
  state.ready = [];
}

function continueIfReady(state: State, random: () => number) {
  if (state.phase !== 'reveal' || !state.order.every((id) => state.ready.includes(id))) return;
  state.round++;
  state.starter = (state.starter + 1) % state.order.length;
  deal(state, random);
}

const canShow = (state: State, id: string) =>
  (state.phase === 'draw' || state.phase === 'discard') && !state.shownBy && !state.acted.includes(id) && !!state.hands[id]?.some((t) => kindOf(t) === kindOf(state.indicator));

export const canakOkey: GameDefinition<State, Move, View> = {
  meta: {
    id: 'canak-okey',
    name: 'Çanak Okey',
    description: 'Der türkische Klassiker mit Steinen, Okey und dem Topf in der Mitte.',
    rules: [
      `Gespielt wird immer zu viert. Alle starten mit ${START_POINTS} Punkten. Vor jeder der ${HANDS} Partien legt jede Person ${ANTE} Punkt in den Çanak (Topf).`,
      'Zieh reihum einen Stein vom Stapel oder nimm den letzten Stein der Person links von dir. Leg danach einen rechts ab. Du kannst Steine ziehen oder erst den Stein und dann das Ziel antippen.',
      'Ziel sind 14 Steine in Gruppen: gleiche Zahl in drei oder vier Farben, oder mindestens drei aufeinanderfolgende Zahlen einer Farbe. 12-13-1 gilt, 13-1-2 nicht. Auch sieben Paare gleicher Steine zählen.',
      'Die Gösterge liegt offen. Der Stein mit der nächsthöheren Zahl in ihrer Farbe ist der Okey und ersetzt jeden Stein. Der falsche Okey (✽) steht nur für diesen einen Stein.',
      'Hast du die Gösterge selbst auf der Hand, kannst du sie bis zum Ende deines ersten Zuges zeigen: Alle anderen verlieren 1 Punkt.',
      'Beendest du die Partie, verlieren alle anderen 2 Punkte. Das verdoppelt sich jeweils, wenn du den Okey als letzten Stein ablegst, sieben Paare hast oder nur eine Farbe.',
      'Mit einer dieser drei Besonderheiten gewinnst du auch den Çanak. Sonst bleibt er stehen und wächst. In der letzten Partie bekommt ihn, wer sie gewinnt.',
      'Ist der Stapel leer, endet die Partie ohne Wertung. Das Spiel endet nach der letzten Partie oder sobald jemand keine Punkte mehr hat. Die meisten Punkte gewinnen.',
    ],
    minPlayers: 4,
    maxPlayers: 4,
  },
  moveSchema,

  setup({ players, random }) {
    const order = players.map((p) => p.id);
    const state = { order, points: Object.fromEntries(order.map((id) => [id, START_POINTS])), pot: 0, round: 1, starter: 0 } as unknown as State;
    deal(state, random);
    return state;
  },

  applyMove(state, move, playerId, { random }) {
    const hand = state.hands[playerId];
    if (!hand) return { ok: false, error: 'Du spielst nicht mehr mit.' };
    if (move.type === 'ready') {
      if (state.phase !== 'reveal') return { ok: false, error: 'Die Partie läuft noch.' };
      if (!state.ready.includes(playerId)) state.ready.push(playerId);
      continueIfReady(state, random);
      return { ok: true, state };
    }
    if (move.type === 'show') {
      if (!canShow(state, playerId)) return { ok: false, error: 'Du kannst die Gösterge nicht zeigen.' };
      state.shownBy = playerId;
      for (const id of state.order) if (id !== playerId) lose(state, id, 1);
      return { ok: true, state };
    }
    if (state.phase === 'reveal') return { ok: false, error: 'Die Partie ist vorbei.' };
    if (state.order[state.turn] !== playerId) return { ok: false, error: 'Du bist gerade nicht am Zug.' };

    if (move.type === 'draw') {
      if (state.phase !== 'draw') return { ok: false, error: 'Leg zuerst einen Stein ab.' };
      const pile = move.from === 'stock' ? state.stock : state.discards[previousOf(state.order, state.turn)]!;
      const drawn = pile.pop();
      if (drawn === undefined) return { ok: false, error: 'Hier liegt kein Stein.' };
      hand.push(drawn);
      state.drawn = drawn;
      state.taken = move.from === 'discard' ? drawn : null;
      state.phase = 'discard';
      return { ok: true, state };
    }

    if (state.phase !== 'discard') return { ok: false, error: 'Zieh zuerst einen Stein.' };
    if (!hand.includes(move.tile)) return { ok: false, error: 'Diesen Stein hast du nicht.' };
    if (move.type === 'finish') {
      const win = finishes(hand, okeyOf(state.indicator)).find((f) => f.tile === move.tile);
      if (!win) return { ok: false, error: 'Damit geht deine Hand noch nicht auf.' };
      const loss = penalty(win.features);
      for (const id of state.order) if (id !== playerId) lose(state, id, loss);
      const pot = win.features.length > 0 || state.round >= HANDS ? state.pot : 0;
      state.points[playerId]! += pot;
      state.pot -= pot;
      endHand(state, { ...win, by: playerId, loss, pot });
      return { ok: true, state };
    }
    if (move.tile === state.taken) return { ok: false, error: 'Den gerade genommenen Stein darfst du nicht gleich wieder ablegen.' };
    hand.splice(hand.indexOf(move.tile), 1);
    state.discards[playerId]!.push(move.tile);
    if (!state.acted.includes(playerId)) state.acted.push(playerId);
    state.drawn = null;
    state.taken = null;
    if (state.stock.length === 0) {
      endHand(state, { by: null, tile: move.tile, features: [], groups: [], loss: 0, pot: 0 });
      return { ok: true, state };
    }
    state.turn = (state.turn + 1) % state.order.length;
    state.phase = 'draw';
    return { ok: true, state };
  },

  viewFor({ hands, stock, acted: _, ...open }, playerId) {
    const mine = playerId !== null && open.order[open.turn] === playerId;
    return {
      ...open,
      // Was jemand vom Stapel zieht, ist geheim.
      drawn: mine ? open.drawn : open.taken,
      hand: (playerId && hands[playerId]) || null,
      counts: Object.fromEntries(open.order.map((id) => [id, hands[id]!.length])),
      stock: stock.length,
      previous: previousOf(open.order, open.turn),
      canShow: playerId !== null && canShow({ hands, stock, acted: _, ...open }, playerId),
      handsTotal: HANDS,
    };
  },

  getResult(state) {
    if (state.phase !== 'over') return null;
    const ranking = state.order.map((playerId) => ({ playerId, score: state.points[playerId]! })).sort((a, b) => b.score - a.score);
    return { winners: ranking.filter((r) => r.score === ranking[0]!.score).map((r) => r.playerId), ranking };
  },

  botPace: 1.3,
  bot: botMove,

  // Ohne onPlayerLeft: Okey geht nur zu viert. Verlässt jemand den Raum, endet das Spiel in der Lobby.
};
