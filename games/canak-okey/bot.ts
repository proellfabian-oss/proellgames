import type { BotContext } from '@spiele/game-sdk';
import type { Move, View } from './logic.ts';
import { arrange, colorOf, finishes, kindOf, numberOf, okeyOf, pairUp, valueOf } from './tiles.ts';

/** Wie viele Steine würden zwei lose Steine zum Satz oder zur Reihe ergänzen? */
function outs(a: number, b: number, unseen: (kind: number) => number): number {
  if (a === b) return 0;
  if (numberOf(a) === numberOf(b)) {
    return [0, 1, 2, 3].filter((c) => c !== colorOf(a) && c !== colorOf(b)).reduce((n, c) => n + unseen(c * 13 + numberOf(a) - 1), 0);
  }
  if (colorOf(a) !== colorOf(b)) return 0;
  // Die 1 zählt auch als 14.
  const at = (kind: number) => (numberOf(kind) === 1 ? [1, 14] : [numberOf(kind)]);
  let best = 0;
  for (const x of at(a)) {
    for (const y of at(b)) {
      const [low, high] = x < y ? [x, y] : [y, x];
      const needed = high - low === 1 ? [low - 1, high + 1] : high - low === 2 ? [low + 1] : [];
      best = Math.max(best, needed.filter((n) => n >= 1 && n <= 14).reduce((n, x2) => n + unseen(colorOf(a) * 13 + ((x2 - 1) % 13)), 0));
    }
  }
  return best;
}

/** Kleinster Çanak und nötige Zahl passender Steine, für die sich das Warten auf ein Okey-Ende lohnt */
const WAIT_POT = 4;
const WAIT_OUTS = 4;

/** Die Hand ist fertig, benutzt aber den Okey: Kommt ein Ersatz für ihn, lässt er sich als letzter Stein ablegen. */
function worthWaiting(view: View, ready: number[], okey: number): boolean {
  const joker = ready.find((t) => valueOf(t, okey) === null);
  if (joker === undefined || view.pot < WAIT_POT || view.round >= view.handsTotal || view.stock < view.order.length * 5) return false;
  const others = ready.filter((t) => t !== joker);
  const seen = new Set([...ready, view.indicator, ...Object.values(view.discards).flat()]);
  let outs = 0;
  for (let kind = 0; kind < 52; kind++) {
    const free = [kind * 2, kind * 2 + 1].filter((t) => !seen.has(t));
    if (free.length > 0 && kind !== okey && arrange([...others, free[0]!], okey).rest.length === 0) outs += free.length;
  }
  return outs >= WAIT_OUTS;
}

export function botMove(view: View, me: string, { random, level }: BotContext): Move | null {
  if (view.phase === 'reveal') return view.ready.includes(me) ? null : { type: 'ready' };
  if (!view.hand || view.order[view.turn] !== me) return null;
  const okey = okeyOf(view.indicator);
  const hand = view.hand;
  if (view.canShow && random() < { leicht: 0.4, mittel: 0.8, schwer: 1 }[level]) return { type: 'show' };

  if (view.phase === 'draw') {
    const offer = view.discards[view.previous]?.at(-1);
    if (offer === undefined || level === 'leicht') return { type: 'draw', from: 'stock' };
    const more = [...hand, offer];
    const useful = finishes(more, okey).length > 0
      // Schwer nimmt auch Steine, die eine fertige Gruppe nur verlängern.
      || arrange(more, okey).rest.length < arrange(hand, okey).rest.length + (level === 'schwer' ? 1 : 0)
      || (level === 'schwer' && pairUp(hand, okey).groups.length >= 5 && pairUp(more, okey).groups.length > pairUp(hand, okey).groups.length);
    return { type: 'draw', from: useful ? 'discard' : 'stock' };
  }

  const [win] = finishes(hand, okey);
  if (win) {
    const wait = level === 'schwer' && win.features.length === 0 && win.tile !== view.taken && worthWaiting(view, hand.filter((t) => t !== win.tile), okey);
    return { type: wait ? 'discard' : 'finish', tile: win.tile };
  }
  const options = hand.filter((t) => valueOf(t, okey) !== null && t !== view.taken);
  const { rest } = arrange(hand, okey);
  const loose = options.filter((t) => rest.includes(t));
  // Leicht wählt unter den losen Steinen blind, mittel nur manchmal.
  if (level === 'leicht' || (level === 'mittel' && random() < 0.3)) {
    const from = loose.length > 0 ? loose : options;
    return { type: 'discard', tile: from[Math.floor(random() * from.length)]! };
  }

  // Schwer zählt mit, welche Steine schon offen lagen. Mittel nimmt an, dass alles noch kommen kann.
  const visible = level === 'schwer' ? [...hand, view.indicator, ...Object.values(view.discards).flat()] : hand;
  const unseen = (kind: number) => Math.max(0, 2 - visible.filter((t) => (kindOf(t) ?? okey) === kind).length);
  const pairs = pairUp(hand, okey).groups.length;
  const goPairs = level === 'schwer' && pairs >= 5 && rest.length >= 6;
  const nextTakes = (tile: number) => {
    // Was die nächste Person selbst abgeworfen hat, braucht sie kaum.
    const value = valueOf(tile, okey)!;
    const thrown = view.discards[view.order[(view.turn + 1) % view.order.length]!] ?? [];
    return thrown.some((t) => valueOf(t, okey) === value) ? 0 : 1;
  };
  const worth = (tile: number) => {
    const others = hand.filter((t) => t !== tile);
    if (goPairs) return pairUp(others, okey).groups.length * 100 + unseen(valueOf(tile, okey)!) * 10 + random();
    const after = arrange(others, okey);
    const values = after.rest.flatMap((t) => valueOf(t, okey) ?? []);
    let chances = 0;
    for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) chances += outs(values[i]!, values[j]!, unseen);
    return -after.rest.length * 100 + chances * 2 - (level === 'schwer' ? nextTakes(tile) : 0) + random();
  };
  // Alles in Gruppen, aber noch kein Schluss: Dann muss ein Stein aus einer Gruppe weichen.
  const from = !goPairs && loose.length > 0 ? loose : options;
  const rated = from.map((tile) => ({ tile, value: worth(tile) }));
  if (level === 'schwer' && !goPairs) {
    // Für die besten Kandidaten genau zählen, wie viele Ziehungen danach weiterhelfen
    rated.sort((a, b) => b.value - a.value).splice(4);
    for (const option of rated) {
      const others = hand.filter((t) => t !== option.tile);
      const open = arrange(others, okey).rest.length;
      const values = others.flatMap((t) => valueOf(t, okey) ?? []);
      for (let kind = 0; kind < 52; kind++) {
        const n = unseen(kind);
        // Je näher am Schluss, desto wichtiger ist jeder untergebrachte Stein.
        // Nur Steine mit Nachbarn in der Hand können helfen.
        const near = n > 0 && values.some((v) => numberOf(v) === numberOf(kind) || (colorOf(v) === colorOf(kind) && [1, 2, 11, 12].includes(Math.abs(v - kind))));
        if (near) option.value += n * Math.max(0, open + 1 - arrange([...others, kind * 2], okey).rest.length) * 5;
      }
    }
  }
  return { type: 'discard', tile: rated.reduce((a, b) => (b.value > a.value ? b : a)).tile };
}
