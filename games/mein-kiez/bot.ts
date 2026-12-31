import type { BotContext, BotLevel } from '@spiele/game-sdk';
import { FIELDS, HOTEL, JAIL_FEE } from './board-data.ts';
import { alive, canBuild, canManage, canRedeem, canTrade, currentOf, groupOf, housePrice, type Move, ownedBy, priceOf, redeemPrice, rentOf, type Side, validTrade, type View } from './logic.ts';

/** Was ein Ort dieser Person wert ist, wenn sie danach `count` Orte der Gruppe hat */
function worth(view: View, f: number, count: number): number {
  const size = groupOf(f).length;
  const base = view.lots[f]?.mortgaged ? priceOf(f) * 0.6 : priceOf(f);
  if (FIELDS[f]!.kind === 'street') return base * (count === size ? 2.4 : count === size - 1 ? 1.3 : 1);
  return base * (1 + (count - 1) * 0.2);
}
const countOf = (view: View, id: string, f: number) => groupOf(f).filter((g) => view.lots[g]?.owner === id).length;

/** Höchste fremde Miete in Reichweite des nächsten Wurfs */
function danger(view: View, id: string): number {
  const at = view.position[id]!;
  return Math.max(0, ...Array.from({ length: 11 }, (_, i) => (at + i + 2) % FIELDS.length).map((f) => (view.lots[f] && view.lots[f].owner !== id ? rentOf(view, f) : 0)));
}

/** Vorteil eines Tauschs für eine Person: was sie bekommt, minus was sie gibt */
function balance(view: View, me: string, other: string, give: Side, take: Side, level: BotLevel): number {
  const after = (id: string, f: number) => groupOf(f).filter((g) => (give.fields.includes(g) ? id === other : take.fields.includes(g) ? id === me : view.lots[g]?.owner === id)).length;
  const gain = take.fields.reduce((n, f) => n + worth(view, f, after(me, f)), take.money + take.passes * 40);
  const loss = give.fields.reduce((n, f) => n + worth(view, f, countOf(view, me, f)), give.money + give.passes * 40);
  // Wer jemandem eine ganze Farbe verschafft, zahlt dort später selbst.
  const risk = give.fields.filter((f) => FIELDS[f]!.kind === 'street' && after(other, f) === groupOf(f).length).length * { leicht: 0, mittel: 150, schwer: 250 }[level];
  return gain - loss - risk;
}

/** Ein Angebot für den letzten fehlenden Ort einer Farbe */
function offer(view: View, me: string, level: BotLevel): Move | null {
  const cash = view.money[me]!;
  for (const f of Object.keys(view.lots).map(Number)) {
    const to = view.lots[f]!.owner;
    if (to === me || FIELDS[f]!.kind !== 'street' || countOf(view, me, f) !== groupOf(f).length - 1 || !canTrade(view, to, f)) continue;
    const asked = view.refused[`${me}/${to}/${f}`];
    if (asked !== undefined && view.round < asked + 12) continue;
    const take: Side = { fields: [f], money: 0, passes: 0 };
    // Am liebsten ein Tausch, der auch der anderen Person zu etwas verhilft
    const spare = ownedBy(view, me).filter((g) => canTrade(view, me, g) && !groupOf(f).includes(g) && countOf(view, me, g) === 1).sort((a, b) => countOf(view, to, b) - countOf(view, to, a) || priceOf(b) - priceOf(a));
    for (const g of [undefined, ...spare.slice(0, 3)]) {
      const fields = g === undefined ? [] : [g];
      const wanted = priceOf(f) * 1.9 - (g === undefined ? 0 : worth(view, g, countOf(view, to, g) + 1));
      const money = Math.max(0, Math.round(Math.min(wanted, cash - 150) / 10) * 10);
      const give: Side = { fields, money, passes: 0 };
      if (money < wanted - 60 || !validTrade(view, me, to, give, take) || balance(view, me, to, give, take, level) < 0) continue;
      return { type: 'offer', to, give, take };
    }
  }
  return null;
}

