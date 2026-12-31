import type { AnyGame } from '@spiele/game-sdk';
import { blackjack } from './blackjack/logic.ts';
import { canakOkey } from './canak-okey/logic.ts';
import { domino } from './domino/logic.ts';
import { letzteKarte } from './letzte-karte/logic.ts';
import { ludo } from './ludo/logic.ts';
import { meinKiez } from './mein-kiez/logic.ts';
import { redZeigMal } from './red-zeig-mal/logic.ts';
import { schiffeVersenken } from './schiffe-versenken/logic.ts';
import { stadtLandFluss } from './stadt-land-fluss/logic.ts';
import { vierGewinnt } from './vier-gewinnt/logic.ts';
import { werBinIch } from './wer-bin-ich/logic.ts';
import { zeichnenRaten } from './zeichnen-raten/logic.ts';

/** Zentrale Liste der Spielregeln (Server). Neues Spiel: importieren und hier eintragen. */
export const games: AnyGame[] = [vierGewinnt, letzteKarte, stadtLandFluss, schiffeVersenken, ludo, domino, meinKiez, canakOkey, zeichnenRaten, blackjack, redZeigMal, werBinIch];
