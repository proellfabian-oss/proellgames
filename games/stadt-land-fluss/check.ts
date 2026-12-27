import { botWords } from './bot-words.ts';
import { KNOWN } from './known-words.ts';

/** Alle Staaten als ISO-Kürzel, dazu Kosovo, Palästina, Taiwan und der Vatikan. */
const COUNTRY_CODES =
  'AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW';
/** Weitere übliche Namen. Grönland & Co. sind keine Staaten, gelten beim Spielen aber meist als Land. */
const MORE_COUNTRIES =
  'Amerika|America|USA|US|UK|VAE|UAE|BAE|Abd|Großbritannien|Great Britain|Britain|Büyük Britanya|İngiltere|England|Schottland|Scotland|İskoçya|Wales|Galler|Nordirland|Northern Ireland|Kuzey İrlanda|Holland|Hollanda|Weißrussland|Belarus|Tschechei|Tschechische Republik|Czech Republic|Çek Cumhuriyeti|Elfenbeinküste|Ivory Coast|Fildişi Sahili|Burma|Birma|Myanmar|Kongo|Congo|Demokratische Republik Kongo|Republik Kongo|Nordkorea|Südkorea|Korea|Kore|Kap Verde|Cape Verde|Swasiland|Swaziland|Eswatini|Osttimor|East Timor|Doğu Timor|Timor-Leste|Mazedonien|Macedonia|Makedonya|Bosnien|Bosnia|Bosna|Palästina|Palestine|Filistin|Vatikan|Vatican|Vatikanstadt|Vatikanstaat|Turkey|Türkei|Türkiye|Zentralafrika|Dominikanische Republik|Trinidad|St. Lucia|Saint Lucia|St. Kitts und Nevis|St. Vincent|Sao Tome|Antigua|Taiwan|Volksrepublik China|Mikronesien|Emirate|Grönland|Greenland|Färöer|Faroe Islands|Kosovo|Hong Kong|Hongkong|Macau|Puerto Rico|Zypern|Nordzypern|KKTC|Kuzey Kıbrıs|Tibet|Aruba|Bermuda|Curaçao|Cook Islands|Cookinseln|Gibraltar|Guam|Guadeloupe|Martinique|Neukaledonien|Westsahara|Isle of Man|Jersey|Guernsey|Montserrat';

/** Vergleichsform: Groß/Klein, Akzente, Leer- und Satzzeichen zählen nicht. "Österreich" passt zu O. */
export const normalize = (s: string) =>
  s.normalize('NFD').toLowerCase().replaceAll('ß', 'ss').replaceAll('ı', 'i').replace(/[^\p{L}\p{N}]+/gu, '');

/** Auch "Oesterreich" statt "Österreich" soll gefunden werden. */
const spellings = (word: string) => [
  normalize(word),
  normalize(word.toLowerCase().replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue')),
];

const lists = new Map<string, Set<string>>();
function listFor(category: string): Set<string> {
  let list = lists.get(category);
  if (!list) {
    const words = [...botWords(category)];
    if (category === 'Land') {
      words.push(...MORE_COUNTRIES.split('|'));
      // Node bringt die Ländernamen mit, so muss keine Liste gepflegt werden.
      for (const lang of ['de', 'en', 'tr']) {
        for (const style of ['long', 'short'] as const) {
          const names = new Intl.DisplayNames(lang, { type: 'region', style });
          for (const code of COUNTRY_CODES.split(' ')) words.push(names.of(code)!);
        }
      }
    } else {
      words.push(...KNOWN[category as keyof typeof KNOWN].split('|'));
    }
    list = new Set(words.flatMap(spellings));
    list.delete('');
    lists.set(category, list);
  }
  return list;
}

/** Steht das Wort in der Liste? Einfache Abwandlungen wie "Ärztin" oder "Frankfurt am Main" gelten mit. */
export function isKnown(category: string, text: string): boolean {
  const list = listFor(category);
  const word = normalize(text);
  if (list.has(word)) return true;
  if (category === 'Stadt') return list.has(normalize(text.split(/ (?:am|an|im|in|ob|bei|vor|upon)\b|[/(,]/i)[0]!));
  if (category === 'Name') {
    const parts = text.split(/[\s-]+/);
    return parts.length > 1 && parts.every((p) => list.has(normalize(p)));
  }
  if (category === 'Beruf') {
    const male = [word.replace(/innen$|in$/, ''), word.replace(/in$/, 'e'), word.replace(/frau$/, 'mann')];
    if (male.some((m) => list.has(m))) return true;
  }
  // Zusammengesetzte Wörter wie "Blaumeise" oder "Mathelehrer"
  if (category === 'Tier' || category === 'Beruf') {
    const base = category === 'Beruf' ? word.replace(/in$/, '') : word;
    for (let cut = 3; cut <= base.length - 5; cut++) if (list.has(base.slice(cut))) return true;
  }
  return false;
}
