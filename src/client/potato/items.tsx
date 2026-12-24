// Heiße Kartoffel: 24 eigene Bilder für „Finde den Gegenstand“. Flach, wenige Farben, dunkle Kontur.
import { items, type ItemId } from "../../shared/potato.ts";

const ink = "#2a1208";
// Fläche mit Kontur: [Füllung, Pfad]. Strich mit Kontur: [Farbe, Pfad, Breite].
type Part = readonly [color: string, d: string, width?: number];

const oval = (x: number, y: number, rx: number, ry = rx) =>
  `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`;

const red = "#e5383b",
  blue = "#3b82e6",
  gold = "#ffc52e",
  green = "#36a85c",
  brown = "#a8672f",
  white = "#fffaf0",
  gray = "#c3ccd4",
  dark = "#3d3554",
  pink = "#ff8fb8";

const art: Record<ItemId, readonly Part[]> = {
  regenschirm: [
    [brown, "M50 46V78a10 10 0 0 1-20 0", 5],
    [red, "M8 52A42 42 0 0 1 92 52Q81 42 71 52Q61 42 50 52Q39 42 29 52Q19 42 8 52Z"],
    [gold, "M50 10Q30 24 29 52Q39 42 50 52Q61 42 71 52Q70 24 50 10Z"],
  ],
  gitarre: [
    [brown, rect(44, 12, 12, 42)],
    [dark, rect(40, 4, 20, 14)],
    ["#f08c2e", "M50 42C34 38 27 53 36 62C20 69 24 95 50 95C76 95 80 69 64 62C73 53 66 38 50 42Z"],
    [dark, oval(50, 64, 8)],
    [dark, "M39 82H61", 4],
  ],
  rakete: [
    [gold, "M41 70Q50 104 59 70Z"],
    [red, "M36 48L18 74L37 70ZM64 48L82 74L63 70Z"],
    [white, "M50 5C67 20 69 48 63 72H37C31 48 33 20 50 5Z"],
    [red, "M50 5C59 13 64 21 65.5 30H34.5C36 21 41 13 50 5Z"],
    [blue, oval(50, 46, 8)],
  ],
  schluessel: [
    [gold, "M44 44H92V66H82V56H74V64H64V56H44Z"],
    [gold, oval(28, 50, 21)],
    [white, oval(25, 50, 9)],
  ],
  banane: [
    [gold, "M20 14L32 10C31 42 52 64 86 66L88 79C48 94 12 62 20 14Z"],
    [brown, "M20 14L22 5L31 4L32 10Z"],
    [brown, "M86 66L94 68L93 77L88 79Z"],
  ],
  fahrrad: [
    [dark, oval(23, 66, 18), 4],
    [dark, oval(77, 66, 18), 4],
    [red, "M23 66L39 38H66L49 66ZM66 38L77 66M39 38L49 66", 5],
    [dark, "M66 38L62 24H75M31 32H46", 5],
  ],
  brille: [
    [dark, "M10 48L3 36M90 48L97 36M45 50Q50 43 55 50", 6],
    ["#a9dcff", oval(27, 54, 19)],
    ["#a9dcff", oval(73, 54, 19)],
  ],
  kaktus: [
    [green, "M41 60H31a10 10 0 0 1-10-10V38a6 6 0 0 1 12 0V48H41ZM59 52H67V32a6 6 0 0 1 12 0V54a10 10 0 0 1-10 10H59Z"],
    [green, "M39 78V20a11 11 0 0 1 22 0V78Z"],
    [pink, oval(50, 10, 7)],
    ["#d9713c", "M29 72H71L64 95H36Z"],
  ],
  anker: [
    [blue, oval(50, 14, 8), 6],
    [blue, "M50 24V88M32 38H68M14 58Q18 87 50 88Q82 87 86 58", 8],
    [blue, "M6 68L14 52L26 64ZM94 68L86 52L74 64Z"],
  ],
  trommel: [
    [red, "M14 44V76a36 14 0 0 0 72 0V44Z"],
    [gold, "M18 54L32 86L46 60L56 89L68 60L82 80", 3],
    [white, oval(50, 44, 36, 14)],
    [brown, "M20 6L48 40M82 8L56 42", 5],
  ],
  leiter: [
    [brown, "M31 24H69M29 42H71M27 60H73M25 78H75", 6],
    [brown, "M33 6L23 95M67 6L77 95", 7],
  ],
  schere: [
    [red, oval(30, 78, 13), 7],
    [red, oval(70, 78, 13), 7],
    [gray, "M37 70L68 5L78 10L49 66ZM63 70L32 5L22 10L51 66Z"],
    [dark, oval(50, 54, 4)],
  ],
  teekanne: [
    [blue, "M24 48Q3 44 7 62Q11 76 26 74", 7],
    [blue, "M70 54L90 32L97 40L78 74Z"],
    [blue, oval(49, 62, 30, 25)],
    [gold, "M29 42Q49 24 69 42Z"],
    [gold, oval(49, 27, 6)],
  ],
  schneemann: [
    [brown, "M26 62L7 46M74 62L93 46", 4],
    [white, oval(50, 72, 25, 23)],
    [white, oval(50, 36, 18)],
    [dark, "M30 21H70V26H30ZM39 3H61V21H39Z"],
    ["#ff8a1f", "M50 35L70 40L50 43Z"],
    [ink, `${oval(43, 32, 1.5)}${oval(57, 32, 1.5)}${oval(50, 64, 2)}${oval(50, 77, 2)}`],
  ],
  ballon: [
    [ink, "M36 62L42 80M64 62L58 80", 2],
    [red, "M50 4C86 4 92 38 64 66H36C8 38 14 4 50 4Z"],
    [gold, "M50 4C66 20 65 46 57 66H43C35 46 34 20 50 4Z"],
    [brown, rect(39, 79, 22, 17)],
  ],
  pilz: [
    [white, "M39 50H61L66 90Q50 98 34 90Z"],
    [red, "M8 56Q10 10 50 10Q90 10 92 56Q50 68 8 56Z"],
    [white, `${oval(31, 36, 7)}${oval(58, 25, 7)}${oval(74, 45, 6)}${oval(49, 48, 5)}`],
  ],
  wecker: [
    [dark, "M28 84L20 95M72 84L80 95", 6],
    [gold, oval(26, 20, 13)],
    [gold, oval(74, 20, 13)],
    ["#27b3a4", oval(50, 55, 36)],
    [white, oval(50, 55, 25)],
    [ink, "M50 55V38M50 55L63 61", 4],
  ],
  segelboot: [
    [brown, "M50 6V70", 5],
    [white, "M56 10L88 62H56Z"],
    [red, "M44 20L16 62H44Z"],
    [blue, "M7 69H93L79 92H23Z"],
  ],
  zylinder: [
    [dark, oval(50, 82, 45, 11)],
    [dark, "M26 80L21 16H79L74 80Q50 89 26 80Z"],
    [red, "M24.5 60Q50 69 75.5 60L74 78Q50 87 26 78Z"],
    ["#6b5f8c", oval(50, 16, 29, 8)],
  ],
  kamera: [
    [dark, "M31 32L38 17H62L69 32Z"],
    [dark, "M8 30H92V84H8Z"],
    [gray, oval(50, 57, 22)],
    [blue, oval(50, 57, 13)],
    [gold, rect(74, 37, 12, 9)],
  ],
  hammer: [
    [brown, rect(42, 34, 14, 61)],
    [gray, "M16 12H64Q82 13 92 32Q78 28 66 40H16Z"],
  ],
  donut: [
    ["#dda15a", oval(50, 50, 43)],
    [pink, "M50 12C78 10 94 34 86 56C80 73 69 66 61 79C51 92 40 78 29 79C12 70 10 52 15 38C20 20 34 14 50 12Z"],
    [white, oval(50, 50, 13)],
    [gold, "M28 36L34 30M66 26L73 30M72 56L77 50", 4],
    [blue, "M44 24L51 26M26 58L31 63M60 70L66 66", 4],
  ],
  zahnbuerste: [
    [blue, "M12 90L88 14", 11],
    [white, "M58 30L80 8L70 0L48 20Z"],
  ],
  eistuete: [
    ["#e6a653", "M26 50H74L50 97Z"],
    [brown, "M38 53L58 80M62 53L42 80", 2],
    [pink, "M20 48a30 30 0 0 1 60 0Q72 60 63 51Q55 62 47 51Q38 62 31 51Q24 58 20 48Z"],
    [red, oval(50, 13, 8)],
  ],
};

export function ItemArt({ id }: { id: ItemId }) {
  return (
    <svg className="pt-item" viewBox="-3 -3 106 106" role="img" aria-label={items[id]}>
      <g strokeLinejoin="round" strokeLinecap="round">
        {art[id].map(([color, d, width], i) =>
          width ? (
            <g key={i} fill="none">
              <path d={d} stroke={ink} strokeWidth={width + 5} />
              <path d={d} stroke={color} strokeWidth={width} />
            </g>
          ) : (
            <path key={i} d={d} fill={color} stroke={ink} strokeWidth="3" />
          ),
        )}
      </g>
    </svg>
  );
}
