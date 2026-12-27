import type { GameBoardProps } from '@spiele/game-sdk';
import type { Move, View } from './logic.ts';

export default function Board({ view, players, you, result, sendMove }: GameBoardProps<View, Move>) {
  const current = view.order[view.turn];
  const myTurn = !result && current === you;
  return (
    <div className="mx-auto max-w-md">
      <p className="mb-4 text-center">
        {myTurn ? 'Du bist dran.' : `${players.find((p) => p.id === current)?.name} ist dran.`}
      </p>
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((guess) => (
          <button
            key={guess}
            type="button"
            className="btn"
            disabled={!myTurn || view.guesses.includes(guess)}
            onClick={() => sendMove({ guess })}
          >
            {guess}
          </button>
        ))}
      </div>
    </div>
  );
}
