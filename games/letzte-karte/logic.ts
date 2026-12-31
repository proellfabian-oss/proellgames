import type { GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';

const HAND_SIZE = 7;
const PENALTY = 2;

export const COLORS = ['rot', 'gelb', 'gruen', 'blau'] as const;
export type Color = (typeof COLORS)[number];
export type Value = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'aussetzen' | 'richtung' | 'plus2' | 'farbwahl' | 'plus4';

export interface Card {
  id: number;
  /** null = Farbwechsel oder +4 */
  color: Color | null;
  value: Value;
}

const moveSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('play'),
    card: z.int(),
    color: z.enum(COLORS).optional(),
    /** "Uno!" angesagt */
    announce: z.boolean().optional(),
  }),
  z.object({ type: z.literal('draw') }),
  z.object({ type: z.literal('pass') }),
  /** Antwort auf eine +4: ziehen oder anzweifeln */
  z.object({ type: z.literal('accept') }),
  z.object({ type: z.literal('doubt') }),
]);
export type Move = z.infer<typeof moveSchema>;

export interface LastEvent {
  by: string;
  action: 'play' | 'draw' | 'pass' | 'start' | 'accept' | 'caught' | 'wrong';
  /** Wer durch die Karte aussetzen oder ziehen muss. */
  target?: string;
  drawn?: number;
  forgot?: boolean;
  /** Mit Farbwechsel oder +4 gewählte Farbe */
  color?: Color;
}

export interface State {
  order: string[];
  hands: Record<string, Card[]>;
  /** Oberste Karte liegt am Ende. */
  pile: Card[];
  discard: Card[];
  color: Color;
  turn: number;
  direction: 1 | -1;
  /** Gerade gezogene Karte, die noch gelegt werden darf. */
  drawn: number | null;
  last: LastEvent | null;
  /** Züge in Folge, in denen niemand legen oder ziehen konnte. */
  stuck: number;
  winner: string | null;
  /** Eine +4 liegt, und die Person am Zug muss antworten. guilty = by hätte die Farbe bedienen können. */
  doubt?: { by: string; guilty: boolean } | null;
  /** Fehlt in Partien aus Version 1.4 und älter, die noch Orange und Violett hatten. */
  classic?: true;
}

export interface View {
  order: string[];
  counts: Record<string, number>;
  hand: Card[] | null;
  top: Card;
  color: Color;
  turn: number;
  direction: 1 | -1;
  drawn: number | null;
  last: LastEvent | null;
  /** Wer die +4 gelegt hat, auf die gerade geantwortet wird */
  doubt: string | null;
}

/** Stellt eine ältere laufende Partie auf die neuen Farben um. */
function renew(state: State): State {
  if (state.classic) return state;
  const swap = (c: Color): Color => ({ orange: 'rot', violett: 'gelb' } as Record<string, Color>)[c] ?? c;
  const cards = (all: Card[]) => all.map((c) => (c.color ? { ...c, color: swap(c.color) } : c));
  return {
    ...state, classic: true, color: swap(state.color), pile: cards(state.pile), discard: cards(state.discard),
    hands: Object.fromEntries(Object.entries(state.hands).map(([id, hand]) => [id, cards(hand)])),
  };
}

export const canPlay = (card: Card, top: Card, color: Color) =>
  card.color === null || card.color === color || card.value === top.value;

export function createDeck(): Card[] {
  const deck: Omit<Card, 'id'>[] = [];
  for (const color of COLORS) {
    deck.push({ color, value: '0' });
    for (const value of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'aussetzen', 'richtung', 'plus2'] as const) {
      deck.push({ color, value }, { color, value });
    }
  }
  for (let i = 0; i < 4; i++) deck.push({ color: null, value: 'farbwahl' }, { color: null, value: 'plus4' });
  return deck.map((card, id) => ({ id, ...card }));
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

function drawCards(state: State, playerId: string, count: number, random: () => number): Card[] {
  const got: Card[] = [];
  while (got.length < count) {
    if (state.pile.length === 0) {
      state.pile = shuffle(state.discard.splice(0, state.discard.length - 1), random);
      if (state.pile.length === 0) break; // alle Karten sind auf den Händen
    }
    got.push(state.pile.pop()!);
  }
  state.hands[playerId]!.push(...got);
  return got;
}

const seat = (state: State, steps: number) => {
  const n = state.order.length;
  return (((state.turn + state.direction * steps) % n) + n) % n;
};

function advance(state: State, steps = 1) {
  state.turn = seat(state, steps);
  state.drawn = null;
}

const colorOrder = (c: Card) => (c.color ? COLORS.indexOf(c.color) : COLORS.length);
const sorted = (hand: Card[]) => [...hand].sort((a, b) => colorOrder(a) - colorOrder(b) || a.id - b.id);

