import type { GameContext, GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';

// Hier anpassen. Gespielt wird nur um Spielchips.
export const ROUNDS = 8;
export const START_CHIPS = 500;
export const MIN_BET = 10;
const DECKS = 2;
const BET_MS = 25_000;
const TURN_MS = 25_000;
/** Pause zwischen den Karten der Bank */
const DEALER_MS = 1_000;
const REVEAL_MS = 7_000;
/** Zeit zum Austeilen, bevor die erste Person dran ist */
const DEAL_MS = 1_500;
const DEALER_STANDS = 17;

const round = z.int();
const moveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bet'), round, amount: z.int().min(MIN_BET).max(1_000_000) }),
  z.object({ type: z.enum(['hit', 'stand', 'double']), round }),
  z.object({ type: z.literal('ready'), round }),
]);
export type Move = z.infer<typeof moveSchema>;

/** 0–51: Farbe = Karte / 13, Wert = Karte % 13 (0 = Ass, 9 = Zehn, 10–12 = Bube, Dame, König) */
export type Card = number;
export type Outcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust';
export interface Hand { cards: Card[]; doubled: boolean; done: boolean }

export interface State {
  order: string[];
  bots: string[];
  chips: Record<string, number>;
  phase: 'bet' | 'play' | 'dealer' | 'reveal' | 'over';
  round: number;
  /** Eingesetzte Chips; sie sind schon vom Vorrat abgezogen. */
  bets: Record<string, number>;
  hands: Record<string, Hand>;
  dealer: Card[];
  shoe: Card[];
  current: string | null;
  until: number;
  outcomes: Record<string, { outcome: Outcome; gain: number }>;
  ready: string[];
}
export type View = Omit<State, 'shoe' | 'dealer' | 'bots'> & {
  rounds: number;
  /** null = verdeckte Karte */
  dealer: (Card | null)[];
};

/** Beste Summe; soft = ein Ass zählt gerade 11. */
export function total(cards: Card[]): { sum: number; soft: boolean } {
  const values = cards.map((c) => Math.min(10, (c % 13) + 1));
  const sum = values.reduce((a, b) => a + b, 0);
  const soft = values.includes(1) && sum <= 11;
  return { sum: soft ? sum + 10 : sum, soft };
}
export const isBlackjack = (cards: Card[]) => cards.length === 2 && total(cards).sum === 21;

const inPlay = (state: State) => state.order.filter((id) => state.hands[id]);
const canBet = (state: State) => state.order.filter((id) => state.chips[id]! + (state.bets[id] ?? 0) >= MIN_BET);

function startRound(state: State, ctx: GameContext) {
  // Am Tisch muss es noch einen Wettkampf geben.
  if (state.round >= ROUNDS || canBet(state).length < 2) {
    state.phase = 'over';
    return;
  }
  Object.assign(state, { phase: 'bet', round: state.round + 1, bets: {}, hands: {}, dealer: [], current: null, outcomes: {}, ready: [], until: ctx.now + BET_MS } satisfies Partial<State>);
}

function deal(state: State, ctx: GameContext) {
  const shoe = Array.from({ length: 52 * DECKS }, (_, i) => i % 52);
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.floor(ctx.random() * (i + 1));
    [shoe[i], shoe[j]] = [shoe[j]!, shoe[i]!];
  }
  state.shoe = shoe;
  for (const id of state.order) {
    if (!state.bets[id]) continue;
    const cards = [shoe.pop()!, shoe.pop()!];
    state.hands[id] = { cards, doubled: false, done: isBlackjack(cards) };
  }
  state.dealer = [shoe.pop()!, shoe.pop()!];
  state.phase = 'play';
  state.current = null;
  // Hat die Bank Blackjack, ist die Runde sofort entschieden.
  if (isBlackjack(state.dealer)) for (const id of inPlay(state)) state.hands[id]!.done = true;
  advance(state, ctx.now + DEAL_MS);
}

function advance(state: State, now: number) {
  state.current = inPlay(state).find((id) => !state.hands[id]!.done) ?? null;
  state.until = now + TURN_MS;
  if (state.current === null) {
    state.phase = 'dealer';
    state.until = now + DEALER_MS;
  }
}

function settle(state: State, now: number) {
  const bank = total(state.dealer).sum;
  for (const id of inPlay(state)) {
    const { cards } = state.hands[id]!;
    const { sum } = total(cards);
    const bet = state.bets[id]!;
    let outcome: Outcome;
    if (sum > 21) outcome = 'bust';
    else if (isBlackjack(cards) !== isBlackjack(state.dealer)) outcome = isBlackjack(cards) ? 'blackjack' : 'lose';
    else outcome = bank > 21 || sum > bank ? 'win' : sum === bank ? 'push' : 'lose';
    const gain = { blackjack: Math.ceil(bet * 1.5), win: bet, push: 0, lose: -bet, bust: -bet }[outcome];
    state.outcomes[id] = { outcome, gain };
    state.chips[id]! += bet + gain;
  }
  state.bets = {};
  state.phase = 'reveal';
  state.until = now + REVEAL_MS;
}

