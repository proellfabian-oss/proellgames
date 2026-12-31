import type { Mode } from './logic.ts';

/** Einfache Zeichen für die drei Aufgaben, gut lesbar auch auf kleinen Feldern */
const SHAPES: Record<Mode, string> = {
  talk: 'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4.500V17H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 8.500v1.800h10V8.500zM7 12v1.800h7V12z',
  mime: 'M12 1.500a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM3.200 3.200 9 8.800h6l5.800-5.600 1.700 1.800-6.300 6.300V22.500h-2.700V16h-3v6.500H7.800V11.300L1.500 5z',
  draw: 'M16.800 2.300a2 2 0 0 1 2.800 0l2.100 2.100a2 2 0 0 1 0 2.800l-2.200 2.200-4.900-4.900zM13.200 5.900l4.900 4.900L7.600 21.300 1.800 22.200l.9-5.800z',
};
export function Icon({ mode, x, y, size }: { mode: Mode; x?: number; y?: number; size?: number }) {
  return <svg className="rz-icon" viewBox="0 0 24 24" x={x} y={y} width={size ?? '1em'} height={size ?? '1em'} aria-hidden="true"><path fillRule="evenodd" d={SHAPES[mode]} /></svg>;
}
