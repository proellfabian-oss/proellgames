import type { Texts } from '@spiele/game-sdk/i18n';

/** Deutscher Text -> [Englisch, Türkisch]. Auch Name, Beschreibung, Regeln und Fehlertexte aus logic.ts. */
export const texts: Texts = {
  'Mein Spiel': ['My Game', 'Oyunum'],
  'Kurzer Satz für die Spieleauswahl.': ['A short sentence for the game list.', 'Oyun listesi için kısa bir cümle.'],
  'Eine Regel pro Eintrag.': ['One rule per entry.', 'Her satırda bir kural.'],
  'Diese Zahl wurde schon geraten.': ['This number has already been guessed.', 'Bu sayı zaten tahmin edildi.'],
};
