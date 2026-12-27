// Steine und Handauswertung. Wird vom Server und zum Sortieren auch im Browser benutzt.

/** 104 Zahlensteine (je zwei gleiche) und zwei falsche Okeys. Ein Stein ist einfach seine Nummer. */
export const TILES = 106;
export const HAND = 14;
const COLORS = 4;
const NUMBERS = 13;
const KINDS = COLORS * NUMBERS;

/** Sorte = Farbe × 13 + Zahl − 1, oder null beim falschen Okey */
export const kindOf = (tile: number) => (tile < KINDS * 2 ? tile >> 1 : null);
export const colorOf = (kind: number) => Math.floor(kind / NUMBERS);
export const numberOf = (kind: number) => (kind % NUMBERS) + 1;
const kind = (color: number, number: number) => color * NUMBERS + ((number - 1) % NUMBERS);

/** Der Okey ist die nächsthöhere Zahl der gleichen Farbe; nach der 13 kommt die 1. */
export const okeyOf = (indicator: number) => kind(colorOf(kindOf(indicator)!), numberOf(kindOf(indicator)!) + 1);
export const isOkey = (tile: number, okey: number) => kindOf(tile) === okey;
/** Wofür ein Stein zählt. null = Okey, also beliebig. Der falsche Okey ersetzt den echten Stein. */
export const valueOf = (tile: number, okey: number) => (isOkey(tile, okey) ? null : (kindOf(tile) ?? okey));

export interface Arrangement {
  groups: number[][];
  rest: number[];
}

/** Legt möglichst viele Steine in Sätze (3–4 gleiche Zahlen) und Reihen (ab 3, auch 12-13-1). */
export function arrange(tiles: number[], okey: number): Arrangement {
  const counts = Array<number>(KINDS).fill(0);
  let jokers = 0;
  for (const t of tiles) {
    const v = valueOf(t, okey);
    if (v === null) jokers++;
    else counts[v]!++;
  }
  let best: number[][] = [];
  let bestCovered = 0;
  const groups: number[][] = [];
  const seen = new Map<number, number>();
  // Stellenwerte: Jede Stückzahl (0–2) der vorhandenen Sorten bekommt eine Stelle zur Basis 3.
  const place = Array<number>(KINDS).fill(0);
  let next = 3;
  let rest = 0;
  for (let i = 0; i < KINDS; i++) {
    if (counts[i] === 0) continue;
    place[i] = next;
    rest += counts[i]! * next;
    next *= 3;
  }

  function search(from: number, covered: number, left: number) {
    if (covered > bestCovered) {
      bestCovered = covered;
      best = groups.map((g) => [...g]);
    }
    if (covered + left + jokers <= bestCovered) return;
    let k = from;
    while (k < KINDS && counts[k] === 0) k++;
    if (k === KINDS) return;
    const key = rest + jokers;
    if (bestCovered === tiles.length || (seen.get(key) ?? -1) >= covered) return;
    seen.set(key, covered);

    /** Gruppe legen; fehlende Steine ersetzt der Okey (-1). */
    const attempt = (kinds: number[]) => {
      let wild = 0;
      for (const x of kinds) if (counts[x] === 0) wild++;
      if (wild > jokers) return;
      const used = kinds.map((x) => (counts[x]! > 0 ? x : -1));
      const before = rest;
      for (const x of used) {
        if (x < 0) continue;
        counts[x]!--;
        rest -= place[x]!;
      }
      jokers -= wild;
      groups.push(used);
      search(k, covered + kinds.length, left - kinds.length + wild);
      groups.pop();
      jokers += wild;
      rest = before;
      for (const x of used) if (x >= 0) counts[x]!++;
    };

    const color = colorOf(k);
    const number = numberOf(k);
    // Längere Reihen setzen sich aus Stücken von 3 bis 5 zusammen.
    for (const at of number === 1 ? [1, NUMBERS + 1] : [number]) {
      for (let length = 5; length >= 3; length--) {
        for (let start = Math.max(1, at - length + 1); start <= Math.min(at, NUMBERS + 2 - length); start++) {
          // Erst zählen, dann bauen: Die meisten Fenster scheitern an fehlenden Steinen.
          let missing = 0;
          for (let i = 0; i < length; i++) if (counts[kind(color, start + i)] === 0) missing++;
          if (missing <= jokers) attempt(Array.from({ length }, (_, i) => kind(color, start + i)));
        }
      }
    }
    const others = [0, 1, 2, 3].filter((c) => c !== color).map((c) => kind(c, number));
    attempt([k, ...others]);
    for (const skip of others) attempt([k, ...others.filter((x) => x !== skip)]);

    counts[k]!--;
    rest -= place[k]!;
    search(k, covered, left - 1);
    rest += place[k]!;
    counts[k]!++;
  }
  search(0, 0, tiles.length - jokers);

  // Sorten zurück in die echten Steine übersetzen
  const pool = [...tiles];
  const take = (v: number) => pool.splice(pool.findIndex((t) => valueOf(t, okey) === (v < 0 ? null : v)), 1)[0]!;
  return { groups: best.map((g) => g.map(take)), rest: pool };
}

