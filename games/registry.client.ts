import type { GameClient } from '@spiele/game-sdk';
import okeyThumb from './canak-okey/thumbnail.svg';
import dominoThumb from './domino/thumbnail.svg';
import letzteKarteThumb from './letzte-karte/thumbnail.svg';
import ludoThumb from './ludo/thumbnail.svg';
import kiezThumb from './mein-kiez/thumbnail.svg';
import schiffeThumb from './schiffe-versenken/thumbnail.svg';
import stadtLandFlussThumb from './stadt-land-fluss/thumbnail.svg';
import vierGewinntThumb from './vier-gewinnt/thumbnail.svg';

/** Zentrale Liste der Spieloberflächen (Browser). Der Schlüssel ist die Spiel-ID. */
export const gameClients: Record<string, GameClient> = {
  'vier-gewinnt': { thumbnail: vierGewinntThumb, load: () => import('./vier-gewinnt/Board.tsx') },
  'letzte-karte': { thumbnail: letzteKarteThumb, load: () => import('./letzte-karte/Board.tsx') },
  'stadt-land-fluss': { thumbnail: stadtLandFlussThumb, load: () => import('./stadt-land-fluss/Board.tsx') },
  'schiffe-versenken': { thumbnail: schiffeThumb, load: () => import('./schiffe-versenken/Board.tsx') },
  ludo: { thumbnail: ludoThumb, load: () => import('./ludo/Board.tsx') },
  domino: { thumbnail: dominoThumb, load: () => import('./domino/Board.tsx') },
  'mein-kiez': { thumbnail: kiezThumb, load: () => import('./mein-kiez/Board.tsx') },
  'canak-okey': { thumbnail: okeyThumb, load: () => import('./canak-okey/Board.tsx') },
};
