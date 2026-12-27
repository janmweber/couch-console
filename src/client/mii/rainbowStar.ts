type Point = readonly [x: number, y: number];

const tip: Point[] = [[0, 6], [2, 4], [2/3, 4], [0, 14/3], [-2/3, 4], [-2, 4]];
const bar: Point[] = [
  [-2, 4], [-2/3, 4], [-5/3, 3], [5/3, 3], [2/3, 4], [2, 4],
  [3, 3], [9, 3], [8, 2], [20/3, 2], [7, 7/3], [11/3, 7/3], [4, 2],
  [8/3, 2], [7/3, 7/3], [-7/3, 7/3], [-8/3, 2],
  [-4, 2], [-11/3, 7/3], [-7, 7/3], [-20/3, 2], [-8, 2], [-9, 3], [-3, 3],
];
const flank: Point[] = [[8, 2], [6, 0], [14/3, 0], [8/3, 2], [4, 2], [16/3, 2/3], [20/3, 2]];
const flanks = [flank, flank.map(([x, y]): Point => [-x, y])];

// Die Farbstreifen bilden zwei überlagerte Dreiecksumrisse mit offenen Zwischenräumen.
// Die Koordinaten haben Radius 1, positives y zeigt nach oben.
export const rainbowStarBands = [
  { color: "#e60000", polygons: [tip], direction: 1 },
  { color: "#ff8c00", polygons: [bar], direction: 1 },
  { color: "#ffed00", polygons: flanks, direction: 1 },
  { color: "#008526", polygons: flanks, direction: -1 },
  { color: "#004dff", polygons: [bar], direction: -1 },
  { color: "#750787", polygons: [tip], direction: -1 },
].map(({ color, polygons, direction }) => ({
  color,
  polygons: polygons.map((polygon) => polygon.map(([x, y]): Point => [x * Math.sqrt(3) / 18, y * direction / 6])),
}));
