import type { GameDefinition } from '@spiele/game-sdk';
import { z } from 'zod';

// Kopiervorlage: ein winziges Spiel, das alle Pflichtteile zeigt.
// Wer die geheime Zahl zuerst errät, gewinnt. Ordner kopieren, umbenennen, ersetzen.

const moveSchema = z.object({ guess: z.int().min(1).max(10) });
export type Move = z.infer<typeof moveSchema>;

export interface State {
  order: string[];
  turn: number;
  secret: number;
  guesses: number[];
  winner: string | null;
}

/** Bewusst ohne "secret": Der Browser bekommt nur, was die Person sehen darf. */
export type View = Omit<State, 'secret'>;

export const template: GameDefinition<State, Move, View> = {
  meta: {
    id: 'mein-spiel',
    name: 'Mein Spiel',
    description: 'Kurzer Satz für die Spieleauswahl.',
    rules: ['Eine Regel pro Eintrag.'],
    minPlayers: 2,
    maxPlayers: 4,
  },
  moveSchema,

  setup: ({ players, random }) => ({
    order: players.map((p) => p.id),
    turn: 0,
    secret: 1 + Math.floor(random() * 10),
    guesses: [],
    winner: null,
  }),

  applyMove(state, { guess }, playerId) {
    if (state.order[state.turn] !== playerId) return { ok: false, error: 'Du bist gerade nicht am Zug.' };
    if (state.guesses.includes(guess)) return { ok: false, error: 'Diese Zahl wurde schon geraten.' };
    return {
      ok: true,
      state: {
        ...state,
        guesses: [...state.guesses, guess],
        winner: guess === state.secret ? playerId : null,
        turn: (state.turn + 1) % state.order.length,
      },
    };
  },

  viewFor: ({ secret: _secret, ...view }) => view,

  getResult: (state) => (state.winner ? { winners: [state.winner] } : null),

  // Optional, macht das Spiel allein spielbar. Kennt nur die Ansicht, nicht das Geheimnis.
  bot(view, playerId, { random }) {
    if (view.order[view.turn] !== playerId) return null;
    const open = Array.from({ length: 10 }, (_, i) => i + 1).filter((n) => !view.guesses.includes(n));
    return { guess: open[Math.floor(random() * open.length)]! };
  },

  // Optional: nextTimer/onTimer für Zeitlimits, onPlayerLeft, wenn das Spiel ohne die Person weitergehen kann.
};
