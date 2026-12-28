/** Zeichnung als Text: Je Punkt vier Zeichen (x und y, 0–1023, zur Basis 32). So bleibt ein Bild klein genug zum laufenden Verschicken. */
export const WIDTH = 1024;
export const HEIGHT = 768;
export const COLORS = ['#1d2421', '#8b9691', '#d9372c', '#f08a24', '#f6cf3b', '#8ccf4d', '#26824f', '#57b8e8', '#2359b5', '#8a4fb5', '#8a5a33', '#ffffff'];
export const ERASER = COLORS.length - 1;
export const SIZES = [6, 14, 30, 64];
/** Höchstlänge aller Striche eines Bildes und eines einzelnen Nachschubs */
export const MAX_INK = 24_000;
export const MAX_PART = 1600;

export interface Stroke { id: number; color: number; size: number; points: string }
export type Point = [x: number, y: number];

const code = (n: number, max: number) => Math.min(max - 1, Math.max(0, Math.round(n))).toString(32).padStart(2, '0');
export const encode = (points: Point[]) => points.map(([x, y]) => code(x, WIDTH) + code(y, HEIGHT)).join('');
export const decode = (s: string): Point[] =>
  Array.from({ length: s.length / 4 }, (_, i) => [Number.parseInt(s.slice(i * 4, i * 4 + 2), 32), Number.parseInt(s.slice(i * 4 + 2, i * 4 + 4), 32)]);
export const inkOf = (strokes: Stroke[]) => strokes.reduce((n, s) => n + s.points.length, 0);
