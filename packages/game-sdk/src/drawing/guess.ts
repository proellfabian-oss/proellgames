/** Vergleichsform: ohne Groß/klein, Akzente, Leer- und Bindestriche. ae/oe/ue gelten wie Umlaute. */
export function normalize(text: string): string {
  return text.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/ı/g, 'i')
    .normalize('NFD').replace(/[^a-z0-9]/g, '');
}
export const loose = (text: string) => normalize(text).replace(/([aou])e/g, '$1');

/** Höchstens ein Buchstabe falsch, zu viel oder zu wenig */
export function almost(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || Math.max(a.length, b.length) < 4) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1);
}

/** Verdeckt alle Buchstaben bis auf die zufällig verratenen (je Los einer). Kurze Wörter bleiben ganz verdeckt. */
export function mask(word: string, lots: number[]): string {
  const letters = [...word].flatMap((c, i) => (/\p{L}/u.test(c) ? [i] : []));
  const open = new Set<number>();
  for (const lot of letters.length > 3 ? lots : []) {
    const left = letters.filter((i) => !open.has(i));
    open.add(left[Math.floor(lot * left.length)]!);
  }
  return [...word].map((c, i) => (letters.includes(i) && !open.has(i) ? '_' : c)).join('');
}
