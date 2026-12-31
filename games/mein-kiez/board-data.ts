// Spielfeld und Zahlen von „Monopoly“, der nicht ganz ernst gemeinten österreichisch-türkischen Ausgabe. Hier anpassen.
export const START_MONEY = 1500;
export const GO_MONEY = 200;
export const JAIL = 10;
export const JAIL_FEE = 50;
export const HOTEL = 5;
/** Vorrat der Bank */
export const HOUSES = 32;
export const HOTELS = 12;
/** Nur ein Notausgang: Danach gewinnt das größte Vermögen. */
export const MAX_ROUNDS = 100;
export const STATION_PRICE = 200;
export const STATION_RENT = [25, 50, 100, 200];
export const WORKS_PRICE = 150;
/** Miete der Werke = Wurf × Faktor, je nachdem, ob man eins oder beide hat */
export const WORKS_FACTOR = [4, 10];
/** Spielfigur je Platz */
export const TOKENS = ['🥨', '🧿', '🐈', '🎻', '⛷️', '🥁', '🫖', '🦆'];

/** Farbgruppen aus echten Orten, erst Linz, dann Wien. house = Preis je Haus */
export const STREETS = [
  { name: 'Linz Süd', color: '#8a5a3c', house: 50 },
  { name: 'Linz Urfahr', color: '#3f9fc9', house: 50 },
  { name: 'Linz im Grünen', color: '#c0508f', house: 100 },
  { name: 'Linzer Innenstadt', color: '#d9792b', house: 100 },
  { name: 'Wien Ottakring', color: '#c8332d', house: 150 },
  { name: 'Wien zum Bummeln', color: '#b99a0f', house: 150 },
  { name: 'Wiener Innenstadt', color: '#2f8a50', house: 200 },
  { name: 'Kaiserliches Wien', color: '#3a4fa3', house: 200 },
];

interface Base { name: string; icon: string; info: string }
export type Field = Base &
  (
    | { kind: 'street'; street: number; price: number; /** ohne Haus, 1–4 Häuser, Hotel */ rent: number[] }
    | { kind: 'station' | 'works'; price: number }
    | { kind: 'tax'; amount: number }
    | { kind: 'go' | 'jail' | 'park' | 'arrest' | 'funk' | 'post' }
  );

const street = (group: number, price: number, rent: number[], icon: string, name: string, info: string): Field => ({ kind: 'street', street: group, price, rent, icon, name, info });
const station = (name: string, info: string): Field => ({ kind: 'station', price: STATION_PRICE, icon: '🚆', name, info });
const works = (icon: string, name: string, info: string): Field => ({ kind: 'works', price: WORKS_PRICE, icon, name, info });
const funk: Field = { kind: 'funk', name: 'Tratschfunk', icon: '📻', info: 'Frau Novak und Teyze Ayşe wissen alles. Und erzählen es weiter.' };
const post: Field = { kind: 'post', name: 'Hauspost', icon: '📬', info: 'Im Stiegenhaus hängt wieder ein Zettel. Mal gut, mal weniger gut.' };

