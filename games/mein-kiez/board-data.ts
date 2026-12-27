// Spielfeld und Zahlen von „Mein Kiez“. Hier anpassen.
export const ROUNDS = 20;
export const START_MONEY = 800;
export const LAP_BONUS = 150;
/** Miete = Grundmiete × Faktor je Ausbaustufe; doppelt, wenn eine ganze Straße dir gehört. */
export const LEVEL_FACTOR = [1, 3, 5, 8];
export const MAX_LEVEL = LEVEL_FACTOR.length - 1;

export const STREETS = [
  { name: 'Fliederweg', color: '#9a6fb8', price: 60 },
  { name: 'Kanalufer', color: '#3b8fb5', price: 90 },
  { name: 'Marktgasse', color: '#3f9160', price: 120 },
  { name: 'Bahnhofsallee', color: '#c98a1b', price: 150 },
  { name: 'Theaterplatz', color: '#c4553d', price: 190 },
  { name: 'Sternwartenhöhe', color: '#5560a8', price: 240 },
];

export type Field =
  | { kind: 'shop'; name: string; icon: string; street: number }
  | { kind: 'fest' | 'baustelle' | 'park' | 'nachtbus' | 'funk' | 'nebenkosten' | 'flohmarkt'; name: string; icon: string; info: string };

const shop = (street: number, icon: string, name: string): Field => ({ kind: 'shop', street, icon, name });
const funk: Field = { kind: 'funk', name: 'Kiezfunk', icon: '📻', info: 'Eine zufällige Nachricht aus dem Viertel.' };

export const FIELDS: Field[] = [
  { kind: 'fest', name: 'Straßenfest', icon: '🎉', info: `Hier beginnt jede Runde. Beim Erreichen oder Überqueren bekommst du ${LAP_BONUS} Taler.` },
  shop(0, '🥨', 'Kiosk Krümel'),
  shop(0, '🧺', 'Waschsalon Schaumbad'),
  funk,
  shop(0, '🔑', 'Schlüsseldienst Klick'),
  shop(1, '🍦', 'Eisdiele Polarfuchs'),
  shop(1, '🛶', 'Bootsverleih Schilf'),
  { kind: 'baustelle', name: 'Baustelle', icon: '🚧', info: 'Kein Durchkommen: Du setzt einmal aus.' },
  shop(1, '🐟', 'Fischbude Flosse'),
  shop(2, '🌷', 'Blumenstand Tausendschön'),
  funk,
  shop(2, '🧀', 'Käseglocke'),
  shop(2, '🫖', 'Teestube Zimt'),
  { kind: 'nebenkosten', name: 'Nebenkosten', icon: '🧾', info: 'Du zahlst 20 Taler je Laden und 20 je Ausbaustufe.' },
  { kind: 'park', name: 'Stadtpark', icon: '🌳', info: 'Durchatmen. Hier passiert nichts.' },
  shop(3, '🚲', 'Radwerkstatt Speiche'),
  shop(3, '🎸', 'Plattenladen Rille'),
  funk,
  shop(3, '🧳', 'Kofferladen Fernweh'),
  shop(4, '🎬', 'Kino Flimmerkiste'),
  { kind: 'flohmarkt', name: 'Flohmarkt', icon: '🧸', info: 'Du verkaufst Krempel und bekommst das Zehnfache deines Wurfs.' },
  { kind: 'nachtbus', name: 'Nachtbus', icon: '🚌', info: 'Er bringt dich direkt zum Straßenfest.' },
  shop(4, '🎭', 'Kellerbühne'),
  shop(4, '💃', 'Tanzschule Taktlos'),
  funk,
  shop(5, '🔭', 'Sternwarte'),
  shop(5, '🍰', 'Dachcafé Wolke'),
  shop(5, '🎨', 'Galerie Kleckse'),
];

/** money: von/an die Bank. each: von jeder anderen Person (negativ = an sie). steps: vorwärts ziehen. */
export const NEWS: { text: string; money?: number; each?: number; steps?: number }[] = [
  { text: 'Dein Schaufenster gewinnt den Kiezpreis.', money: 100 },
  { text: 'Rohrbruch im Keller!', money: -80 },
  { text: 'Du hast Geburtstag, alle legen zusammen.', each: 25 },
  { text: 'Du gibst eine Runde Limo aus.', each: -20 },
  { text: 'Rückenwind! Du rollst drei Felder weiter.', steps: 3 },
  { text: 'Ein Reiseblog lobt dich.', money: 60 },
  { text: 'Der Tacho war falsch: Bußgeld fürs Lastenrad.', money: -40 },
  { text: 'Du findest Pfandflaschen hinterm Sofa.', money: 30 },
  { text: 'Die Katze hat die Kasse umgeworfen.', money: -25 },
  { text: 'Fördergeld für Fassadengrün.', money: 80 },
];
