import type { GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';

export const SIZE = 10;
export const FLEET = [5, 4, 3, 3, 2];
const CELLS = SIZE * SIZE;

/** cell = oberstes bzw. linkes Feld */
export interface Ship {
  cell: number;
  horizontal: boolean;
}

const cell = z.int().min(0).max(CELLS - 1);
const moveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('place'), ships: z.array(z.object({ cell, horizontal: z.boolean() })).length(FLEET.length) }),
  z.object({ type: z.literal('shoot'), cell }),
]);
export type Move = z.infer<typeof moveSchema>;

export interface State {
  players: string[];
  phase: 'place' | 'shoot';
  /** Index wie in players; Reihenfolge der Schiffe wie in FLEET */
  fleets: (Ship[] | null)[];
  /** Schüsse AUF das Meer dieser Person */
  shots: number[][];
  turn: number;
  winner: number | null;
}

export interface Sea {
  shots: { cell: number; hit: boolean }[];
  sunk: number[][];
  /** Längen der Schiffe, die noch schwimmen */
  afloat: number[];
  /** Nur beim eigenen Meer und nach Spielende */
  ships: number[][] | null;
}
export interface View {
  players: string[];
  phase: State['phase'];
  turn: number;
  placed: boolean[];
  seas: Sea[];
}

export function shipCells(ship: Ship, length: number): number[] | null {
  const end = (ship.horizontal ? ship.cell % SIZE : Math.floor(ship.cell / SIZE)) + length;
  if (end > SIZE) return null;
  return Array.from({ length }, (_, i) => ship.cell + i * (ship.horizontal ? 1 : SIZE));
}

export function around(cell: number): number[] {
  const row = Math.floor(cell / SIZE);
  const col = cell % SIZE;
  const out: number[] = [];
  for (let r = Math.max(0, row - 1); r <= Math.min(SIZE - 1, row + 1); r++) {
    for (let c = Math.max(0, col - 1); c <= Math.min(SIZE - 1, col + 1); c++) out.push(r * SIZE + c);
  }
  return out;
}

/** Indizes der Schiffe, die hinausragen oder ein anderes berühren. */
export function conflicts(ships: Ship[]): number[] {
  const all = ships.map((s, i) => shipCells(s, FLEET[i]!));
  return all.flatMap((cells, i) => {
    if (!cells) return [i];
    const near = new Set(cells.flatMap(around));
    return all.some((other, j) => j !== i && other?.some((c) => near.has(c))) ? [i] : [];
  });
}

export function randomFleet(random: () => number): Ship[] {
  for (;;) {
    const ships: Ship[] = [];
    for (let tries = 0; ships.length < FLEET.length && tries < 200; tries++) {
      const next = [...ships, { cell: Math.floor(random() * CELLS), horizontal: random() < 0.5 }];
      if (conflicts(next).length === 0) ships.push(next.at(-1)!);
    }
    if (ships.length === FLEET.length) return ships;
  }
}

/** Felder, auf denen sicher nichts mehr liegt: beschossen oder neben einem versenkten Schiff. */
export const knownCells = (sea: Sea) => new Set([...sea.shots.map((s) => s.cell), ...sea.sunk.flat().flatMap(around)]);

function seaOf(state: State, owner: number, reveal: boolean): Sea {
  const fleet = (state.fleets[owner] ?? []).map((s, i) => shipCells(s, FLEET[i]!)!);
  const shots = state.shots[owner]!;
  const isSunk = (cells: number[]) => cells.every((c) => shots.includes(c));
  return {
    shots: shots.map((cell) => ({ cell, hit: fleet.some((s) => s.includes(cell)) })),
    sunk: fleet.filter(isSunk),
    afloat: state.fleets[owner] ? fleet.filter((s) => !isSunk(s)).map((s) => s.length) : FLEET,
    ships: reveal && state.fleets[owner] ? fleet : null,
  };
}