/** Alle Orte gibt es wirklich, nur die Sprüche sind erfunden. Der Weg führt durch Linz nach Wien. */
export const FIELDS: Field[] = [
  { kind: 'go', name: 'Urfahraner Markt', icon: '🎪', info: `Blasmusik trifft Davul. Beim Erreichen oder Überqueren bekommst du ${GO_MONEY} Schilira.` },
  street(0, 60, [2, 10, 30, 90, 160, 250], '🌳', 'Bindermichl', 'Unten fährt die Autobahn, oben im Park läuft das Tavla-Turnier.'),
  post,
  street(0, 60, [4, 20, 60, 180, 320, 450], '☀️', 'solarCity', 'Hier kocht sogar der Çay mit Sonnenenergie.'),
  { kind: 'tax', amount: 200, name: 'Neues Rathaus Linz', icon: '🏛️', info: 'Bitte Nummer ziehen. Die Gebühr beträgt 200 Schilira.' },
  station('Linz Hauptbahnhof', 'Die steinernen Löwen warten schon länger auf den Anschlusszug.'),
  street(1, 100, [6, 30, 90, 270, 400, 550], '🤖', 'Ars Electronica Center', 'Der Roboter dreht den Kebabspieß. Aber nur in Lila.'),
  funk,
  street(1, 100, [6, 30, 90, 270, 400, 550], '🐉', 'Grottenbahn', 'Zwerge, Märchen und ein Drache, der auch Simit nimmt.'),
  street(1, 120, [8, 40, 100, 300, 450, 600], '⛪', 'Pöstlingberg', 'Zu Fuß rauf nur für Leute, die vorher Baklava hatten.'),
  { kind: 'jail', name: 'Häfn', icon: '🔒', info: 'Wer nur vorbeischaut, ist zu Besuch. Wer sitzt, braucht einen Pasch, eine Freikarte oder 50 Schilira.' },
  street(2, 140, [10, 50, 150, 450, 625, 750], '🏊', 'Pichlinger See', 'Die Oma schwimmt, der Opa grillt, und die Köfte reichen für das ganze Ufer.'),
  works('⚡', 'Kraftwerk Abwinden-Asten', 'Die Donau macht Strom, und niemand sagt Danke.'),
  street(2, 140, [10, 50, 150, 450, 625, 750], '🧺', 'Donaulände', 'Eine Decke, zwölf Leute, dreizehn Thermoskannen Çay.'),
  street(2, 160, [12, 60, 180, 500, 700, 900], '🌵', 'Botanischer Garten Linz', 'Der Kaktus blüht einmal im Jahr. Teyze war gestern da.'),
  station('Wien Westbahnhof', 'Der Zug nach Linz fährt gleich. Gleich ist ein dehnbarer Begriff.'),
  street(3, 180, [14, 70, 200, 550, 750, 950], '🛍️', 'Landstraße', 'Nur schnell Socken kaufen. Drei Stunden später: sieben Sackerl.'),
  post,
  street(3, 180, [14, 70, 200, 550, 750, 950], '🔔', 'Mariendom', 'Fast so hoch wie der Steffl. Aber bitte nicht in Wien erwähnen.'),
  street(3, 200, [16, 80, 220, 600, 800, 1000], '⛲', 'Hauptplatz', 'Linzer Torte links, Künefe rechts. Beide schauen dich an.'),
  { kind: 'park', name: 'Museumsquartier', icon: '⛱️', info: 'Willkommen in Wien! Setz dich her, hier passiert gar nichts.' },
  street(4, 220, [18, 90, 250, 700, 875, 1050], '☕', 'Yppenplatz', 'Menemen oder Eierspeis? Darüber sind schon Freundschaften zerbrochen.'),
  funk,
  street(4, 220, [18, 90, 250, 700, 875, 1050], '💍', 'Thaliastraße', 'Brautkleid, Goldschmuck, Anzug. Die 800 Gäste wohnen gleich ums Eck.'),
  street(4, 240, [20, 100, 300, 750, 925, 1100], '🍉', 'Brunnenmarkt', 'Die Melone wird erst geklopft, dann gelobt, dann gefeilscht.'),
  station('Wien Meidling', 'Hier rollt das L länger als der Zug.'),
  street(5, 260, [22, 110, 330, 800, 975, 1150], '🫒', 'Naschmarkt', 'Eine Olive kosten, mit drei Kilo Schafskäse heimgehen.'),
  street(5, 260, [22, 110, 330, 800, 975, 1150], '🌷', 'Türkenschanzpark', 'Beim Yunus-Emre-Brunnen wird aus jedem Jogger ein Dichter.'),
  works('💧', 'Wasserturm Favoriten', 'Hochquellwasser für den Tee. Alles andere wäre eine Beleidigung.'),
  street(5, 280, [24, 120, 360, 850, 1025, 1200], '🎡', 'Wiener Prater', 'Vom Riesenrad sieht man bis Üsküdar. Bei gutem Willen.'),
  { kind: 'arrest', name: 'Ab in den Häfn', icon: '🚓', info: 'Ohne Fahrschein in der Bim erwischt. Es geht direkt in den Häfn.' },
  street(6, 300, [26, 130, 390, 900, 1100, 1275], '🎼', 'Karlskirche', 'Der Teich davor ist im Winter ein Eisplatz und im Sommer eine Meinung.'),
  street(6, 300, [26, 130, 390, 900, 1100, 1275], '🕊️', 'Graben', 'Schaufenster schauen ist gratis. Alles andere nicht.'),
  post,
  street(6, 320, [28, 150, 450, 1000, 1200, 1400], '💒', 'Stephansdom', '343 Stufen auf den Turm. Oben wünscht man sich einen Çay-Lieferdienst.'),
  station('Wien Hauptbahnhof', 'Von hier fährt der Nachtzug. Teyze hat Essen für vier Tage dabei.'),
  funk,
  street(7, 350, [35, 175, 500, 1100, 1300, 1500], '🎻', 'Hofburg', 'Ballsaison: erst Walzer, dann Halay, dann Gulaschsuppe.'),
  { kind: 'tax', amount: 100, name: 'Parkpickerl', icon: '🅿️', info: 'Ein Kleber für die Windschutzscheibe um 100 Schilira.' },
  street(7, 400, [50, 200, 600, 1400, 1700, 2000], '🏰', 'Schloss Schönbrunn', '1441 Zimmer und trotzdem kein freier Parkplatz.'),
];

