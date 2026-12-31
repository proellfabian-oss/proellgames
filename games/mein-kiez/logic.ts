import type { GameContext, GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';
import { type Card, DECKS, FIELDS, GO_MONEY, HOTEL, HOTELS, HOUSES, JAIL, JAIL_FEE, MAX_ROUNDS, START_MONEY, STATION_RENT, STREETS, WORKS_FACTOR } from './board-data.ts';
import { botMove } from './bot.ts';

const AUCTION_MS = 15_000;
/** So lange läuft eine Versteigerung nach jedem Gebot mindestens weiter. */
const BID_MS = 8_000;
const TRADE_MS = 60_000;
/** Angebote je Zug, damit niemand das Spiel mit Angeboten aufhält */
const MAX_OFFERS = 3;

const field = z.int().min(0).max(FIELDS.length - 1);
const fields = z.array(field).max(28).refine((list) => new Set(list).size === list.length);
const money = z.int().min(0).max(1_000_000);
const side = z.object({ fields, money, passes: z.int().min(0).max(2) });
const moveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.enum(['roll', 'buy', 'auction', 'bail', 'pass', 'end', 'raise', 'accept', 'decline']) }),
  z.object({ type: z.literal('leave') }),
  z.object({ type: z.enum(['build', 'sell', 'mortgage', 'redeem']), field }),
  z.object({ type: z.literal('bid'), field, amount: money }),
  z.object({ type: z.literal('offer'), to: z.string().max(100), give: side, take: side }),
  z.object({ type: z.literal('stop'), yes: z.boolean() }),
]);
export type Move = z.infer<typeof moveSchema>;
export type Side = z.infer<typeof side>;
export type DeckName = keyof typeof DECKS;

export interface Lot { owner: string; /** 1–4 Häuser, 5 = Hotel */ houses: number; mortgaged: boolean }
export interface State {
  order: string[];
  bots: string[];
  money: Record<string, number>;
  position: Record<string, number>;
  /** Pleite oder gegangen */
  out: string[];
  /** Wer sitzt, mit der Anzahl der Fehlversuche */
  jail: Record<string, number>;
  /** Freikarten; gemerkt wird, aus welchem Stapel sie stammen. */
  passes: Record<string, DeckName[]>;
  /** Feldnummer -> Besitz */
  lots: Record<number, Lot>;
  /** Verdeckte Stapel, gezogen wird vorne */
  decks: Record<DeckName, number[]>;
  turn: number;
  round: number;
  /** roll = würfeln, buy = kaufen oder versteigern, end = Zug beenden */
  phase: 'roll' | 'buy' | 'auction' | 'end' | 'over';
  dice: [number, number] | null;
  rolls: number;
  /** Pasche hintereinander in diesem Zug */
  doubles: number;
  /** Gelaufene Felder seit dem letzten Wurf, für die Pause der Bots */
  moved: number;
  auction: { field: number; bid: number; by: string | null; passed: string[]; until: number } | null;
  trade: { from: string; to: string; give: Side; take: Side; until: number } | null;
  offers: number;
  /** Abgelehnte Angebote je Paar und Feld, damit Bots nicht ständig dasselbe fragen */
  refused: Record<string, number>;
  /** Offene Zahlungen, die oberste zuerst. to = null: Bank */
  debts: { from: string; to: string | null; amount: number }[];
  /** Felder, die nach dem Bezahlen der Kaution noch zu ziehen sind */
  pending: number;
  /** Wer die Partie jetzt abrechnen will */
  stop: string[];
  /** Neueste Meldung zuletzt */
  log: string[];
}
export type View = Omit<State, 'decks'> & { wealth: Record<string, number> };
export type Table = Omit<State, 'decks'>;

export const priceOf = (f: number) => {
  const at = FIELDS[f]!;
  return 'price' in at ? at.price : 0;
};
export const housePrice = (f: number) => {
  const at = FIELDS[f]!;
  return at.kind === 'street' ? STREETS[at.street]!.house : 0;
};
export const mortgageOf = (f: number) => priceOf(f) / 2;
/** Hypothek plus zehn Prozent Zinsen */
export const redeemPrice = (f: number) => mortgageOf(f) + interest(f);
const interest = (f: number) => Math.ceil(mortgageOf(f) / 10);

