// classic-table: Holzmaserung für Boden, Holzplatte und Tischrand.
const round = 2 * Math.PI;

// Feine Wellenlinien über die ganze Breite im Streifen ab `y`. Ganze Perioden, damit die Textur sich nahtlos wiederholt.
export function grain(c: CanvasRenderingContext2D, y: number, high: number, seed: number, color: string, lines = 6, wave = 0.05 * high) {
  const wide = c.canvas.width;
  c.strokeStyle = color;
  for (let i = 0; i < lines; i++) {
    const middle = y + ((i + 0.5) / lines) * high;
    c.lineWidth = 1 + ((i * 5 + seed * 3) % 3) * 0.8;
    c.beginPath();
    for (let step = 0; step <= 48; step++) {
      const a = (step / 48) * round;
      c.lineTo((step / 48) * wide, middle + wave * (Math.sin(a * (1 + (seed % 2)) + seed * 2.1 + i * 0.4) + 0.4 * Math.sin(3 * a + i + seed)));
    }
    c.stroke();
  }
}
