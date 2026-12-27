/** Steinbrett (Istaka): zwei Reihen mit festen Plätzen, null = leer. Reine Anzeige, der Server kennt nur die Hand. */
export type Rack = (number | null)[];
export const ROWS = 2;

/** Legt einen Stein auf einen Platz. Liegt dort schon einer, rücken die Nachbarn zur nächsten Lücke der Reihe. */
export function insert(rack: Rack, tile: number, to: number, columns: number): Rack {
  const next = rack.map((t) => (t === tile ? null : t));
  if (next[to] !== null) {
    const start = Math.floor(to / columns) * columns;
    const gaps = Array.from({ length: columns }, (_, i) => start + i).filter((i) => next[i] === null);
    if (gaps.length > 0) {
      const gap = gaps.reduce((a, b) => (Math.abs(b - to) < Math.abs(a - to) ? b : a));
      const step = gap > to ? -1 : 1;
      for (let i = gap; i !== to; i += step) next[i] = next[i + step]!;
    } else {
      // Reihe voll: Der verdrängte Stein nimmt den alten Platz oder den letzten freien.
      const from = rack.indexOf(tile);
      next[from >= 0 ? from : next.lastIndexOf(null)] = next[to]!;
    }
  }
  next[to] = tile;
  return next;
}

/** Verteilt Gruppen mit Lücken auf die Reihen; lose Steine kommen mit Abstand dahinter. */
export function layOut(groups: number[][], rest: number[], columns: number): Rack {
  const size = columns * ROWS;
  const rack: Rack = Array(size).fill(null);
  const fits = (at: number, n: number) => (at % columns) + n <= columns && rack.slice(at, at + n).every((x) => x === null) && (at % columns === 0 || rack[at - 1] === null);
  for (const group of groups) {
    const at = rack.findIndex((_, i) => fits(i, group.length));
    group.forEach((t, i) => (rack[at < 0 ? rack.indexOf(null) : at + i] = t));
  }
  const all = rack.flatMap((x, i) => (x === null ? [i] : []));
  const last = rack.findLastIndex((x) => x !== null);
  const behind = all.filter((i) => last < 0 || i > last + 1);
  const free = behind.length >= rest.length ? behind : all.slice(all.length - rest.length);
  rest.forEach((t, i) => (rack[free[i]!] = t));
  return rack;
}

/** Behält die Ordnung der Person: Abgelegtes verschwindet, Neues kommt auf den gewünschten oder letzten freien Platz. */
export function reconcile(rack: Rack, hand: number[], columns: number, wanted: number | null): Rack {
  let next = rack.map((t) => (t !== null && hand.includes(t) ? t : null));
  for (const t of hand) if (!next.includes(t)) next = insert(next, t, wanted ?? next.lastIndexOf(null), columns);
  return next;
}

/** Andere Bildschirmbreite: zusammenliegende Steine bleiben zusammen. */
export function refit(rack: Rack, from: number, to: number): Rack {
  const runs: number[][] = [];
  rack.forEach((t, i) => {
    if (t === null) return;
    if (i % from === 0 || rack[i - 1] === null) runs.push([]);
    runs.at(-1)!.push(t);
  });
  return layOut(runs, [], to);
}