/** Felder derselben Farbe, alle Bahnhöfe oder beide Werke */
export function groupOf(f: number): number[] {
  const at = FIELDS[f]!;
  return FIELDS.flatMap((other, i) => (other.kind === at.kind && (other.kind !== 'street' || at.kind !== 'street' || other.street === at.street) ? [i] : []));
}
export const ownedBy = (state: Table, id: string) => Object.keys(state.lots).map(Number).filter((f) => state.lots[f]!.owner === id);
export const ownsGroup = (state: Table, id: string, f: number) => groupOf(f).every((g) => state.lots[g]?.owner === id);
const groupIsBuilt = (state: Table, f: number) => FIELDS[f]!.kind === 'street' && groupOf(f).some((g) => (state.lots[g]?.houses ?? 0) > 0);
export const alive = (state: Table) => state.order.filter((id) => !state.out.includes(id));
export const currentOf = (state: Table) => state.order[state.turn]!;

function stock(state: Table) {
  const all = Object.values(state.lots);
  return { houses: HOUSES - all.reduce((n, l) => n + (l.houses < HOTEL ? l.houses : 0), 0), hotels: HOTELS - all.filter((l) => l.houses === HOTEL).length };
}

export function rentOf(state: Table, f: number, dice = 7): number {
  const at = FIELDS[f]!;
  const lot = state.lots[f];
  if (!lot || lot.mortgaged) return 0;
  const count = groupOf(f).filter((g) => state.lots[g]?.owner === lot.owner).length;
  if (at.kind === 'station') return STATION_RENT[count - 1]!;
  if (at.kind === 'works') return dice * WORKS_FACTOR[count - 1]!;
  if (at.kind !== 'street') return 0;
  return lot.houses === 0 && ownsGroup(state, lot.owner, f) ? at.rent[0]! * 2 : at.rent[lot.houses]!;
}

const lotValue = (f: number, lot: Lot) => (lot.mortgaged ? mortgageOf(f) : priceOf(f)) + lot.houses * housePrice(f);
const wealthOf = (state: Table, id: string) => (state.out.includes(id) ? 0 : state.money[id]! + ownedBy(state, id).reduce((n, f) => n + lotValue(f, state.lots[f]!), 0));

/** Darf diese Person gerade bauen, Hypotheken aufnehmen und handeln? In Geldnot nur, wer zahlen muss. */
export function canManage(state: Table, id: string): boolean {
  if (state.trade || state.phase === 'over') return false;
  if (state.debts.length > 0) return state.debts[0]!.from === id;
  return currentOf(state) === id && state.phase !== 'auction';
}
export function canBuild(state: Table, id: string, f: number): boolean {
  const lot = state.lots[f];
  if (FIELDS[f]!.kind !== 'street' || state.debts.length > 0 || !lot || !ownsGroup(state, id, f) || lot.houses === HOTEL || state.money[id]! < housePrice(f)) return false;
  const group = groupOf(f).map((g) => state.lots[g]!);
  // Gleichmäßig bauen, und keine Hypothek in der Farbe
  if (group.some((l) => l.mortgaged || l.houses < lot.houses)) return false;
  const left = stock(state);
  return lot.houses === HOTEL - 1 ? left.hotels > 0 : left.houses > 0;
}
export function canSell(state: Table, id: string, f: number): boolean {
  const lot = state.lots[f];
  return !!lot && lot.owner === id && lot.houses > 0 && groupOf(f).every((g) => (state.lots[g]?.houses ?? 0) <= lot.houses);
}
export const canMortgage = (state: Table, id: string, f: number) => state.lots[f]?.owner === id && !state.lots[f]!.mortgaged && !groupIsBuilt(state, f);
export const canRedeem = (state: Table, id: string, f: number) => state.lots[f]?.owner === id && state.lots[f]!.mortgaged && state.debts.length === 0 && state.money[id]! >= redeemPrice(f);
/** Bebaute Farben müssen erst geräumt werden, bevor ein Feld den Besitz wechselt. */
export const canTrade = (state: Table, id: string, f: number) => state.lots[f]?.owner === id && !groupIsBuilt(state, f);

