import type { GameClient } from '@spiele/game-sdk';
import { texts as blackjackTexts } from './blackjack/texts.ts';
import blackjackThumb from './blackjack/thumbnail.svg';
import { texts as okeyTexts } from './canak-okey/texts.ts';
import okeyThumb from './canak-okey/thumbnail.svg';
import { texts as dominoTexts } from './domino/texts.ts';
import dominoThumb from './domino/thumbnail.svg';
import { texts as letzteKarteTexts } from './letzte-karte/texts.ts';
import letzteKarteThumb from './letzte-karte/thumbnail.svg';
import { texts as ludoTexts } from './ludo/texts.ts';
import ludoThumb from './ludo/thumbnail.svg';
import { texts as kiezTexts } from './mein-kiez/texts.ts';
import kiezThumb from './mein-kiez/thumbnail.svg';
import { texts as redTexts } from './red-zeig-mal/texts.ts';
import redThumb from './red-zeig-mal/thumbnail.svg';
import { texts as werTexts } from './wer-bin-ich/texts.ts';
import werThumb from './wer-bin-ich/thumbnail.svg';
import { texts as schiffeTexts } from './schiffe-versenken/texts.ts';
import schiffeThumb from './schiffe-versenken/thumbnail.svg';
import { texts as stadtLandFlussTexts } from './stadt-land-fluss/texts.ts';
import stadtLandFlussThumb from './stadt-land-fluss/thumbnail.svg';
import { texts as vierGewinntTexts } from './vier-gewinnt/texts.ts';
import vierGewinntThumb from './vier-gewinnt/thumbnail.svg';
import { texts as zeichnenTexts } from './zeichnen-raten/texts.ts';
import zeichnenThumb from './zeichnen-raten/thumbnail.svg';

/** Zentrale Liste der Spieloberflächen (Browser). Der Schlüssel ist die Spiel-ID. */
export const gameClients: Record<string, GameClient> = {
  'vier-gewinnt': { thumbnail: vierGewinntThumb, texts: vierGewinntTexts, load: () => import('./vier-gewinnt/Board.tsx') },
  'letzte-karte': { thumbnail: letzteKarteThumb, texts: letzteKarteTexts, load: () => import('./letzte-karte/Board.tsx') },
  'stadt-land-fluss': { thumbnail: stadtLandFlussThumb, texts: stadtLandFlussTexts, load: () => import('./stadt-land-fluss/Board.tsx') },
  'schiffe-versenken': { thumbnail: schiffeThumb, texts: schiffeTexts, load: () => import('./schiffe-versenken/Board.tsx') },
  ludo: { thumbnail: ludoThumb, texts: ludoTexts, load: () => import('./ludo/Board.tsx') },
  domino: { thumbnail: dominoThumb, texts: dominoTexts, load: () => import('./domino/Board.tsx') },
  'mein-kiez': { thumbnail: kiezThumb, texts: kiezTexts, load: () => import('./mein-kiez/Board.tsx') },
  'canak-okey': { thumbnail: okeyThumb, texts: okeyTexts, load: () => import('./canak-okey/Board.tsx') },
  'zeichnen-raten': { thumbnail: zeichnenThumb, texts: zeichnenTexts, load: () => import('./zeichnen-raten/Board.tsx') },
  blackjack: { thumbnail: blackjackThumb, texts: blackjackTexts, load: () => import('./blackjack/Board.tsx') },
  'red-zeig-mal': { thumbnail: redThumb, texts: redTexts, load: () => import('./red-zeig-mal/Board.tsx') },
  'wer-bin-ich': { thumbnail: werThumb, texts: werTexts, load: () => import('./wer-bin-ich/Board.tsx') },
};