/**
 * money: von/an die Bank. each: von jeder anderen Person (negativ = an sie). to: vorrücken auf dieses Feld. back: Felder zurück.
 * next: zum nächsten Bahnhof (doppelte Miete) oder Werk (zehnfacher Wurf). repairs: Kosten je Haus und Hotel. free: Freikarte. jail: Häfn.
 */
export interface Card {
  text: string;
  money?: number;
  each?: number;
  to?: number;
  back?: number;
  next?: 'station' | 'works';
  repairs?: [house: number, hotel: number];
  free?: true;
  jail?: true;
}
export const DECKS: Record<'funk' | 'post', Card[]> = {
  funk: [
    { text: 'Heute gibt es Freibier am Urfahraner Markt. Lauf!', to: 0 },
    { text: 'Am Brunnenmarkt sind die Melonen halb so teuer. Rück vor.', to: 24 },
    { text: 'Im Pichlinger See ist das Wasser warm. Rück vor.', to: 11 },
    { text: 'Du hast den Reisepass am Linzer Hauptbahnhof vergessen. Rück vor.', to: 5 },
    { text: 'Schönbrunn sucht jemanden, der die Kebabs für den Sommerball grillt. Rück vor.', to: 39 },
    { text: 'Die Bim fällt aus. Rück vor zum nächsten Bahnhof und zahl dort die doppelte Miete.', next: 'station' },
    { text: 'Der Schienenersatzverkehr fährt auch nicht. Rück vor zum nächsten Bahnhof und zahl dort die doppelte Miete.', next: 'station' },
    { text: 'Stromausfall beim Teekochen! Rück vor zum nächsten Werk. Miete ist dort das Zehnfache des Wurfs.', next: 'works' },
    { text: 'Dein Kebab gewinnt am Opernball den ersten Preis.', money: 150 },
    { text: 'Ein Reiseblog lobt deine Melange mit Baklava.', money: 50 },
    { text: 'Der Neffe kennt jemanden bei der Justiz: eine Freikarte aus dem Häfn.', free: true },
    { text: 'Du hast den Regenschirm im Kaffeehaus vergessen. Geh drei Felder zurück.', back: 3 },
    { text: 'Du hast um drei in der Früh Davul gespielt. Ab in den Häfn!', jail: true },
    { text: 'Das Dach ist undicht. Du zahlst 25 je Haus und 100 je Hotel.', repairs: [25, 100] },
    { text: 'Der Fiaker stand im Halteverbot.', money: -15 },
    { text: 'Du gibst eine Runde Ayran gespritzt aus.', each: -50 },
  ],
  post: [
    { text: 'Der Hausmeister hat dein Paket am Urfahraner Markt abgegeben. Rück vor.', to: 0 },
    { text: 'Die Bank hat sich verrechnet, und zwar zu deinen Gunsten.', money: 200 },
    { text: 'Der Kebabspieß dreht durch. Reparatur!', money: -50 },
    { text: 'Du verkaufst einen fliegenden Teppich. Er fliegt nicht.', money: 50 },
    { text: 'Die Hausverwaltung schuldet dir einen Gefallen: eine Freikarte aus dem Häfn.', free: true },
    { text: 'Du hast dreimal den Müll falsch getrennt. Ab in den Häfn!', jail: true },
    { text: 'Oma hat zu Bayram mehr eingesteckt als sonst.', money: 100 },
    { text: 'Das Finanzamt schickt Geld zurück. Rahme den Brief ein.', money: 20 },
    { text: 'Du hast Geburtstag, alle legen zusammen.', each: 10 },
    { text: 'Fördergeld für dein Balkonkisterl mit Tulpen.', money: 100 },
    { text: 'Du hast dir beim Halay den Zeh gebrochen. Spitalsgebühr.', money: -100 },
    { text: 'Oma findet dich zu dünn: Großeinkauf!', money: -50 },
    { text: 'Deine Linzer Torte mit Pistazien wird ein Hit.', money: 25 },
    { text: 'Die Straße wird saniert. Du zahlst 40 je Haus und 115 je Hotel.', repairs: [40, 115] },
    { text: 'Zweiter Platz beim Tavla-Turnier.', money: 10 },
    { text: 'Tante Fatma verkauft ihr Gold und denkt an dich.', money: 100 },
  ],
};