/** Verkauf an die Bank bringt den halben Hauspreis. */
function sell(state: State, id: string, f: number) {
  const lot = state.lots[f]!;
  // Fehlen der Bank die Häuser für ein abgerissenes Hotel, geht es so weit hinunter wie nötig.
  const next = lot.houses === HOTEL ? Math.min(HOTEL - 1, stock(state).houses) : lot.houses - 1;
  state.money[id]! += ((lot.houses - next) * housePrice(f)) / 2;
  lot.houses = next;
}
function mortgage(state: State, id: string, f: number) {
  state.lots[f]!.mortgaged = true;
  state.money[id]! += mortgageOf(f);
}
/** Alles, was diese Person noch zu Geld machen könnte */
const reserves = (state: Table, id: string) =>
  ownedBy(state, id).reduce((n, f) => n + (state.lots[f]!.houses * housePrice(f)) / 2 + (state.lots[f]!.mortgaged ? 0 : mortgageOf(f)), 0);

/** Beschafft Geld: erst Hypotheken auf einzelne Felder, dann Häuser, zuletzt ganze Farben. */
function raise(state: State, id: string, amount: number) {
  while (state.money[id]! < amount) {
    const mine = ownedBy(state, id);
    const free = mine.filter((f) => canMortgage(state, id, f)).sort((a, b) => Number(ownsGroup(state, id, a)) - Number(ownsGroup(state, id, b)) || priceOf(a) - priceOf(b));
    const built = mine.filter((f) => canSell(state, id, f)).sort((a, b) => housePrice(a) - housePrice(b));
    if (free[0] !== undefined && (built.length === 0 || !ownsGroup(state, id, free[0]))) mortgage(state, id, free[0]);
    else if (built[0] !== undefined) sell(state, id, built[0]);
    else return;
  }
}

const names = (ctx: GameContext) => (id: string) => ctx.players.find((p) => p.id === id)?.name ?? '?';
const say = (state: State, text: string) => void (state.log = [...state.log, text].slice(-12));

function shuffle(n: number, random: GameContext['random']) {
  const deck = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck;
}
const freeCard = (deck: DeckName) => DECKS[deck].findIndex((c) => c.free);

/** Besitz geht an die Person, der zuletzt Geld geschuldet wurde, sonst zurück an die Bank. */
function leaveGame(state: State, id: string, to: string | null) {
  for (const f of ownedBy(state, id)) {
    if (to) Object.assign(state.lots[f]!, { owner: to, houses: 0 });
    else delete state.lots[f];
  }
  if (to) {
    state.money[to]! += state.money[id]!;
    state.passes[to]!.push(...state.passes[id]!);
  } else for (const deck of state.passes[id]!) state.decks[deck].push(freeCard(deck));
  state.passes[id] = [];
  state.money[id] = 0;
  state.out.push(id);
  state.stop = state.stop.filter((o) => o !== id);
  delete state.jail[id];
  state.debts = state.debts.filter((d) => d.from !== id).map((d) => (d.to === id ? { ...d, to: null } : d));
  if (state.trade && [state.trade.from, state.trade.to].includes(id)) state.trade = null;
  if (alive(state).length < 2) state.phase = 'over';
}

function owe(state: State, from: string, amount: number, to: string | null) {
  if (amount > 0) state.debts.push({ from, to, amount });
}

/** Begleicht offene Zahlungen, soweit es geht, und führt den Zug danach weiter. */
function settle(state: State, ctx: GameContext) {
  while (state.debts.length > 0 && state.phase !== 'over') {
    const { from, to, amount } = state.debts[0]!;
    if (state.money[from]! >= amount) {
      state.money[from]! -= amount;
      if (to) state.money[to]! += amount;
      state.debts.shift();
    } else if (state.money[from]! + reserves(state, from) >= amount) return; // wartet auf Verkäufe
    else {
      // Alles zu Geld machen, was Häuser sind; der Rest geht an den Gläubiger.
      for (const f of ownedBy(state, from)) state.money[from]! += (state.lots[f]!.houses * housePrice(f)) / 2;
      say(state, `${names(ctx)(from)} ist pleite und scheidet aus.`);
      leaveGame(state, from, to);
    }
  }
  if (state.phase === 'over') return;
  if (state.out.includes(currentOf(state))) return nextTurn(state);
  if (state.pending > 0 && state.debts.length === 0) {
    const steps = state.pending;
    state.pending = 0;
    walk(state, currentOf(state), steps, ctx);
    land(state, currentOf(state), ctx);
    settle(state, ctx);
  }
}

