// Spielfeld und Zahlen von „Monopoly“, der nicht ganz ernst gemeinten österreichisch-türkischen Ausgabe. Hier anpassen.
export const ROUNDS = 20;
export const START_MONEY = 800;
export const LAP_BONUS = 150;
/** Miete = Grundmiete × Faktor je Ausbaustufe; doppelt, wenn eine ganze Straße dir gehört. */
export const LEVEL_FACTOR = [1, 3, 5, 8];
export const LEVEL_NAMES = ['Standl', 'Beisl', 'Wirtshaus', 'Sultanspalast'];
export const MAX_LEVEL = LEVEL_FACTOR.length - 1;
/** Spielfigur je Platz */
export const TOKENS = ['🥨', '🧿', '🐈', '🎻', '⛷️', '🥁'];

export const STREETS = [
  { name: 'Standlmeile', color: '#9a6fb8', price: 60 },
  { name: 'Naschgasse', color: '#3b8fb5', price: 90 },
  { name: 'Basarplatz', color: '#3f9160', price: 120 },
  { name: 'Kaffeehausallee', color: '#c98a1b', price: 150 },
  { name: 'Gemütlichkeitsgasse', color: '#c4553d', price: 190 },
  { name: 'Donauporus-Ufer', color: '#5560a8', price: 240 },
];

export type Field =
  | { kind: 'shop'; name: string; icon: string; info: string; street: number }
  | { kind: 'fest' | 'baustelle' | 'park' | 'nachtbus' | 'funk' | 'nebenkosten' | 'flohmarkt'; name: string; icon: string; info: string };

const shop = (street: number, icon: string, name: string, info: string): Field => ({ kind: 'shop', street, icon, name, info });
const funk: Field = { kind: 'funk', name: 'Tratschfunk', icon: '📻', info: 'Frau Novak und Teyze Ayşe wissen alles. Und erzählen es weiter.' };

export const FIELDS: Field[] = [
  { kind: 'fest', name: 'Kirtag-Bayram', icon: '🎉', info: `Blasmusik trifft Davul. Beim Erreichen oder Überqueren bekommst du ${LAP_BONUS} Schilira.` },
  shop(0, '🥙', 'Kebabstand Mit Alles', '„Scharf?“ ist hier keine Frage, sondern eine Warnung.'),
  shop(0, '🌭', 'Würstelstand Zur Haaßen', 'Philosophie ab Mitternacht, Senf gratis.'),
  funk,
  shop(0, '🥯', 'Simitwagen Sesamstraßerl', 'Das Loch in der Mitte kostet nichts extra.'),
  shop(1, '🍦', 'Eissalon Maraş & Mozart', 'Der Eisverkäufer trickst dich aus, dafür in C-Dur.'),
  shop(1, '🍮', 'Baklava-Börse', 'Der Kurs steigt, die Hose spannt.'),
  { kind: 'baustelle', name: 'Tee-Einladung', icon: '🫖', info: 'Nein sagen geht nicht. Du trinkst mit und setzt einmal aus.' },
  shop(1, '🥧', 'Strudelstube Oma Erna', 'Der Teig ist so dünn, dass man die Zeitung durchlesen kann.'),
  shop(2, '🧿', 'Nazar-Laden Blauauge', 'Schützt vor bösem Blick und vor der Schwiegermutter.'),
  funk,
  shop(2, '🧶', 'Teppichhaus Flugbereit', 'Fliegende Modelle nur mit Pickerl.'),
  shop(2, '🌶️', 'Gewürzstandl Hatschi', 'Einmal riechen, dreimal niesen.'),
  { kind: 'nebenkosten', name: 'Magistrat', icon: '🏛️', info: 'Bitte Nummer ziehen. Du zahlst 20 Schilira je Laden und 20 je Ausbaustufe.' },
  { kind: 'park', name: 'Schanigarten', icon: '⛱️', info: 'Setz dich her. Du bekommst das ganze Trinkgeld aus dem Glas.' },
  shop(3, '☕', 'Café Grantiger Ober', 'Der Ober ist unfreundlich. Das gehört zum Kulturerbe.'),
  shop(3, '🍵', 'Çayhaus Noch Eins', 'Das zehnte Glas trinkt man aus Höflichkeit.'),
  funk,
  shop(3, '🎲', 'Tavla-Stüberl', 'Verlieren ist erlaubt, Zuschauen ohne Kommentar nicht möglich.'),
  shop(4, '🧖', 'Hamam Zum Kaiser', 'Majestätisch schwitzen, danach Schlagobers.'),
  { kind: 'flohmarkt', name: 'Flohbasar', icon: '🧸', info: 'Feilschen ist Pflicht. Du bekommst das Zehnfache deines Wurfs.' },
  { kind: 'nachtbus', name: 'Dolmuş-Bim', icon: '🚋', info: 'Fährt erst, wenn alle drin sind. Dann aber direkt zum Kirtag-Bayram.' },
  shop(4, '💈', 'Friseur Ali & Alois', 'Schnitt, Bart und die ganze Nachbarschaft in 20 Minuten.'),
  shop(4, '💃', 'Tanzsaal Walzer-Halay', 'Links herum, rechts herum, und alle an den kleinen Fingern.'),
  funk,
  shop(5, '🎡', 'Riesenrad Runde Sache', 'Oben sieht man bis Üsküdar. Bei gutem Willen.'),
  shop(5, '⛴️', 'Fähre Wien–Üsküdar', 'Möwen füttern inklusive, Ankunft irgendwann.'),
  shop(5, '🏰', 'Schloss Schönbrunç', '1441 Zimmer und trotzdem kein freier Parkplatz.'),
];

/** money: von/an die Bank. each: von jeder anderen Person (negativ = an sie). steps: vorwärts ziehen. */
export const NEWS: { text: string; money?: number; each?: number; steps?: number }[] = [
  { text: 'Dein Kebab gewinnt am Opernball den ersten Preis.', money: 100 },
  { text: 'Der Kebabspieß dreht durch. Reparatur!', money: -80 },
  { text: 'Du hast Geburtstag, alle legen zusammen.', each: 25 },
  { text: 'Du gibst eine Runde Ayran gespritzt aus.', each: -20 },
  { text: 'Rückenwind vom Bosporus! Du hüpfst drei Felder weiter.', steps: 3 },
  { text: 'Ein Reiseblog lobt deine Melange mit Baklava.', money: 60 },
  { text: 'Der Fiaker stand im Halteverbot.', money: -40 },
  { text: 'Du findest Kleingeld im Diwan.', money: 30 },
  { text: 'Die Katze hat die Kasse umgeworfen.', money: -25 },
  { text: 'Fördergeld für dein Balkonkisterl mit Tulpen.', money: 80 },
  { text: 'Oma findet dich zu dünn: Großeinkauf!', money: -50 },
  { text: 'Teyze Ayşe steckt dir heimlich etwas zu.', money: 50 },
  { text: 'Du hast vergessen, „Herr Ober“ zu sagen.', money: -30 },
  { text: 'Dein Jodler mit Saz-Begleitung wird ein Hit.', money: 70 },
  { text: 'Du gewinnst das Tavla-Turnier.', each: 15 },
  { text: 'Hochzeit mit 800 Gästen: Du steckst allen etwas an.', each: -15 },
  { text: 'Zu viel Schlagobers bestellt.', money: -60 },
  { text: 'Du verkaufst einen fliegenden Teppich. Er fliegt nicht.', money: 40 },
  { text: 'Du erwischst gerade noch die Bim: zwei Felder weiter.', steps: 2 },
];