/** Paare gleicher Steine; Okeys ergänzen einzelne Steine. */
export function pairUp(tiles: number[], okey: number): Arrangement {
  const pool = [...tiles].sort((a, b) => (valueOf(a, okey) ?? 99) - (valueOf(b, okey) ?? 99));
  const jokers = pool.filter((t) => isOkey(t, okey));
  const plain = pool.filter((t) => !isOkey(t, okey));
  const groups: number[][] = [];
  const rest: number[] = [];
  while (plain.length > 0) {
    const t = plain.shift()!;
    if (plain.length > 0 && valueOf(plain[0]!, okey) === valueOf(t, okey)) groups.push([t, plain.shift()!]);
    else rest.push(t);
  }
  while (jokers.length > 0 && rest.length > 0) groups.push([rest.shift()!, jokers.pop()!]);
  if (jokers.length === 2) groups.push(jokers.splice(0));
  return { groups, rest: [...rest, ...jokers] };
}

export type Feature = 'okey' | 'paare' | 'farbe';
export interface Finish {
  tile: number;
  features: Feature[];
  groups: number[][];
}

/** Punkte, die alle anderen verlieren: jede Besonderheit verdoppelt. */
export const penalty = (features: Feature[]) => 2 * 2 ** features.length;

function winWith(hand: number[], okey: number): Omit<Finish, 'tile'> | null {
  const colors = new Set(hand.flatMap((t) => valueOf(t, okey) ?? []).map(colorOf));
  const color: Feature[] = colors.size === 1 ? ['farbe'] : [];
  const pairs = pairUp(hand, okey);
  if (pairs.rest.length === 0) return { features: ['paare', ...color], groups: pairs.groups };
  const melds = arrange(hand, okey);
  return melds.rest.length === 0 ? { features: color, groups: melds.groups } : null;
}

/** Alle Steine, mit deren Ablegen man jetzt beenden kann, bester zuerst. */
export function finishes(tiles: number[], okey: number): Finish[] {
  if (tiles.length !== HAND + 1) return [];
  if (arrange(tiles, okey).rest.length > 1 && pairUp(tiles, okey).groups.length < 7) return [];
  const out: Finish[] = [];
  const tried = new Map<number | null, Omit<Finish, 'tile'> | null>();
  for (const tile of tiles) {
    const v = valueOf(tile, okey);
    if (!tried.has(v)) tried.set(v, winWith(tiles.filter((t) => t !== tile), okey));
    const win = tried.get(v);
    if (win) out.push({ ...win, tile, features: v === null ? ['okey', ...win.features] : win.features });
  }
  return out.sort((a, b) => b.features.length - a.features.length);
}