function nextTurn(state: State) {
  do {
    state.turn++;
    if (state.turn >= state.order.length) {
      state.turn = 0;
      state.round++;
    }
  } while (state.out.includes(currentOf(state)));
  Object.assign(state, { phase: 'roll', doubles: 0, offers: 0, pending: 0, moved: 0 } satisfies Partial<State>);
  if (state.round > MAX_ROUNDS) {
    state.round = MAX_ROUNDS;
    state.phase = 'over';
  }
}
/** Nach dem Feld: Bei einem Pasch geht es mit dem Würfeln weiter. */
const afterField = (state: State) => void (state.phase = state.doubles > 0 ? 'roll' : 'end');

function walk(state: State, id: string, steps: number, ctx: GameContext) {
  const to = state.position[id]! + steps;
  state.position[id] = (to + FIELDS.length) % FIELDS.length;
  state.moved += Math.abs(steps);
  if (to >= FIELDS.length) {
    state.money[id]! += GO_MONEY;
    say(state, `${names(ctx)(id)} kommt am Urfahraner Markt vorbei: +${GO_MONEY} Schilira.`);
  }
}
function arrest(state: State, id: string) {
  state.position[id] = JAIL;
  state.jail[id] = 0;
  state.doubles = 0;
  state.phase = 'end';
}

/** Wertet das Feld aus. special = von einer Karte geschickt: doppelte Bahnhofsmiete, zehnfacher Wurf beim Werk. */
function land(state: State, id: string, ctx: GameContext, special = false) {
  const name = names(ctx);
  const at = state.position[id]!;
  const place = FIELDS[at]!;
  afterField(state);
  switch (place.kind) {
    case 'street':
    case 'station':
    case 'works': {
      const lot = state.lots[at];
      if (!lot) state.phase = 'buy';
      else if (lot.owner === id) say(state, `${name(id)} ist auf eigenem Grund: ${place.name}.`);
      else if (lot.mortgaged) say(state, `${place.name} ist mit einer Hypothek belastet, ${name(id)} zahlt nichts.`);
      else {
        const dice = state.dice![0] + state.dice![1];
        const rent = !special ? rentOf(state, at, dice) : place.kind === 'works' ? dice * 10 : rentOf(state, at) * 2;
        say(state, `${name(id)} zahlt ${rent} Schilira Miete für ${place.name} an ${name(lot.owner)}.`);
        owe(state, id, rent, lot.owner);
      }
      break;
    }
    case 'tax':
      say(state, `${name(id)} zahlt ${place.amount} Schilira: ${place.name}.`);
      owe(state, id, place.amount, null);
      break;
    case 'arrest':
      say(state, `${name(id)} fährt schwarz und muss in den Häfn.`);
      arrest(state, id);
      break;
    case 'jail':
      say(state, `${name(id)} ist im Häfn nur zu Besuch.`);
      break;
    case 'park':
      say(state, `${name(id)} macht Pause im Museumsquartier.`);
      break;
    case 'funk':
    case 'post':
      draw(state, id, place.kind, ctx);
  }
}

