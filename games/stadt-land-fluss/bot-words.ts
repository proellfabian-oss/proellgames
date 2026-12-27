import type { BotLevel } from '@spiele/game-sdk';

/** Wortschatz der Bots: Stadt, Land, Fluss, Name, Tier, Beruf. */
const words: Record<string, string> = {
  A: 'Aachen|Albanien|Aller|Anton|Affe|Arzt',
  B: 'Berlin|Belgien|Bode|Berta|Biber|Bäcker',
  C: 'Celle|Chile|Colorado|Clara|Chamäleon|Chemiker',
  D: 'Dresden|Dänemark|Donau|David|Dachs|Dachdecker',
  E: 'Essen|Estland|Elbe|Emil|Esel|Elektriker',
  F: 'Frankfurt|Finnland|Fulda|Frieda|Fuchs|Florist',
  G: 'Gera|Ghana|Ganges|Greta|Giraffe|Gärtner',
  H: 'Hamburg|Haiti|Havel|Hanna|Hase|Hebamme',
  I: 'Ingolstadt|Island|Isar|Ida|Igel|Imker',
  J: 'Jena|Japan|Jagst|Jonas|Jaguar|Jurist',
  K: 'Köln|Kanada|Kocher|Karla|Katze|Koch',
  L: 'Leipzig|Litauen|Lahn|Lukas|Löwe|Lehrer',
  M: 'München|Malta|Main|Marie|Maus|Maurer',
  N: 'Nürnberg|Nepal|Neckar|Nora|Nashorn|Notar',
  O: 'Oldenburg|Oman|Oder|Oskar|Otter|Optiker',
  P: 'Potsdam|Polen|Po|Paula|Pferd|Pilot',
  R: 'Rostock|Rumänien|Rhein|Rosa|Reh|Richter',
  S: 'Stuttgart|Spanien|Saale|Simon|Seehund|Schreiner',
  T: 'Trier|Tunesien|Themse|Theo|Tiger|Tischler',
  U: 'Ulm|Ungarn|Ural|Ute|Uhu|Uhrmacher',
  V: 'Venedig|Vietnam|Vechte|Vera|Vogelspinne|Verkäufer',
  W: 'Wien|Weißrussland|Weser|Willi|Wal|Winzer',
  Z: 'Zwickau|Zypern|Zschopau|Zoe|Zebra|Zimmermann',
};

const ORDER = ['Stadt', 'Land', 'Fluss', 'Name', 'Tier', 'Beruf'];
export const botWords = (category: string) => Object.values(words).map((line) => line.split('|')[ORDER.indexOf(category)]!);

/** Ein Teil bleibt leer, damit Bots schlagbar sind. Mindestens die erste Antwort steht immer da. */
export const botAnswers = (letter: string, random: () => number, level: BotLevel) =>
  words[letter]!.split('|').map((word, i) => (i === 0 || random() < { leicht: 0.4, mittel: 0.7, schwer: 0.95 }[level] ? word : ''));
