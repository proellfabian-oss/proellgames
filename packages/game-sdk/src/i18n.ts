/**
 * Mehrsprachigkeit im Browser. Der deutsche Text ist zugleich der Schlüssel, der Server spricht nur Deutsch.
 * So kann im selben Raum jede Person ihre eigene Sprache wählen.
 */
export const LANGUAGES = { de: 'Deutsch', en: 'English', tr: 'Türkçe' } as const;
export type Lang = keyof typeof LANGUAGES;
/** Deutscher Text -> [Englisch, Türkisch]. Platzhalter in {Klammern} heißen in jeder Sprache gleich. */
export type Texts = Record<string, [en: string, tr: string]>;

/** Texte, die mehrere Spiele brauchen. */
export const commonTexts: Texts = {
  Du: ['You', 'Sen'],
  Jemand: ['Someone', 'Biri'],
  ' und ': [' and ', ' ve '],
  'Du bist dran.': ["It's your turn.", 'Sıra sende.'],
  'Du bist dran': ["It's your turn", 'Sıra sende'],
  '{name} ist dran.': ["It's {name}'s turn.", 'Sıra: {name}.'],
  '{name} ist dran': ["It's {name}'s turn", 'Sıra: {name}'],
  'Du bist gerade nicht am Zug.': ["It's not your turn.", 'Şu an sıra sende değil.'],
  'Du spielst nicht mehr mit.': ['You are no longer in this game.', 'Artık bu oyunda değilsin.'],
  'Du hast gezogen.': ['You drew.', 'Çektin.'],
  '{name} hat gezogen.': ['{name} drew.', '{name} çekti.'],
  Aussetzen: ['Skip', 'Pas'],
  Spielbrett: ['Game board', 'Oyun tahtası'],
  'Das Blatt ist voll. Nimm etwas zurück oder lösche es.': ['The page is full. Undo something or clear it.', 'Sayfa doldu. Bir şeyi geri al veya temizle.'],
  'Noch {n} Sekunden': ['{n} seconds left', '{n} saniye kaldı'],
  'Gesuchter Begriff: {hint}': ['Word to guess: {hint}', 'Aranan kelime: {hint}'],
  Zeichenfläche: ['Drawing area', 'Çizim alanı'],
  Raten: ['Guess', 'Tahmin et'],
  'Knapp daneben!': ['So close!', 'Az kaldı!'],
  Rückgängig: ['Undo', 'Geri al'],
  'Alles löschen': ['Clear', 'Temizle'],
  Radierer: ['Eraser', 'Silgi'],
  'Farbe {n}': ['Colour {n}', 'Renk {n}'],
  'Strichstärke {n}': ['Brush size {n}', 'Kalınlık {n}'],
  'Runde {n} von {total}': ['Round {n} of {total}', 'Tur {n}/{total}'],
  Rot: ['Red', 'Kırmızı'],
  Blau: ['Blue', 'Mavi'],
  Grün: ['Green', 'Yeşil'],
  Gelb: ['Yellow', 'Sarı'],
  Würfeln: ['Roll the dice', 'Zar at'],
  Würfel: ['Dice', 'Zar'],
  'Gewürfelt: {n}': ['Rolled: {n}', 'Atılan: {n}'],
};

const texts = new Map<string, Texts[string]>(Object.entries(commonTexts));
let lang: Lang = 'de';
let patterns: { names: string[]; regex: RegExp; key: string }[] | null = null;

export function addTexts(more: Texts) {
  for (const [key, value] of Object.entries(more)) texts.set(key, value);
  patterns = null;
}
export const getLang = () => lang;
export const setLang = (next: Lang) => void (lang = next);

const holes = /\{([^}]+)\}/g;
const lookup = (key: string) => (lang === 'de' ? key : texts.get(key)?.[lang === 'en' ? 0 : 1]);

/** Übersetzt einen Text der Oberfläche: t('Runde {n} von {total}', { n: 1, total: 5 }) */
export const t = (key: string, vars: Record<string, string | number> = {}) =>
  (lookup(key) ?? key).replace(holes, (all, name: string) => String(vars[name] ?? all));

/**
 * Übersetzt eine fertige Meldung vom Server, in der Namen und Zahlen schon eingesetzt sind.
 * Platzhalter mit großem Anfangsbuchstaben, z. B. {Laden}, werden selbst auch übersetzt.
 */
export function tMessage(message: string): string {
  if (lang === 'de') return message;
  const exact = lookup(message);
  if (exact) return exact;
  const literal = (key: string) => key.replace(holes, '').length;
  patterns ??= [...texts.keys()]
    .filter((key) => key.includes('{'))
    .sort((a, b) => literal(b) - literal(a)) // das genaueste Muster zuerst
    .map((key) => ({
      key,
      names: [...key.matchAll(holes)].map((m) => m[1]!),
      regex: new RegExp(`^${key.split(/\{[^}]+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`, 's'),
    }));
  for (const { key, names, regex } of patterns) {
    const found = regex.exec(message);
    if (!found) continue;
    const vars = names.map((name, i) => {
      const value = found[i + 1]!;
      return [name, /^\p{Lu}/u.test(name) ? (lookup(value) ?? value.split(', ').map((v) => t(v)).join(', ')) : value];
    });
    return t(key, Object.fromEntries(vars));
  }
  return message;
}