function draw(state: State, id: string, deck: DeckName, ctx: GameContext) {
  const index = state.decks[deck].shift()!;
  const card: Card = DECKS[deck][index]!;
  const amount = card.money ?? card.each;
  const text = `${deck === 'funk' ? 'Tratschfunk' : 'Hauspost'} für ${names(ctx)(id)}: ${card.text}`;
  say(state, amount ? `${text} (${amount > 0 ? '+' : ''}${amount}${card.each ? ' pro Person' : ''})` : text);
  if (card.free) {
    state.passes[id]!.push(deck);
    return;
  }
  state.decks[deck].push(index);
  if (card.money) {
    if (card.money > 0) state.money[id]! += card.money;
    else owe(state, id, -card.money, null);
  }
  if (card.each) for (const other of alive(state)) if (other !== id) card.each > 0 ? owe(state, other, card.each, id) : owe(state, id, -card.each, other);
  if (card.repairs) {
    const [house, hotel] = card.repairs;
    owe(state, id, ownedBy(state, id).reduce((n, f) => n + (state.lots[f]!.houses === HOTEL ? hotel : state.lots[f]!.houses * house), 0), null);
  }
  if (card.jail) arrest(state, id);
  const at = state.position[id]!;
  const ahead = (to: number) => (to - at + FIELDS.length) % FIELDS.length;
  if (card.to !== undefined || card.next || card.back) {
    const steps = card.back ? -card.back : card.next ? Math.min(...FIELDS.flatMap((f, i) => (f.kind === card.next ? [ahead(i)] : []))) : ahead(card.to!);
    walk(state, id, steps, ctx);
    land(state, id, ctx, !!card.next);
  }
}

function closeAuction(state: State, ctx: GameContext) {
  const { field: f, bid, by } = state.auction!;
  state.auction = null;
  if (by) {
    state.money[by]! -= bid;
    state.lots[f] = { owner: by, houses: 0, mortgaged: false };
    say(state, `${names(ctx)(by)} ersteigert ${FIELDS[f]!.name} für ${bid} Schilira.`);
  } else say(state, `Niemand bietet für ${FIELDS[f]!.name}.`);
  if (state.out.includes(currentOf(state))) nextTurn(state);
  else afterField(state);
}
/** Vorbei, sobald alle anderen ausgestiegen sind. */
function checkAuction(state: State, ctx: GameContext) {
  const { by, passed } = state.auction!;
  if (alive(state).every((id) => id === by || passed.includes(id))) closeAuction(state, ctx);
}

/** Gültig, wenn beide Seiten haben, was sie geben, und überhaupt etwas den Besitz wechselt. */
export function validTrade(state: Table, from: string, to: string, give: Side, take: Side): boolean {
  const has = (id: string, s: Side) => s.fields.every((f) => canTrade(state, id, f)) && state.money[id]! >= s.money && state.passes[id]!.length >= s.passes;
  const fees = (s: Side) => s.fields.reduce((n, f) => n + (state.lots[f]?.mortgaged ? interest(f) : 0), 0);
  const some = (s: Side) => s.fields.length + s.money + s.passes > 0;
  return (
    from !== to && alive(state).includes(to) && has(from, give) && has(to, take) && some(give) && some(take) && give.fields.length + take.fields.length + give.passes + take.passes > 0 &&
    // Auf übernommene Hypotheken sind sofort zehn Prozent fällig.
    state.money[from]! - give.money + take.money >= fees(take) && state.money[to]! - take.money + give.money >= fees(give)
  );
}
function swap(state: State) {
  const { from, to, give, take } = state.trade!;
  for (const [a, b, s] of [[from, to, give], [to, from, take]] as const) {
    state.money[a]! -= s.money;
    state.money[b]! += s.money;
    state.passes[b]!.push(...state.passes[a]!.splice(0, s.passes));
    for (const f of s.fields) {
      state.lots[f]!.owner = b;
      if (state.lots[f]!.mortgaged) state.money[b]! -= interest(f);
    }
  }
}
function refuse(state: State) {
  const { from, to, take } = state.trade!;
  for (const f of take.fields) state.refused[`${from}/${to}/${f}`] = state.round;
  state.trade = null;
}

const NOT_NOW = 'Das geht gerade nicht.';

