// Alle Zeiten der Kneipe in Millisekunden – eine Stelle zum Abstimmen.
export const offlineTurnMs = 30_000; // Frist für Offline-Spieler, wenn die Uhr aus ist
export const forcedMs = 8_000; // Pflichtanklage
export const triggerMs = 10_000; // Abdrücken
export const triggerHoldMs = 800; // Handy: so lange halten
export const forfeitAfterMs = 30_000; // ab dann darf der Host aufgeben lassen

export const dealMs = 2_000;
export const playMs = 800;
export const accuseMs = 1_200;
export const flipMs = 600; // je Karte
export const verdictMs = 1_500;
export const spinMs = 1_500;
export const suspenseMs = [600, 1_800] as const; // zufällig, unabhängig vom Ergebnis
export const clickMs = 1_000;
export const bangMs = 2_500;
export const roundEndMs = 2_000;
export const victoryMs = 3_000;

// Lügen ohne Revolver
export const takeMs = 1_600; // Stapel aufnehmen
export const setMs = 2_000; // Quartett ablegen

// Meilenstein 2: Teufelskarte und Chaos
export const aimMs = 10_000; // Ziel wählen und abdrücken
export const devilMs = 2_400; // Teufel schwebt über dem Tisch, Licht wird rot
export const chaosMs = 2_400; // Chaos-Karte: alle greifen zum Revolver
export const turnToMs = 1_400; // Schütze dreht sich zum Ziel (Beat „aim“)

// Meilenstein 3: Würfelbluff
export const rollMs = 1_800; // alle Becher schütteln
export const bidMs = 700; // Gebot erscheint
export const liftMs = 1_200; // alle Becher heben
export const countMs = 350; // je passendem Würfel
export const drinkMs = 2_000;
export const surviveMs = 1_500;
export const poisonedMs = 2_500;

// Meilenstein 4a: Kugelpoker
export const pokerDealMs = 1_800; // zwei Karten je Platz, Ante
export const betMs = 700; // Setzaktion erscheint
export const boardMs = 1_400; // Gemeinschaftskarten drehen sich um
export const foldMs = 1_100; // Aussteigen
export const loadMs = 250; // je Kugel, die in die Trommel kommt (dazu loadBaseMs)
export const loadBaseMs = 400;
export const showMs = 800; // je Hand am Showdown