/** Zieht die nächste Karte der Bank oder rechnet ab. */
function dealerStep(state: State, now: number) {
  const open = inPlay(state).some((id) => total(state.hands[id]!.cards).sum <= 21 && !isBlackjack(state.hands[id]!.cards));
  if (open && total(state.dealer).sum < DEALER_STANDS) {
    state.dealer.push(state.shoe.pop()!);
    state.until = now + DEALER_MS;
  } else settle(state, now);
}

function placeBet(state: State, id: string, amount: number) {
  state.bets[id] = amount;
  state.chips[id]! -= amount;
}
const betsDone = (state: State) => canBet(state).every((id) => state.bets[id]);
const humansReady = (state: State) => state.order.every((id) => state.bots.includes(id) || state.ready.includes(id));

/** Vereinfachte Grundstrategie: Soll bei dieser Hand noch eine Karte kommen? */
function shouldHit(cards: Card[], upcard: number): boolean {
  const { sum, soft } = total(cards);
  if (soft) return sum <= 17 || (sum === 18 && upcard >= 9);
  if (sum <= 11) return true;
  if (sum >= 17) return false;
  return sum === 12 ? upcard < 4 || upcard > 6 : upcard >= 7;
}

export const blackjack: GameDefinition<State, Move, View> = {
  meta: {
    id: 'blackjack',
    name: 'Blackjack',
    description: 'Näher an 21 als die Bank, aber nicht darüber. Nur mit Spielchips.',
    rules: [
      `Alle starten mit ${START_CHIPS} Spielchips. Um echtes Geld geht es nie. Setzt vor jeder Runde mindestens ${MIN_BET}.`,
      'Ihr spielt gegen die Bank. Bildkarten zählen 10, ein Ass zählt 1 oder 11.',
      'Karte: Du bekommst noch eine. Halten: Du bleibst dabei. Verdoppeln: doppelter Einsatz und genau eine Karte. Über 21 verlierst du sofort.',
      `Danach zieht die Bank bis mindestens ${DEALER_STANDS}. Wer näher an 21 ist, gewinnt den Einsatz. Bei Gleichstand bekommst du ihn zurück.`,
      'Ass und Zehnerkarte auf die Hand sind ein Blackjack und bringen das Eineinhalbfache.',
      `Nach ${ROUNDS} Runden gewinnt, wer die meisten Chips hat. Wer keine mehr hat, schaut zu.`,
    ],
    minPlayers: 2,
    maxPlayers: 6,
  },
  moveSchema,

  setup(ctx) {
    const order = ctx.players.map((p) => p.id);
    const state: State = {
      order, bots: ctx.players.filter((p) => p.bot).map((p) => p.id), chips: Object.fromEntries(order.map((id) => [id, START_CHIPS])), phase: 'bet', round: 0,
      bets: {}, hands: {}, dealer: [], shoe: [], current: null, until: 0, outcomes: {}, ready: [],
    };
    startRound(state, ctx);
    return state;
  },

  applyMove(state, move, playerId, ctx) {
    if (!state.order.includes(playerId)) return { ok: false, error: 'Du spielst nicht mehr mit.' };
    // Nachzügler aus der vorigen Runde sind normal und werden still ignoriert.
    if (move.round !== state.round) return { ok: true, state };
    if (move.type === 'ready') {
      if (state.phase === 'reveal' && !state.ready.includes(playerId)) {
        state.ready.push(playerId);
        if (humansReady(state)) startRound(state, ctx);
      }
      return { ok: true, state };
    }
    if (move.type === 'bet') {
      if (state.phase !== 'bet' || state.bets[playerId]) return { ok: true, state };
      if (move.amount > state.chips[playerId]!) return { ok: false, error: 'So viele Chips hast du nicht.' };
      placeBet(state, playerId, move.amount);
      if (betsDone(state)) deal(state, ctx);
      return { ok: true, state };
    }
    if (state.phase !== 'play' || state.current !== playerId) return { ok: false, error: 'Du bist gerade nicht am Zug.' };
    const hand = state.hands[playerId]!;
    if (move.type === 'double') {
      const bet = state.bets[playerId]!;
      if (hand.cards.length !== 2) return { ok: false, error: 'Verdoppeln geht nur mit den ersten zwei Karten.' };
      if (state.chips[playerId]! < bet) return { ok: false, error: 'Zum Verdoppeln fehlen dir Chips.' };
      state.chips[playerId]! -= bet;
      state.bets[playerId] = bet * 2;
      hand.doubled = true;
    }
    if (move.type !== 'stand') hand.cards.push(state.shoe.pop()!);
    hand.done = move.type !== 'hit' || total(hand.cards).sum >= 21;
    if (hand.done) advance(state, ctx.now);
    else state.until = ctx.now + TURN_MS;
    return { ok: true, state };
  },

  viewFor: ({ shoe: _shoe, dealer, bots: _bots, ...state }) => ({
    ...state,
    rounds: ROUNDS,
    dealer: state.phase === 'play' ? dealer.map((c, i) => (i === 1 ? null : c)) : dealer,
  }),

  getResult(state) {
    if (state.phase !== 'over') return null;
    const ranking = state.order.map((playerId) => ({ playerId, score: state.chips[playerId]! })).sort((a, b) => b.score - a.score);
    const winners = ranking.filter((r) => r.score === ranking[0]?.score).map((r) => r.playerId);
    return { winners: winners.length === ranking.length && ranking.length > 1 ? [] : winners, ranking };
  },

  nextTimer: (state) => (state.phase === 'over' ? null : state.until),
  onTimer(state, ctx) {
    if (state.phase === 'bet') {
      // Wer nicht rechtzeitig setzt, ist mit dem Mindesteinsatz dabei.
      for (const id of canBet(state)) if (!state.bets[id]) placeBet(state, id, MIN_BET);
      deal(state, ctx);
    } else if (state.phase === 'play') {
      state.hands[state.current!]!.done = true;
      advance(state, ctx.now);
    } else if (state.phase === 'dealer') dealerStep(state, ctx.now);
    else if (state.phase === 'reveal') startRound(state, ctx);
    return state;
  },

  /** Nach dem Austeilen warten, bis die Karten liegen. */
  botPace: ({ phase, hands }) => (phase === 'play' && Object.values(hands).every((h) => h.cards.length === 2) ? 3 : 1.7),
  bot(view, playerId, { random, level }) {
    const { round } = view;
    const chips = view.chips[playerId];
    if (chips === undefined) return null;
    if (view.phase === 'bet') {
      if (view.bets[playerId] || chips < MIN_BET) return null;
      const steps = (n: number) => Math.min(chips, Math.max(MIN_BET, Math.round(n / 10) * 10));
      if (level === 'leicht') return { type: 'bet', round, amount: steps(20 + random() * 100) };
      const rival = Math.max(...view.order.filter((id) => id !== playerId).map((id) => view.chips[id]! + (view.bets[id] ?? 0)));
      // Gegen Ende: Wer hinten liegt, muss aufholen; wer vorne liegt, sichert ab.
      if (level === 'schwer' && round > view.rounds - 2) return { type: 'bet', round, amount: steps(chips <= rival ? rival - chips + 30 : Math.max(MIN_BET, (chips - rival) / 2)) };
      return { type: 'bet', round, amount: steps(30 + random() * 40) };
    }
    if (view.phase !== 'play' || view.current !== playerId) return null;
    const { cards } = view.hands[playerId]!;
    const { sum, soft } = total(cards);
    // Leicht zieht zu mutig, mittel achtet nicht auf die Karte der Bank.
    if (level === 'leicht') return { type: sum < 17 + Math.floor(random() * 3) ? 'hit' : 'stand', round };
    if (level === 'mittel') return { type: sum < 16 ? 'hit' : 'stand', round };
    const first = Math.min(10, (view.dealer[0]! % 13) + 1);
    const upcard = first === 1 ? 11 : first;
    if (cards.length === 2 && !soft && chips >= view.bets[playerId]! && (sum === 11 || (sum === 10 && upcard < 10) || (sum === 9 && upcard >= 3 && upcard <= 6))) return { type: 'double', round };
    return { type: shouldHit(cards, upcard) ? 'hit' : 'stand', round };
  },

  onPlayerLeft(state, playerId, ctx) {
    if (!state.order.includes(playerId)) return state;
    state.order = state.order.filter((id) => id !== playerId);
    state.ready = state.ready.filter((id) => id !== playerId);
    for (const group of [state.chips, state.bets, state.hands, state.outcomes]) delete group[playerId];
    if (state.order.length < 2) state.phase = 'over';
    else if (state.phase === 'bet' && canBet(state).length > 0 && betsDone(state)) deal(state, ctx);
    else if (state.phase === 'play' && state.current === playerId) advance(state, ctx.now);
    else if (state.phase === 'reveal' && humansReady(state)) startRound(state, ctx);
    return state;
  },
};
