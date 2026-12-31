import type { Mode } from './logic.ts';

/** Der Weg vom Start zum Ziel: R = Reden, Z = Zeigen, M = Malen. Hier anpassen, das Brett zeichnet sich selbst. */
const PATH = 'RZMRMZMRZZMRMZRRZMZRMMRZRMZMZRRMZM';
const MODE_OF: Record<string, Mode> = { R: 'talk', Z: 'mime', M: 'draw' };
/** So viele Schritte sind es bis ins Ziel */
export const GOAL = PATH.length;
export const fieldMode = (field: number): Mode => MODE_OF[PATH[field] ?? 'R']!;
/** Auf jedem fünften Feld raten beide Teams. */
export const isOpen = (field: number) => field % 5 === 4 && field < GOAL;
