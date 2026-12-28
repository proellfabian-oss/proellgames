import type { GameContext, GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';
import { FIELDS, LAP_BONUS, LEVEL_FACTOR, MAX_LEVEL, NEWS, ROUNDS, START_MONEY, STREETS } from './board-data.ts';

const moveSchema = z.object({ type: z.enum(['roll', 'buy', 'expand', 'skip']) });
export type Move = z.infer<typeof moveSchema>;

export interface State {
  order: string[];
  money: Record<string, number>;
  position: Record<string, number>;
  /** Pleite oder gegangen */
  out: string[];
  /** Setzt beim nächsten Mal aus */
  pausing: string[];
  /** Feldnummer -> Laden */
  shops: Record<number, { owner: string; level: number }>;
  turn: number;
  round: number;
  phase: 'roll' | 'buy' | 'expand' | 'over';
  dice: [number, number] | null;
  rolls: number;
  /** Trinkgeld-Glas: Zahlungen an die Bank landen hier. Fehlt in Partien aus Version 1.1. */
  pot?: number;
  /** Gelaufene Felder des letzten Wurfs, 0 nach einer Entscheidung */
  moved?: number;
  /** Neueste Meldung zuletzt */
  log: string[];
}
export type View = State & { rounds: number; wealth: Record<string, number> };

const priceOf = (field: number) => {
  const f = FIELDS[field]!;
  return f.kind === 'shop' ? STREETS[f.street]!.price : 0;
};
export const expandCost = (field: number) => Math.round((priceOf(field) * 0.6) / 10) * 10;
const shopValue = (state: State, field: number) => priceOf(field) + expandCost(field) * state.shops[field]!.level;
const ownedBy = (state: State, id: string) => Object.keys(state.shops).map(Number).filter((f) => state.shops[f]!.owner === id);

export function ownsStreet(state: State, id: string, street: number): boolean {
  return FIELDS.every((f, i) => f.kind !== 'shop' || f.street !== street || state.shops[i]?.owner === id);
}
export function rentOf(state: State, field: number): number {
  const f = FIELDS[field]!;
  const shop = state.shops[field];
  if (f.kind !== 'shop' || !shop) return 0;
  const base = Math.round(priceOf(field) * 0.2);
  return base * LEVEL_FACTOR[shop.level]! * (ownsStreet(state, shop.owner, f.street) ? 2 : 1);
}
const wealthOf = (state: State, id: string) =>
  state.out.includes(id) ? 0 : state.money[id]! + ownedBy(state, id).reduce((n, f) => n + shopValue(state, f), 0);

function names(ctx: GameContext) {
  return (id: string) => ctx.players.find((p) => p.id === id)?.name ?? '?';
}
function say(state: State, text: string) {
  state.log = [...state.log, text].slice(-8);
}

function leaveGame(state: State, id: string) {
  for (const f of ownedBy(state, id)) delete state.shops[f];
  state.out.push(id);
  state.money[id] = 0;
}

/** Zahlt an eine Person oder die Bank (null). Fehlt Geld, werden Läden zum halben Wert verkauft, billigste zuerst. */
function pay(state: State, id: string, amount: number, to: string | null, ctx: GameContext) {
  const name = names(ctx)(id);
  while (state.money[id]! < amount) {
    const [cheapest] = ownedBy(state, id).sort((a, b) => shopValue(state, a) - shopValue(state, b));
    if (cheapest === undefined) break;
    const gain = Math.floor(shopValue(state, cheapest) / 2);
    state.money[id]! += gain;
    delete state.shops[cheapest];
    say(state, `${name} muss ${FIELDS[cheapest]!.name} für ${gain} Schilira verkaufen.`);
  }
  const paid = Math.min(state.money[id]!, amount);
  state.money[id]! -= paid;
  if (to) state.money[to]! += paid;
  else state.pot = (state.pot ?? 0) + paid;
  if (paid < amount) {
    leaveGame(state, id);
    say(state, `${name} ist pleite und scheidet aus.`);
  }
}

function endTurn(state: State, ctx: GameContext) {
  const active = state.order.filter((id) => !state.out.includes(id));
  if (active.length < 2) {
    state.phase = 'over';
    return;
  }
  for (;;) {
    state.turn++;
    if (state.turn >= state.order.length) {
      state.turn = 0;
      state.round++;
      if (state.round > ROUNDS) {
        state.round = ROUNDS;
        state.phase = 'over';
        return;
      }
    }
    const id = state.order[state.turn]!;
    if (state.out.includes(id)) continue;
    if (state.pausing.includes(id)) {
      state.pausing = state.pausing.filter((p) => p !== id);
      say(state, `${names(ctx)(id)} trinkt noch ein Glas Tee und setzt aus.`);
      continue;
    }
    state.phase = 'roll';
    return;
  }
}

function step(state: State, id: string, steps: number, ctx: GameContext) {
  const to = state.position[id]! + steps;
  state.position[id] = to % FIELDS.length;
  state.moved = (state.moved ?? 0) + steps;
  if (to >= FIELDS.length) {
    state.money[id]! += LAP_BONUS;
    say(state, `${names(ctx)(id)} tanzt am Urfahraner Markt vorbei: +${LAP_BONUS} Schilira.`);
  }
}

/** Wertet das Feld aus. Danach wartet das Spiel auf eine Entscheidung, oder der Zug ist vorbei. */
function land(state: State, id: string, ctx: GameContext) {
  const name = names(ctx);
  const at = state.position[id]!;
  const field = FIELDS[at]!;
  switch (field.kind) {
    case 'shop': {
      const shop = state.shops[at];
      if (!shop) {
        if (state.money[id]! >= priceOf(at)) {
          state.phase = 'buy';
          return;
        }
        say(state, `${name(id)} kann sich ${field.name} nicht leisten.`);
      } else if (shop.owner !== id) {
        const rent = rentOf(state, at);
        say(state, `${name(id)} zahlt ${rent} Schilira Miete für ${field.name} an ${name(shop.owner)}.`);
        pay(state, id, rent, shop.owner, ctx);
      } else if (shop.level < MAX_LEVEL && state.money[id]! >= expandCost(at)) {
        state.phase = 'expand';
        return;
      } else say(state, `${name(id)} schaut im eigenen Laden vorbei: ${field.name}.`);
      break;
    }
    case 'baustelle':
      state.pausing.push(id);
      say(state, `${name(id)} wird am Südbahnhofmarkt auf Tee eingeladen und kommt nicht mehr weg.`);
      break;
    case 'nachtbus':
      say(state, `${name(id)} nimmt am Westbahnhof den Zug nach Linz.`);
      step(state, id, FIELDS.length - at, ctx);
      break;
    case 'nebenkosten': {
      const cost = ownedBy(state, id).reduce((n, f) => n + 20 * (1 + state.shops[f]!.level), 0);
      say(state, `${name(id)} zahlt ${cost} Schilira im Neuen Rathaus.`);
      pay(state, id, cost, null, ctx);
      break;
    }
    case 'flohmarkt': {
      const gain = (state.dice![0] + state.dice![1]) * 10;
      state.money[id]! += gain;
      say(state, `${name(id)} feilscht am Flohmarkt und bekommt ${gain} Schilira.`);
      break;
    }
    case 'park': {
      const tips = state.pot ?? 0;
      state.money[id]! += tips;
      state.pot = 0;
      say(state, tips > 0 ? `${name(id)} leert im Museumsquartier das Trinkgeld-Glas: +${tips} Schilira.` : `${name(id)} sitzt im Museumsquartier. Das Trinkgeld-Glas ist leer.`);
      break;
    }
    case 'funk': {
      const news = NEWS[Math.floor(ctx.random() * NEWS.length)]!;
      const amount = news.money ?? news.each;
      say(state, `Tratschfunk für ${name(id)}: ${news.text}${amount ? ` (${amount > 0 ? '+' : ''}${amount}${news.each ? ' pro Person' : ''})` : ''}`);
      const others = state.order.filter((o) => o !== id && !state.out.includes(o));
      if (news.money) {
        if (news.money > 0) state.money[id]! += news.money;
        else pay(state, id, -news.money, null, ctx);
      }
      if (news.each) {
        for (const other of others) {
          if (news.each > 0) pay(state, other, news.each, id, ctx);
          else if (!state.out.includes(id)) pay(state, id, -news.each, other, ctx);
        }
      }
      if (news.steps) {
        step(state, id, news.steps, ctx);
        land(state, id, ctx);
        return;
      }
      break;
    }
  }
  endTurn(state, ctx);
}

export const meinKiez: GameDefinition<State, Move, View> = {
  meta: {
    id: 'mein-kiez',
    name: 'Monopoly',
    description: 'Quer durch Linz und Wien, mit einer Prise Türkei: Läden kaufen, ausbauen und Miete kassieren.',
    rules: [
      `Alle starten mit ${START_MONEY} Schilira. Würfle und zieh mit zwei Würfeln durch Linz und Wien. Am Urfahraner Markt gibt es jedes Mal ${LAP_BONUS} Schilira.`,
      'Landest du auf einem freien Ort, kannst du dort einen Laden kaufen. Gehört der Laden jemand anderem, zahlst du Miete.',
      `Landest du auf deinem eigenen Laden, kannst du ihn ausbauen, bis zu ${MAX_LEVEL}-mal. Das erhöht die Miete stark.`,
      'Gehören dir alle drei Läden einer Farbe, verdoppelt sich dort die Miete.',
      'Strafen und Gebühren wandern ins Trinkgeld-Glas. Wer im Museumsquartier landet, bekommt alles daraus.',
      'Reicht dein Geld nicht, werden deine billigsten Läden zum halben Wert verkauft. Hast du keine mehr, scheidest du aus.',
      `Nach ${ROUNDS} Runden gewinnt das größte Vermögen: Geld plus Wert der Läden. Tippe auf ein Feld, um Preis und Miete zu sehen.`,
    ],
    minPlayers: 2,
    maxPlayers: 6,
  },
  moveSchema,

  setup: ({ players }) => ({
    order: players.map((p) => p.id),
    money: Object.fromEntries(players.map((p) => [p.id, START_MONEY])),
    position: Object.fromEntries(players.map((p) => [p.id, 0])),
    out: [],
    pausing: [],
    shops: {},
    turn: 0,
    round: 1,
    phase: 'roll',
    dice: null,
    rolls: 0,
    pot: 0,
    moved: 0,
    log: [],
  }),

  applyMove(state, { type }, playerId, ctx) {
    if (state.order[state.turn] !== playerId) return { ok: false, error: 'Du bist gerade nicht am Zug.' };
    const at = state.position[playerId]!;
    const name = names(ctx)(playerId);

    if (type === 'roll') {
      if (state.phase !== 'roll') return { ok: false, error: 'Entscheide zuerst über den Laden.' };
      const die = () => 1 + Math.floor(ctx.random() * 6);
      state.dice = [die(), die()];
      state.rolls++;
      state.moved = 0;
      step(state, playerId, state.dice[0] + state.dice[1], ctx);
      land(state, playerId, ctx);
      return { ok: true, state };
    }
    if (state.phase !== 'buy' && state.phase !== 'expand') return { ok: false, error: 'Würfle zuerst.' };
    if (type !== 'skip' && type !== state.phase) return { ok: false, error: 'Das geht hier nicht.' };
    state.moved = 0;
    if (type === 'buy') {
      state.money[playerId]! -= priceOf(at);
      state.shops[at] = { owner: playerId, level: 0 };
      say(state, `${name} kauft ${FIELDS[at]!.name}.`);
    } else if (type === 'expand') {
      state.money[playerId]! -= expandCost(at);
      state.shops[at]!.level++;
      say(state, `${name} baut ${FIELDS[at]!.name} aus.`);
    } else say(state, `${name} lässt ${FIELDS[at]!.name} links liegen.`);
    endTurn(state, ctx);
    return { ok: true, state };
  },

  viewFor: (state) => ({
    ...state,
    rounds: ROUNDS,
    wealth: Object.fromEntries(state.order.map((id) => [id, wealthOf(state, id)])),
  }),

  getResult(state) {
    if (state.phase !== 'over') return null;
    const ranking = state.order
      .map((playerId) => ({ playerId, score: wealthOf(state, playerId) }))
      // Wer zuletzt ausgeschieden ist, steht vor früher Ausgeschiedenen.
      .sort((a, b) => b.score - a.score || state.out.indexOf(b.playerId) - state.out.indexOf(a.playerId));
    const alive = ranking.filter((r) => !state.out.includes(r.playerId));
    return { winners: alive.filter((r) => r.score === alive[0]!.score).map((r) => r.playerId), ranking };
  },

  /** Warten, bis Würfel und Figur angekommen sind; Tratsch braucht etwas Lesezeit. */
  botPace: ({ moved, log }) => (moved ? 2 + moved * 0.28 + (log.at(-1)?.startsWith('Tratschfunk') ? 1.5 : 0) : 1.4),
  bot(view, playerId, { random, level }) {
    if (view.order[view.turn] !== playerId || view.phase === 'over') return null;
    if (view.phase === 'roll') return { type: 'roll' };
    const at = view.position[playerId]!;
    const cost = view.phase === 'buy' ? priceOf(at) : expandCost(at);
    if (level === 'leicht') return { type: random() < 0.45 ? view.phase : 'skip' };
    if (level === 'schwer') {
      // Reserve nach der höchsten fremden Miete in Reichweite des nächsten Wurfs
      const ahead = Array.from({ length: 11 }, (_, i) => (at + i + 2) % FIELDS.length);
      const rents = ahead.map((f) => (view.shops[f] && view.shops[f].owner !== playerId ? rentOf(view, f) : 0));
      const reserve = Math.min(150, Math.max(...rents) * 0.5);
      return { type: view.money[playerId]! - cost >= reserve ? view.phase : 'skip' };
    }
    // Behält eine Reserve für Mieten, mal vorsichtiger, mal mutiger.
    const reserve = 60 + random() * 120;
    return { type: view.money[playerId]! - cost >= reserve && random() < 0.8 ? view.phase : 'skip' };
  },

  onPlayerLeft(state, playerId, ctx) {
    if (state.out.includes(playerId) || !state.order.includes(playerId)) return state;
    leaveGame(state, playerId);
    say(state, `${names(ctx)(playerId)} ist gegangen. Die Läden sind wieder frei.`);
    const alive = state.order.length - state.out.length;
    if (alive < 2) state.phase = 'over';
    else if (state.order[state.turn] === playerId) endTurn(state, ctx);
    return state;
  },
};