export function botMove(view: View, me: string, { random, level }: BotContext): Move | null {
  if (view.phase === 'over' || !alive(view).includes(me)) return null;
  const cash = view.money[me]!;

  if (view.trade) {
    if (view.trade.to !== me) return null;
    const { from, give, take } = view.trade;
    return { type: balance(view, me, from, take, give, level) > (level === 'leicht' ? -40 * random() : 20) ? 'accept' : 'decline' };
  }
  if (view.auction) {
    const { field, bid, by, passed } = view.auction;
    if (by === me || passed.includes(me)) return null;
    const value = worth(view, field, countOf(view, me, field) + 1) * { leicht: 0.3 + random() * 0.3, mittel: 0.75, schwer: 1 }[level];
    // Auch wegschnappen lohnt sich, wenn sonst jemand die Farbe voll hätte.
    const block = level === 'schwer' && alive(view).some((id) => id !== me && FIELDS[field]!.kind === 'street' && countOf(view, id, field) === groupOf(field).length - 1);
    const limit = Math.min(block ? Math.max(value, priceOf(field) * 1.4) : value, cash - (level === 'leicht' ? 0 : 50));
    const amount = bid + Math.max(10, Math.floor((limit - bid) / 40) * 10);
    return amount <= limit ? { type: 'bid', field, amount } : { type: 'leave' };
  }
  if (view.debts.length > 0) return canManage(view, me) ? { type: 'raise' } : null;
  if (currentOf(view) !== me) return null;

  const at = view.position[me]!;
  if (view.phase === 'buy') {
    const price = priceOf(at);
    if (cash < price) return { type: 'auction' };
    const reserve = level === 'mittel' ? 100 + random() * 150 : Math.min(120, danger(view, me) * 0.3);
    const completes = countOf(view, me, at) === groupOf(at).length - 1;
    const yes = level === 'leicht' ? random() < 0.4 : completes || cash - price >= reserve;
    return { type: yes ? 'buy' : 'auction' };
  }

  // Bauen, dann Hypotheken auslösen, dann handeln
  const reserve = { leicht: 200, mittel: 250, schwer: 80 + Math.min(300, danger(view, me) * 0.5) }[level];
  if (level !== 'leicht' || random() < 0.1) {
    const sites = ownedBy(view, me).filter((f) => canBuild(view, me, f) && cash - housePrice(f) >= reserve);
    // Der dritte Hausbau bringt am meisten, danach die teuren Gegenden.
    const appeal = (f: number) => {
      const place = FIELDS[f]!;
      const { houses } = view.lots[f]!;
      return place.kind === 'street' && houses < HOTEL ? (place.rent[houses + 1]! - place.rent[houses]!) / housePrice(f) : 0;
    };
    if (sites.length > 0) return { type: 'build', field: level === 'schwer' ? sites.reduce((a, b) => (appeal(b) > appeal(a) ? b : a)) : sites[Math.floor(random() * sites.length)]! };
  }
  const pledged = ownedBy(view, me).find((f) => canRedeem(view, me, f) && cash - redeemPrice(f) >= reserve + 200);
  if (pledged !== undefined && level !== 'leicht') return { type: 'redeem', field: pledged };
  if (level !== 'leicht' && view.offers === 0) {
    const deal = offer(view, me, level);
    if (deal) return deal;
  }

  if (view.phase === 'end') return { type: 'end' };
  if (view.jail[me] !== undefined) {
    // Später im Spiel sitzt es sich im Häfn billiger als zwischen fremden Hotels.
    const risky = level === 'schwer' && Object.values(view.lots).filter((l) => l.owner !== me && l.houses >= 3).length >= 2;
    if (!risky && view.passes[me]!.length > 0) return { type: 'pass' };
    if (!risky && level !== 'leicht' && cash >= JAIL_FEE + 150) return { type: 'bail' };
  }
  return { type: 'roll' };
}