export const letzteKarte: GameDefinition<State, Move, View> = {
  meta: {
    id: 'letzte-karte',
    name: 'Uno',
    description: 'Farbe oder Zeichen bedienen und zuerst alle Karten loswerden.',
    rules: [
      `Alle beginnen mit ${HAND_SIZE} Karten. Lege eine Karte, die in Farbe oder Zeichen zur obersten Karte passt.`,
      'Passt nichts oder willst du nicht legen, zieh eine Karte. Passt sie, darfst du sie sofort legen.',
      'Aussetzen: Die nächste Person ist nicht dran. Richtungswechsel: Es geht andersherum weiter, zu zweit bist du gleich noch einmal dran.',
      '+2: Die nächste Person zieht zwei Karten und setzt aus. Weitergeben geht nicht.',
      'Der Farbwechsel passt immer. Du bestimmst die neue Farbe.',
      '+4: Du bestimmst die Farbe, die nächste Person zieht vier Karten und setzt aus. Erlaubt ist das nur, wenn du keine Karte in der liegenden Farbe hast.',
      'Eine +4 darf man anzweifeln. War sie nicht erlaubt, zieht vier, wer sie gelegt hat. War sie erlaubt, zieht sechs und setzt aus, wer gezweifelt hat.',
      'Ist die erste offene Karte eine Aktionskarte, wirkt sie sofort auf die Person, die beginnt.',
      `Bevor du deine vorletzte Karte legst, tippe auf „Uno!“. Vergisst du es, ziehst du ${PENALTY} Karten.`,
      'Wer zuerst keine Karte mehr hat, gewinnt.',
    ],
    minPlayers: 2,
    maxPlayers: 10,
  },
  moveSchema,

  setup({ players, random }) {
    const pile = shuffle(createDeck(), random);
    const hands = Object.fromEntries(players.map((p) => [p.id, pile.splice(-HAND_SIZE)]));
    // Farbwechsel und +4 können nicht oben liegen, sie werden zurückgelegt.
    const start = pile.findLastIndex((c) => c.color !== null);
    const [first] = pile.splice(start, 1);
    const state: State = {
      order: players.map((p) => p.id),
      hands,
      pile,
      discard: [first!],
      color: first!.color!,
      turn: 0,
      direction: 1,
      drawn: null,
      last: null,
      stuck: 0,
      winner: null,
      doubt: null,
      classic: true,
    };
    const target = state.order[0]!;
    if (first!.value === 'richtung') {
      // Wer gegeben hat, beginnt, und es geht andersherum.
      state.direction = -1;
      state.turn = state.order.length - 1;
    } else if (first!.value === 'aussetzen' || first!.value === 'plus2') {
      state.last = { by: target, action: 'start', target };
      if (first!.value === 'plus2') state.last.drawn = drawCards(state, target, 2, random).length;
      state.turn = 1;
    }
    return state;
  },

  applyMove(old, move, playerId, { random }) {
    const state = renew(old);
    if (state.order[state.turn] !== playerId) return { ok: false, error: 'Du bist gerade nicht am Zug.' };
    const hand = state.hands[playerId]!;

    if (move.type === 'accept' || move.type === 'doubt') {
      if (!state.doubt) return { ok: false, error: 'Gerade liegt keine +4, die dich trifft.' };
      const { by, guilty } = state.doubt;
      state.doubt = null;
      if (move.type === 'doubt' && guilty) {
        // Erwischt: Die andere Person zieht, und du spielst normal weiter.
        state.last = { by: playerId, action: 'caught', target: by, drawn: drawCards(state, by, 4, random).length };
        return { ok: true, state };
      }
      state.last = { by: playerId, action: move.type === 'doubt' ? 'wrong' : 'accept', drawn: drawCards(state, playerId, move.type === 'doubt' ? 6 : 4, random).length };
      advance(state);
      return { ok: true, state };
    }
    if (state.doubt) return { ok: false, error: 'Zieh die vier Karten oder zweifle die +4 an.' };

    if (move.type === 'pass') {
      if (state.drawn === null) return { ok: false, error: 'Zieh zuerst eine Karte.' };
      state.last = { by: playerId, action: 'pass' };
      advance(state);
      return { ok: true, state };
    }

    if (move.type === 'draw') {
      if (state.drawn !== null) return { ok: false, error: 'Du hast schon gezogen.' };
      const [card] = drawCards(state, playerId, 1, random);
      state.last = { by: playerId, action: card ? 'draw' : 'pass' };
      if (!card) {
        advance(state);
        // Niemand kann mehr ziehen oder will legen: Wer am wenigsten Karten hat, gewinnt.
        if (++state.stuck >= state.order.length) {
          state.winner = state.order.reduce((a, b) => (state.hands[b]!.length < state.hands[a]!.length ? b : a));
        }
        return { ok: true, state };
      }
      state.stuck = 0;
      if (canPlay(card, state.discard.at(-1)!, state.color)) state.drawn = card.id;
      else advance(state);
      return { ok: true, state };
    }

    const index = hand.findIndex((c) => c.id === move.card);
    const card = hand[index];
    if (!card) return { ok: false, error: 'Diese Karte hast du nicht.' };
    if (state.drawn !== null && card.id !== state.drawn) {
      return { ok: false, error: 'Nach dem Ziehen darfst du nur die gezogene Karte legen.' };
    }
    if (!canPlay(card, state.discard.at(-1)!, state.color)) return { ok: false, error: 'Diese Karte passt nicht.' };
    const color = card.color ?? move.color;
    if (!color) return { ok: false, error: 'Wähle eine Farbe.' };

    // Eine +4 ist nur erlaubt, wenn man die liegende Farbe nicht bedienen kann.
    const guilty = hand.some((c) => c.color === state.color);
    hand.splice(index, 1);
    state.discard.push(card);
    state.color = color;
    state.stuck = 0;
    state.last = { by: playerId, action: 'play', ...(card.color === null && { color }) };
    if (hand.length === 0) {
      state.winner = playerId;
      return { ok: true, state };
    }
    if (hand.length === 1 && !move.announce) {
      drawCards(state, playerId, PENALTY, random);
      state.last.forgot = true;
    }

    let steps = 1;
    if (card.value === 'richtung') {
      state.direction = state.direction === 1 ? -1 : 1;
      if (state.order.length === 2) steps = 2;
    }
    if (card.value === 'plus4') state.doubt = { by: playerId, guilty };
    if (card.value === 'aussetzen' || card.value === 'plus2') {
      const target = state.order[seat(state, 1)]!;
      state.last.target = target;
      if (card.value === 'plus2') state.last.drawn = drawCards(state, target, 2, random).length;
      steps = 2;
    }
    advance(state, steps);
    return { ok: true, state };
  },

  viewFor(old, playerId) {
    const state = renew(old);
    return {
      order: state.order,
      counts: Object.fromEntries(state.order.map((id) => [id, state.hands[id]!.length])),
      hand: playerId && state.hands[playerId] ? sorted(state.hands[playerId]) : null,
      top: state.discard.at(-1)!,
      color: state.color,
      turn: state.turn,
      direction: state.direction,
      drawn: playerId === state.order[state.turn] ? state.drawn : null,
      last: state.last,
      doubt: state.doubt?.by ?? null,
    };
  },

  getResult: (state) => (state.winner ? { winners: [state.winner] } : null),

  botPace: 1.6,
  bot(view, playerId, { random, level }) {
    if (view.order[view.turn] !== playerId || !view.hand) return null;
    const hand = view.hand;
    if (view.doubt) {
      // Wer noch viele Karten hat, hatte die Farbe wahrscheinlich.
      const suspicious = view.counts[view.doubt]! >= 4;
      return { type: random() < { leicht: 0.15, mittel: 0.25, schwer: suspicious ? 0.4 : 0.05 }[level] ? 'doubt' : 'accept' };
    }
    const options = hand.filter((c) => (view.drawn === null || c.id === view.drawn) && canPlay(c, view.top, view.color));
    if (options.length === 0) return { type: view.drawn === null ? 'draw' : 'pass' };
    const count = (color: Color) => hand.filter((c) => c.color === color).length;
    const step = view.order.length + view.direction;
    const danger = view.counts[view.order[(view.turn + step) % view.order.length]!]! <= 2;
    const worth = (c: Card) => {
      if (level === 'leicht') return random();
      // Eine unerlaubte +4 kann auffliegen.
      if (c.value === 'plus4' && count(view.color) > 0) return -30;
      // Farbwechsel und +4 aufheben, Aktionskarten bevorzugen
      const plain = /^\d$/.test(c.value);
      if (level === 'mittel') return (c.color === null ? 0 : plain ? 1 : 2) + random();
      // Aktionskarten für den Moment sparen, in dem die nächste Person fast fertig ist; sonst bei der stärksten Farbe bleiben
      const attack = c.value === 'plus2' || c.value === 'plus4' || c.value === 'aussetzen';
      return (danger && attack ? 20 : 0) + (c.color === null ? -10 : count(c.color)) + (plain ? 0 : 0.5) + random() * 0.5;
    };
    const card = options.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    const color = COLORS.reduce((a, b) => (count(b) > count(a) ? b : a));
    // Auch Bots vergessen manchmal die Ansage.
    return { type: 'play', card: card.id, color, announce: hand.length === 2 && random() < { leicht: 0.5, mittel: 0.85, schwer: 1 }[level] };
  },

  onPlayerLeft(state, playerId) {
    const index = state.order.indexOf(playerId);
    if (index < 0) return state;
    const wasTurn = index === state.turn;
    if (wasTurn || state.doubt?.by === playerId) state.doubt = null;
    state.order.splice(index, 1);
    state.pile.unshift(...state.hands[playerId]!);
    delete state.hands[playerId];
    if (state.order.length === 1) return { ...state, turn: 0, winner: state.order[0]! };
    if (index < state.turn || (wasTurn && state.direction === -1)) state.turn--;
    const n = state.order.length;
    state.turn = ((state.turn % n) + n) % n;
    if (wasTurn) state.drawn = null;
    return state;
  },
};
