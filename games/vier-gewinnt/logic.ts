import type { GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';

export const COLUMNS = 7;
export const ROWS = 6;
const TO_WIN = 4;

const moveSchema = z.object({ column: z.int().min(0).max(COLUMNS - 1) });
export type Move = z.infer<typeof moveSchema>;

export interface State {
  /** Spieler-IDs; Index 0 beginnt. */
  players: string[];
  /** Zeilenweise von oben links: Index des Spielers oder null. */
  cells: (number | null)[];
  turn: number;
  lastCell: number | null;
  winner: number | null;
  /** Felder der Gewinnreihe. */
  line: number[];
}

/** Alles ist offen sichtbar, deshalb entspricht die Ansicht dem Zustand. */
export type View = State;

export function freeCell(cells: State['cells'], column: number): number | null {
  for (let row = ROWS - 1; row >= 0; row--) {
    const cell = row * COLUMNS + column;
    if (cells[cell] === null) return cell;
  }
  return null;
}

function winningLine(cells: State['cells'], cell: number): number[] {
  const owner = cells[cell];
  const row = Math.floor(cell / COLUMNS);
  const col = cell % COLUMNS;
  const winning = new Set<number>();

  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]] as const) {
    const line = [cell];
    for (const dir of [1, -1]) {
      for (let step = 1; ; step++) {
        const r = row + dr * step * dir;
        const c = col + dc * step * dir;
        if (r < 0 || r >= ROWS || c < 0 || c >= COLUMNS || cells[r * COLUMNS + c] !== owner) break;
        line.push(r * COLUMNS + c);
      }
    }
    if (line.length >= TO_WIN) line.forEach((n) => winning.add(n));
  }
  return [...winning];
}

const DEPTH = { leicht: 1, mittel: 3, schwer: 5 };
const fromCenter = [3, 2, 4, 1, 5, 0, 6];
const rows = Array.from({ length: ROWS * COLUMNS }, (_, cell) =>
  [[0, 1], [1, 0], [1, 1], [1, -1]].flatMap(([dr, dc]) => {
    const r = Math.floor(cell / COLUMNS) + dr! * 3;
    const c = (cell % COLUMNS) + dc! * 3;
    return r < ROWS && c >= 0 && c < COLUMNS ? [[0, 1, 2, 3].map((i) => cell + i * (dr! * COLUMNS + dc!))] : [];
  }),
).flat();
const rowsThrough = Array.from({ length: ROWS * COLUMNS }, (_, cell) => rows.filter((row) => row.includes(cell)));
const wins = (cells: State['cells'], cell: number) => rowsThrough[cell]!.some((row) => row.every((c) => cells[c] === cells[cell]));

/** Offene Reihen zählen: drei eigene Steine sind viel wert, zwei wenig. */
function outlook(cells: State['cells'], me: number): number {
  let sum = 0;
  for (const row of rows) {
    let mine = 0;
    let other = 0;
    for (const c of row) if (cells[c] === me) mine++; else if (cells[c] !== null) other++;
    if (other === 0) sum += mine === 3 ? 5 : mine === 2 ? 1 : 0;
    else if (mine === 0) sum -= other === 3 ? 5 : other === 2 ? 1 : 0;
  }
  return sum / 100;
}

/** Wie gut steht es nach diesem Zug für "me"? Schaut depth Züge voraus und lässt aussichtslose Zweige weg. */
function rate(cells: State['cells'], column: number, me: number, depth: number, alpha = -Infinity, beta = Infinity): number {
  const cell = freeCell(cells, column);
  if (cell === null) return -Infinity;
  const next = cells.with(cell, me);
  if (wins(next, cell)) return 100 + depth;
  if (!next.includes(null)) return 0;
  if (depth === 0) return outlook(next, me);
  let worst = Infinity;
  for (const c of fromCenter) {
    if (next[c] !== null) continue;
    worst = Math.min(worst, -rate(next, c, 1 - me, depth - 1, -Math.min(beta, worst), -alpha));
    if (worst <= alpha) break;
  }
  return worst;
}

export const vierGewinnt: GameDefinition<State, Move, View> = {
  meta: {
    id: 'vier-gewinnt',
    name: 'Vier gewinnt',
    description: 'Vier eigene Steine in eine Reihe bringen.',
    rules: [
      'Ihr werft abwechselnd einen Stein in eine der sieben Spalten. Er fällt auf das unterste freie Feld.',
      'Wer zuerst vier eigene Steine nebeneinander, übereinander oder diagonal hat, gewinnt.',
      'Ist das Brett voll, endet das Spiel unentschieden.',
      'Bei einer Revanche beginnt die andere Person.',
    ],
    minPlayers: 2,
    maxPlayers: 2,
  },
  moveSchema,

  setup: ({ players }) => ({
    players: players.map((p) => p.id),
    cells: Array(COLUMNS * ROWS).fill(null),
    turn: 0,
    lastCell: null,
    winner: null,
    line: [],
  }),

  applyMove(state, { column }, playerId) {
    if (state.players[state.turn] !== playerId) return { ok: false, error: 'Du bist gerade nicht am Zug.' };
    const cell = freeCell(state.cells, column);
    if (cell === null) return { ok: false, error: 'Diese Spalte ist voll.' };

    const cells = state.cells.with(cell, state.turn);
    const line = winningLine(cells, cell);
    return {
      ok: true,
      state: {
        ...state,
        cells,
        line,
        lastCell: cell,
        winner: line.length > 0 ? state.turn : null,
        turn: 1 - state.turn,
      },
    };
  },

  viewFor: (state) => state,

  getResult(state) {
    if (state.winner !== null) return { winners: [state.players[state.winner]!] };
    return state.cells.includes(null) ? null : { winners: [] };
  },

  bot(view, playerId, { random, level }) {
    if (view.players[view.turn] !== playerId) return null;
    let best = { column: 0, value: -Infinity };
    for (const column of fromCenter) {
      // Bei Gleichstand eher zur Mitte, mit etwas Zufall
      const value = rate(view.cells, column, view.turn, DEPTH[level], best.value - 0.1) - Math.abs(3 - column) * 0.01 + random() * (level === 'leicht' ? 2 : 0.02);
      if (value > best.value) best = { column, value };
    }
    return { column: best.column };
  },

  onPlayerLeft: (state, playerId) => ({ ...state, winner: 1 - state.players.indexOf(playerId) }),
};