export const schiffeVersenken: GameDefinition<State, Move, View> = {
  meta: {
    id: 'schiffe-versenken',
    name: 'Schiffe versenken',
    description: 'Finde die versteckte Flotte, bevor deine untergeht.',
    rules: [
      `Verteilt zuerst eure Schiffe (Längen ${FLEET.join(', ')}). Schiffe dürfen sich nicht berühren, auch nicht über Eck.`,
      'Danach schießt ihr abwechselnd auf ein Feld. Wer trifft, darf noch einmal.',
      'Ist ein Schiff versenkt, wird es ganz angezeigt. Die Felder darum herum sind dann sicher Wasser.',
      'Wer zuerst alle Schiffe der anderen Person versenkt, gewinnt.',
    ],
    minPlayers: 2,
    maxPlayers: 2,
  },
  moveSchema,

  setup: ({ players }) => ({
    players: players.map((p) => p.id),
    phase: 'place',
    fleets: [null, null],
    shots: [[], []],
    turn: 0,
    winner: null,
  }),

  applyMove(state, move, playerId) {
    const me = state.players.indexOf(playerId);
    if (move.type === 'place') {
      if (state.phase !== 'place' || state.fleets[me]) return { ok: false, error: 'Deine Flotte steht schon.' };
      if (conflicts(move.ships).length > 0) return { ok: false, error: 'Schiffe dürfen sich nicht berühren.' };
      state.fleets[me] = move.ships;
      if (state.fleets.every(Boolean)) state.phase = 'shoot';
      return { ok: true, state };
    }
    if (state.phase !== 'shoot') return { ok: false, error: 'Es sind noch nicht alle Schiffe verteilt.' };
    if (state.turn !== me) return { ok: false, error: 'Du bist gerade nicht am Zug.' };
    const target = 1 - me;
    if (knownCells(seaOf(state, target, false)).has(move.cell)) return { ok: false, error: 'Hier liegt sicher nichts mehr.' };
    state.shots[target]!.push(move.cell);
    const sea = seaOf(state, target, false);
    if (sea.afloat.length === 0) state.winner = me;
    else if (!sea.shots.at(-1)!.hit) state.turn = target;
    return { ok: true, state };
  },

  viewFor: (state, playerId) => ({
    players: state.players,
    phase: state.phase,
    turn: state.turn,
    placed: state.fleets.map(Boolean),
    seas: state.players.map((id, i) => seaOf(state, i, id === playerId || state.winner !== null)),
  }),

  getResult: (state) => (state.winner === null ? null : { winners: [state.players[state.winner]!] }),

  bot(view, playerId, { random, level }) {
    const me = view.players.indexOf(playerId);
    if (view.phase === 'place') return view.placed[me] ? null : { type: 'place', ships: randomFleet(random) };
    if (view.turn !== me) return null;
    const sea = view.seas[1 - me]!;
    const known = knownCells(sea);
    const open = Array.from({ length: CELLS }, (_, c) => c).filter((c) => !known.has(c));
    const sunk = new Set(sea.sunk.flat());
    const hits = sea.shots.filter((s) => s.hit && !sunk.has(s.cell)).map((s) => s.cell);
    let choices: number[] = [];
    if (level === 'schwer') {
      // Zählt für jedes Feld, wie viele mögliche Schiffslagen es abdecken würde.
      const chance = Array<number>(CELLS).fill(0);
      const hitSet = new Set(hits);
      const blocked = new Set([...known].filter((c) => !hitSet.has(c)));
      for (const length of sea.afloat) {
        for (let i = 0; i < CELLS * 2; i++) {
          const cells = shipCells({ cell: i >> 1, horizontal: i % 2 === 0 }, length);
          if (!cells || cells.some((c) => blocked.has(c))) continue;
          const touched = cells.filter((c) => hitSet.has(c)).length;
          if (hits.length > 0 && touched === 0) continue;
          for (const c of cells) if (!hitSet.has(c)) chance[c]! += 100 ** touched;
        }
      }
      const best = Math.max(...open.map((c) => chance[c]!));
      choices = open.filter((c) => chance[c] === best);
      return { type: 'shoot', cell: choices[Math.floor(random() * choices.length)]! };
    }
    // Leicht: schießt oft einfach irgendwohin
    if (level === 'leicht' && random() < 0.5) return { type: 'shoot', cell: open[Math.floor(random() * open.length)]! };
    if (hits.length > 0) {
      // Angeschlagenes Schiff: in der erkannten Richtung weiter, sonst rundherum
      const steps = hits.length > 1 ? [Math.abs(hits[0]! - hits[1]!) < SIZE ? 1 : SIZE] : [1, SIZE];
      choices = open.filter((c) => hits.some((h) => steps.some((s) => Math.abs(c - h) === s && (s === SIZE || Math.floor(c / SIZE) === Math.floor(h / SIZE)))));
    } else {
      // Jedes Schiff belegt mindestens ein Feld dieses Schachbrettmusters
      choices = open.filter((c) => (Math.floor(c / SIZE) + (c % SIZE)) % 2 === 0);
    }
    if (choices.length === 0) choices = open;
    return { type: 'shoot', cell: choices[Math.floor(random() * choices.length)]! };
  },

  onPlayerLeft: (state, playerId) => ({ ...state, winner: 1 - state.players.indexOf(playerId) }),
};
