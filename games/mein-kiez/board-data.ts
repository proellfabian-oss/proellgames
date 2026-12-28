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

/** Gruppen aus drei echten Orten, erst Linz, dann Wien */
export const STREETS = [
  { name: 'Linz Süd', color: '#9a6fb8', price: 60 },
  { name: 'Linz Urfahr', color: '#3b8fb5', price: 90 },
  { name: 'Linzer Innenstadt', color: '#3f9160', price: 120 },
  { name: 'Wien Ottakring', color: '#c98a1b', price: 150 },
  { name: 'Wien zum Bummeln', color: '#c4553d', price: 190 },
  { name: 'Kaiserliches Wien', color: '#5560a8', price: 240 },
];

export type Field =
  | { kind: 'shop'; name: string; icon: string; info: string; street: number }
  | { kind: 'fest' | 'baustelle' | 'park' | 'nachtbus' | 'funk' | 'nebenkosten' | 'flohmarkt'; name: string; icon: string; info: string };

const shop = (street: number, icon: string, name: string, info: string): Field => ({ kind: 'shop', street, icon, name, info });
const funk: Field = { kind: 'funk', name: 'Tratschfunk', icon: '📻', info: 'Frau Novak und Teyze Ayşe wissen alles. Und erzählen es weiter.' };

/** Alle Orte gibt es wirklich, nur die Sprüche sind erfunden. Der Weg führt durch Linz nach Wien und mit dem Zug zurück. */
export const FIELDS: Field[] = [
  { kind: 'fest', name: 'Urfahraner Markt', icon: '🎪', info: `Blasmusik trifft Davul. Beim Erreichen oder Überqueren bekommst du ${LAP_BONUS} Schilira.` },
  shop(0, '🏊', 'Pichlinger See', 'Die Oma schwimmt, der Opa grillt, und die Köfte reichen für das ganze Ufer.'),
  shop(0, '☀️', 'solarCity', 'Hier kocht sogar der Çay mit Sonnenenergie.'),
  funk,
  shop(0, '🌳', 'Bindermichl', 'Unten fährt die Autobahn, oben im Park läuft das Tavla-Turnier.'),
  shop(1, '🤖', 'Ars Electronica Center', 'Der Roboter dreht den Kebabspieß. Aber nur in Lila.'),
  shop(1, '🐉', 'Grottenbahn', 'Zwerge, Märchen und ein Drache, der auch Simit nimmt.'),
  { kind: 'baustelle', name: 'Südbahnhofmarkt', icon: '🫖', info: 'Ein Standler lädt dich auf Tee ein. Nein sagen geht nicht, du setzt einmal aus.' },
  shop(1, '⛪', 'Pöstlingberg', 'Zu Fuß rauf nur für Leute, die vorher Baklava hatten.'),
  shop(2, '🛍️', 'Landstraße', 'Nur schnell Socken kaufen. Drei Stunden später: sieben Sackerl.'),
  funk,
  shop(2, '🔔', 'Mariendom', 'Fast so hoch wie der Steffl. Aber bitte nicht in Wien erwähnen.'),
  shop(2, '⛲', 'Hauptplatz', 'Linzer Torte links, Künefe rechts. Beide schauen dich an.'),
  { kind: 'nebenkosten', name: 'Neues Rathaus Linz', icon: '🏛️', info: 'Bitte Nummer ziehen. Du zahlst 20 Schilira je Laden und 20 je Ausbaustufe.' },
  { kind: 'park', name: 'Museumsquartier', icon: '⛱️', info: 'Willkommen in Wien! Setz dich her, du bekommst das ganze Trinkgeld aus dem Glas.' },
  shop(3, '🍉', 'Brunnenmarkt', 'Die Melone wird erst geklopft, dann gelobt, dann gefeilscht.'),
  shop(3, '☕', 'Yppenplatz', 'Menemen oder Eierspeis? Darüber sind schon Freundschaften zerbrochen.'),
  funk,
  shop(3, '💍', 'Thaliastraße', 'Brautkleid, Goldschmuck, Anzug. Die 800 Gäste wohnen gleich ums Eck.'),
  shop(4, '🫒', 'Naschmarkt', 'Eine Olive kosten, mit drei Kilo Schafskäse heimgehen.'),
  { kind: 'flohmarkt', name: 'Flohmarkt Kettenbrückengasse', icon: '🧸', info: 'Feilschen ist Pflicht. Du bekommst das Zehnfache deines Wurfs.' },
  { kind: 'nachtbus', name: 'Wien Westbahnhof', icon: '🚆', info: 'Der Zug nach Linz fährt gleich, direkt zum Urfahraner Markt.' },
  shop(4, '🌷', 'Türkenschanzpark', 'Beim Yunus-Emre-Brunnen wird aus jedem Jogger ein Dichter.'),
  shop(4, '🎡', 'Wiener Prater', 'Vom Riesenrad sieht man bis Üsküdar. Bei gutem Willen.'),
  funk,
  shop(5, '🎻', 'Hofburg', 'Ballsaison: erst Walzer, dann Halay, dann Gulaschsuppe.'),
  shop(5, '💒', 'Stephansdom', '343 Stufen auf den Turm. Oben wünscht man sich einen Çay-Lieferdienst.'),
  shop(5, '🏰', 'Schloss Schönbrunn', '1441 Zimmer und trotzdem kein freier Parkplatz.'),
];

/** money: von/an die Bank. each: von jeder anderen Person (negativ = an sie). steps: vorwärts ziehen. */
export const NEWS: { text: string; money?: number; each?: number; steps?: number }[] = [
  { text: 'Dein Kebab gewinnt am Opernball den ersten Preis.', money: 100 },
  { text: 'Der Kebabspieß dreht durch. Reparatur!', money: -80 },
  { text: 'Du hast Geburtstag, alle legen zusammen.', each: 25 },
  { text: 'Du gibst eine Runde Ayran gespritzt aus.', each: -20 },
  { text: 'Rückenwind auf der Donauinsel! Du hüpfst drei Felder weiter.', steps: 3 },
  { text: 'Ein Reiseblog lobt deine Melange mit Baklava.', money: 60 },
  { text: 'Der Fiaker stand im Halteverbot.', money: -40 },
  { text: 'Du findest Kleingeld im Diwan.', money: 30 },
  { text: 'Die Katze hat die Kasse umgeworfen.', money: -25 },
  { text: 'Fördergeld für dein Balkonkisterl mit Tulpen.', money: 80 },
  { text: 'Oma findet dich zu dünn: Großeinkauf!', money: -50 },
  { text: 'Teyze Ayşe steckt dir heimlich etwas zu.', money: 50 },
  { text: 'Du hast vergessen, „Herr Ober“ zu sagen.', money: -30 },
  { text: 'Deine Linzer Torte mit Pistazien wird ein Hit.', money: 70 },
  { text: 'Du gewinnst das Tavla-Turnier.', each: 15 },
  { text: 'Hochzeit mit 800 Gästen: Du steckst allen etwas an.', each: -15 },
  { text: 'Zu viel Schlagobers bestellt.', money: -60 },
  { text: 'Du verkaufst einen fliegenden Teppich. Er fliegt nicht.', money: 40 },
  { text: 'Du erwischst gerade noch die Bim: zwei Felder weiter.', steps: 2 },
];
