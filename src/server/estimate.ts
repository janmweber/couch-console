export const estimates: [string, number][] = [
  [
    "Wie viele Kilometer beträgt die mittlere Entfernung zwischen Erde und Mond?",
    384400,
  ],
  ["Wie viele Meter lang ist ein Marathon?", 42195],
  ["Wie viele Minuten hat eine Woche?", 10080],
  ["In welchem Jahr fiel die Berliner Mauer?", 1989],
  [
    "Wie viele Kilometer pro Sekunde legt Licht im Vakuum zurück (gerundet)?",
    299792,
  ],
  ["Wie viele Felder hat ein klassisches Schachbrett?", 64],
  ["Wie viele Sekunden hat ein Tag mit 24 Stunden?", 86400],
  ["Wie viele Knochen hat ein erwachsener Mensch üblicherweise?", 206],
  ["Wie viele Meter hoch ist der Eiffelturm inklusive Antenne seit 2022?", 330],
  [
    "Wie viele Zeichen umfasst das griechische Alphabet in der üblichen Zählung?",
    24,
  ],
  [
    "Wie viele Zähne hat das vollständige bleibende Gebiss mit Weisheitszähnen?",
    32,
  ],
  ["Wie viele Kilometer misst der Erdumfang am Äquator (gerundet)?", 40075],
  [
    "Wie viele Minuten dauert ein Fußballspiel inklusive einer kompletten Verlängerung ohne Pausen und Nachspielzeit?",
    120,
  ],
  [
    "Wie viele Punkte ergeben alle Augen auf zwei normalen Spielwürfeln zusammen?",
    42,
  ],
  [
    "Wie viele Sitzplätze hat der Deutsche Bundestag laut Wahlrecht zur Wahl 2025?",
    630,
  ],
  [
    "Wie viele Treppenstufen hat der Kölner Dom bis zur Aussichtsplattform im Südturm?",
    533,
  ],
  ["Wie viele Meter hoch ist die Zugspitze über dem Meeresspiegel?", 2962],
  ["Wie viele Sterne zeigt die Flagge der Europäischen Union?", 12],
  ["In welchem Jahr landeten erstmals Menschen auf dem Mond?", 1969],
  ["Wie viele Seiten hat ein regelmäßiges Ikosaeder (Dreiecksflächen)?", 20],
];

export function nearest(answers: Map<number, number>, target: number) {
  const distances = Array.from(answers, ([seat, value]) => ({
    seat,
    distance: Math.abs(value - target),
  }));
  const best = Math.min(...distances.map((a) => a.distance));
  return new Set(
    distances.filter((a) => a.distance === best).map((a) => a.seat),
  );
}