export const meinKiez: GameDefinition<State, Move, View> = {
  meta: {
    id: 'mein-kiez',
    name: 'Monopoly',
    description: 'Quer durch Linz und Wien, mit einer Prise Türkei: Straßen kaufen, bauen, handeln und Miete kassieren.',
    rules: [
      `Alle starten mit ${START_MONEY} Schilira und ziehen mit zwei Würfeln. Am Urfahraner Markt gibt es jedes Mal ${GO_MONEY} Schilira.`,
      'Landest du auf einem freien Ort, kannst du ihn kaufen. Willst du nicht, wird er unter allen versteigert.',
      'Gehört der Ort jemand anderem, zahlst du Miete. Gehört jemandem eine ganze Farbe, ist die Miete dort doppelt so hoch.',
      'Mit einer ganzen Farbe darfst du bauen, immer gleichmäßig: bis zu vier Häuser je Ort, danach ein Hotel. Die Bank hat 32 Häuser und 12 Hotels.',
      'Bahnhöfe bringen 25, 50, 100 oder 200 Schilira, je nachdem, wie viele du hast. Bei den Werken zählt der Wurf: mal 4, mit beiden mal 10.',
      'Ein Pasch bringt noch einen Wurf. Beim dritten Pasch hintereinander geht es in den Häfn.',
      `Aus dem Häfn kommst du mit einem Pasch, einer Freikarte oder ${JAIL_FEE} Schilira. Nach drei Fehlversuchen musst du zahlen.`,
      'Tippe auf einen deiner Orte, um zu bauen, zu verkaufen oder eine Hypothek aufzunehmen. Mit „Handeln“ tauschst du Orte, Geld und Freikarten.',
      'Wer nicht zahlen kann, scheidet aus. Alles geht an die Person, der das Geld zusteht. Es gewinnt, wer übrig bleibt.',
      `Wollt ihr früher aufhören, tippt alle auf „Abrechnen“: Dann gewinnt das größte Vermögen. Spätestens nach ${MAX_ROUNDS} Runden ist Schluss.`,
    ],
    minPlayers: 2,
    maxPlayers: 8,
  },
  moveSchema,

  setup({ players, random }) {
    const order = players.map((p) => p.id);
    const each = <T>(make: () => T) => Object.fromEntries(order.map((id) => [id, make()]));
    return {
      order, bots: players.filter((p) => p.bot).map((p) => p.id), money: each(() => START_MONEY), position: each(() => 0), out: [], jail: {}, passes: each(() => []), lots: {},
      decks: { funk: shuffle(DECKS.funk.length, random), post: shuffle(DECKS.post.length, random) },
      turn: 0, round: 1, phase: 'roll', dice: null, rolls: 0, doubles: 0, moved: 0, auction: null, trade: null, offers: 0, refused: {}, debts: [], pending: 0, stop: [], log: [],
    };
  },

  applyMove(state, move, playerId, ctx) {
    if (!alive(state).includes(playerId) || state.phase === 'over') return { ok: false, error: 'Du spielst nicht mehr mit.' };
    const name = names(ctx);
    const done = { ok: true, state } as const;
    const no = { ok: false, error: NOT_NOW } as const;

    // Das dürfen alle jederzeit.
    if (move.type === 'stop') {
      state.stop = state.stop.filter((id) => id !== playerId);
      if (move.yes) state.stop.push(playerId);
      if (alive(state).every((id) => state.bots.includes(id) || state.stop.includes(id))) state.phase = 'over';
      return done;
    }
    if (move.type === 'bid' || move.type === 'leave') {
      const { auction } = state;
      // Ein Gebot kann zu spät oder zu niedrig ankommen, das ist kein Fehler.
      if (!auction || auction.passed.includes(playerId) || auction.by === playerId) return done;
      if (move.type === 'leave') auction.passed.push(playerId);
      else {
        if (move.field !== auction.field || move.amount <= auction.bid) return done;
        if (move.amount > state.money[playerId]!) return { ok: false, error: 'So viel Geld hast du nicht.' };
        Object.assign(auction, { bid: move.amount, by: playerId, until: Math.max(auction.until, ctx.now + BID_MS) });
      }
      checkAuction(state, ctx);
      return done;
    }
    if (move.type === 'accept' || move.type === 'decline') {
      const { trade } = state;
      if (!trade || (playerId !== trade.to && !(playerId === trade.from && move.type === 'decline'))) return no;
      if (move.type === 'decline') {
        say(state, playerId === trade.to ? `${name(trade.to)} lehnt das Angebot von ${name(trade.from)} ab.` : `${name(trade.from)} zieht das Angebot zurück.`);
        refuse(state);
      } else {
        swap(state);
        say(state, `${name(trade.from)} und ${name(trade.to)} sind sich einig und tauschen.`);
        state.trade = null;
      }
      return done;
    }

    if (canManage(state, playerId)) {
      if (move.type === 'build' || move.type === 'sell' || move.type === 'mortgage' || move.type === 'redeem') {
        const f = move.field;
        const allowed = { build: canBuild, sell: canSell, mortgage: canMortgage, redeem: canRedeem }[move.type];
        if (!allowed(state, playerId, f)) return no;
        const place = FIELDS[f]!.name;
        state.moved = 0;
        if (move.type === 'build') {
          state.money[playerId]! -= housePrice(f);
          const lot = state.lots[f]!;
          lot.houses++;
          say(state, lot.houses === HOTEL ? `${name(playerId)} baut ein Hotel: ${place}.` : `${name(playerId)} baut Haus Nummer ${lot.houses}: ${place}.`);
        } else if (move.type === 'sell') {
          sell(state, playerId, f);
          say(state, `${name(playerId)} verkauft ein Gebäude: ${place}.`);
        } else if (move.type === 'mortgage') {
          mortgage(state, playerId, f);
          say(state, `${name(playerId)} nimmt eine Hypothek auf: ${place}.`);
        } else {
          state.money[playerId]! -= redeemPrice(f);
          state.lots[f]!.mortgaged = false;
          say(state, `${name(playerId)} zahlt die Hypothek zurück: ${place}.`);
        }
        settle(state, ctx);
        return done;
      }
      if (move.type === 'raise') {
        if (state.debts.length === 0) return no;
        raise(state, playerId, state.debts[0]!.amount);
        say(state, `${name(playerId)} macht Besitz zu Geld.`);
        settle(state, ctx);
        return done;
      }
      if (move.type === 'offer' && state.debts.length === 0 && state.phase !== 'buy') {
        if (state.offers >= MAX_OFFERS) return { ok: false, error: 'Mehr Angebote gehen in diesem Zug nicht.' };
        if (!validTrade(state, playerId, move.to, move.give, move.take)) return { ok: false, error: 'Dieser Tausch ist so nicht möglich.' };
        state.offers++;
        state.moved = 0;
        state.trade = { from: playerId, to: move.to, give: move.give, take: move.take, until: ctx.now + TRADE_MS };
        say(state, `${name(playerId)} macht ${name(move.to)} ein Angebot.`);
        return done;
      }
    }

    if (currentOf(state) !== playerId) return { ok: false, error: 'Du bist gerade nicht am Zug.' };
    if (state.debts.length > 0 || state.trade) return no;
    const at = state.position[playerId]!;
    const jailed = state.jail[playerId] !== undefined;
    state.moved = 0;

    if (state.phase === 'roll') {
      if (move.type === 'bail' && jailed && state.money[playerId]! >= JAIL_FEE) {
        state.money[playerId]! -= JAIL_FEE;
        delete state.jail[playerId];
        say(state, `${name(playerId)} zahlt ${JAIL_FEE} Schilira und ist frei.`);
        return done;
      }
      if (move.type === 'pass' && jailed && state.passes[playerId]!.length > 0) {
        const deck = state.passes[playerId]!.shift()!;
        state.decks[deck].push(freeCard(deck));
        delete state.jail[playerId];
        say(state, `${name(playerId)} zeigt die Freikarte und ist frei.`);
        return done;
      }
      if (move.type !== 'roll') return { ok: false, error: 'Würfle zuerst.' };
      const die = () => 1 + Math.floor(ctx.random() * 6);
      const dice: [number, number] = [die(), die()];
      const steps = dice[0] + dice[1];
      const double = dice[0] === dice[1];
      state.dice = dice;
      state.rolls++;
      if (jailed) {
        if (!double) {
          if (++state.jail[playerId]! < 3) {
            say(state, `${name(playerId)} würfelt keinen Pasch und bleibt im Häfn.`);
            state.phase = 'end';
            return done;
          }
          say(state, `${name(playerId)} hat dreimal keinen Pasch und muss ${JAIL_FEE} Schilira zahlen.`);
          delete state.jail[playerId];
          state.pending = steps;
          owe(state, playerId, JAIL_FEE, null);
          settle(state, ctx);
          return done;
        }
        // Mit einem Pasch geht es hinaus, aber ohne weiteren Wurf.
        delete state.jail[playerId];
        say(state, `${name(playerId)} würfelt einen Pasch und ist frei.`);
      } else if (double) {
        if (++state.doubles === 3) {
          say(state, `${name(playerId)} würfelt den dritten Pasch und muss in den Häfn.`);
          arrest(state, playerId);
          return done;
        }
      } else state.doubles = 0;
      walk(state, playerId, steps, ctx);
      land(state, playerId, ctx);
      settle(state, ctx);
      return done;
    }

    if (state.phase === 'buy') {
      if (move.type === 'buy') {
        if (state.money[playerId]! < priceOf(at)) return { ok: false, error: 'So viel Geld hast du nicht.' };
        state.money[playerId]! -= priceOf(at);
        state.lots[at] = { owner: playerId, houses: 0, mortgaged: false };
        say(state, `${name(playerId)} kauft ${FIELDS[at]!.name}.`);
        afterField(state);
        return done;
      }
      if (move.type === 'auction') {
        state.phase = 'auction';
        state.auction = { field: at, bid: 0, by: null, passed: alive(state).filter((id) => state.money[id]! < 1), until: ctx.now + AUCTION_MS };
        say(state, `${FIELDS[at]!.name} wird versteigert.`);
        checkAuction(state, ctx);
        return done;
      }
      return { ok: false, error: 'Kaufe den Ort oder lass ihn versteigern.' };
    }
    if (state.phase === 'end' && move.type === 'end') {
      nextTurn(state);
      return done;
    }
    return no;
  },

  viewFor({ decks: _decks, ...state }) {
    if (!state.lots) throw new TypeError('Spielstand aus einer älteren Version');
    return { ...state, wealth: Object.fromEntries(state.order.map((id) => [id, wealthOf(state, id)])) };
  },

  getResult(state) {
    if (state.phase !== 'over') return null;
    const ranking = state.order
      .map((playerId) => ({ playerId, score: wealthOf(state, playerId) }))
      // Wer zuletzt ausgeschieden ist, steht vor früher Ausgeschiedenen.
      .sort((a, b) => b.score - a.score || state.out.indexOf(b.playerId) - state.out.indexOf(a.playerId));
    const left = ranking.filter((r) => !state.out.includes(r.playerId));
    return { winners: left.filter((r) => r.score === left[0]!.score).map((r) => r.playerId), ranking };
  },

  nextTimer: (state) => (state.phase === 'over' ? null : (state.auction?.until ?? state.trade?.until ?? null)),
  onTimer(state, ctx) {
    if (state.auction) closeAuction(state, ctx);
    else if (state.trade) {
      say(state, `${names(ctx)(state.trade.to)} lehnt das Angebot von ${names(ctx)(state.trade.from)} ab.`);
      refuse(state);
    }
    return state;
  },

  /** Warten, bis Würfel und Figur angekommen sind; Karten brauchen etwas Lesezeit. */
  botPace: ({ moved, log, auction, trade }) => (auction ? 1.3 : trade ? 3 : moved ? 2 + Math.min(moved, 14) * 0.28 + (/^(Tratschfunk|Hauspost)/.test(log.at(-1) ?? '') ? 2 : 0) : 1.4),
  bot: botMove,

  onPlayerLeft(state, playerId, ctx) {
    if (state.out.includes(playerId) || !state.order.includes(playerId)) return state;
    const wasTurn = currentOf(state) === playerId;
    say(state, `${names(ctx)(playerId)} ist gegangen. Die Orte sind wieder frei.`);
    leaveGame(state, playerId, null);
    if (state.phase === 'over') return state;
    if (state.auction) {
      if (state.auction.by === playerId) Object.assign(state.auction, { by: null, bid: 0 });
      checkAuction(state, ctx);
    }
    // Eine laufende Versteigerung wird noch zu Ende geführt, danach ist die nächste Person dran.
    if (wasTurn && !state.auction) {
      nextTurn(state);
      settle(state, ctx);
    } else if (!state.auction) settle(state, ctx);
    return state;
  },
};
