import { circle, curve, ellipse, hole, mirror, poly, rect, ring, stroke, tube, type Drawing, type Layer } from "./draw.ts";

// Punkt auf einem Kreis um die Mitte 500/500, Winkel in Grad.
const polar = (r: number, angle: number) => {
  const a = (angle * Math.PI) / 180;
  return Math.round(500 + r * Math.cos(a)) + "," + Math.round(500 + r * Math.sin(a));
};

const dimples: Layer[] = Array.from({ length: 13 }, (_, row) =>
  Array.from({ length: 12 }, (_, col) => circle(20 + col * 88 + (row % 2) * 44, 26 + row * 78, 25)).join(""),
).map((d) => ({ d, tone: "stone" }));

export const golfball: Drawing = {
  silhouette: circle(500, 500, 500),
  base: "white",
  layers: [
    ...dimples,
    { d: curve("960,320 1010,520 900,820 640,1000 420,1010! 660,900 850,690"), tone: "slate" },
    { d: curve("190,250 290,150 380,120 330,190 240,280"), tone: "white" },
  ],
};

const five = [0, 1, 2, 3, 4].map((i) => -90 + i * 72);
export const fussball: Drawing = {
  silhouette: circle(500, 500, 500),
  base: "white",
  layers: [
    { d: curve("970,340 1010,540 880,850 600,1010 440,1010! 690,880 860,660"), tone: "stone" },
    ...five.map((a): Layer => ({ d: stroke(polar(165, a) + "! " + polar(340, a) + "!"), tone: "ink", line: 14 })),
    ...five.map(
      (a): Layer => ({ d: stroke(polar(410, a + 21) + "! " + polar(385, a + 36) + "! " + polar(410, a + 51) + "!"), tone: "ink", line: 14 }),
    ),
    ...five.map((a): Layer => ({ d: stroke(polar(385, a + 36) + "! " + polar(520, a + 36) + "!"), tone: "ink", line: 14 })),
    { d: poly(five.map((a) => polar(172, a)).join(" ")), tone: "ink" },
    ...five.map(
      (a): Layer => ({ d: poly([polar(335, a), polar(412, a + 21), polar(540, a + 16), polar(540, a - 16), polar(412, a - 21)].join(" ")), tone: "ink" }),
    ),
  ],
};

export const kreditkarte: Drawing = {
  silhouette: rect(0, 0, 1000, 631, 38),
  base: "sea",
  layers: [
    { d: curve("420,0! 1000,0! 1000,631! 700,631! 780,420 640,190"), tone: "slate" },
    { d: rect(86, 210, 140, 106, 18), tone: "ochre" },
    { d: stroke("86,263! 226,263!") + stroke("133,210! 133,316!") + stroke("180,210! 180,316!"), tone: "ink", line: 6 },
    { d: stroke("268,222 292,263 268,304") + stroke("296,206 328,263 296,320"), tone: "white", line: 11 },
    { d: [86, 290, 494, 698].map((x) => [0, 1, 2, 3].map((i) => rect(x + i * 40, 382, 26, 44, 5)).join("")).join(""), tone: "white" },
    { d: rect(86, 520, 330, 30, 6) + rect(494, 470, 110, 22, 6), tone: "stone" },
    { d: circle(810, 540, 56), tone: "rust" },
    { d: circle(880, 540, 56), tone: "ochre" },
    { d: rect(86, 76, 210, 44, 8), tone: "white" },
  ],
};

export const waschmaschine: Drawing = {
  silhouette: rect(0, 0, 706, 1000, 16),
  base: "white",
  layers: [
    { d: rect(0, 0, 706, 158), tone: "stone" },
    { d: rect(34, 34, 206, 90, 10), tone: "white" },
    { d: rect(70, 96, 134, 12, 6), tone: "slate" },
    { d: circle(352, 79, 46), tone: "slate" },
    { d: circle(352, 79, 34), tone: "white" },
    { d: rect(347, 47, 10, 30), tone: "ink" },
    { d: rect(446, 44, 150, 70, 8), tone: "ink" },
    { d: rect(468, 66, 60, 26, 4), tone: "sea" },
    { d: circle(636, 62, 14) + circle(636, 98, 14), tone: "rust" },
    { d: stroke("0,158! 706,158!"), tone: "ink", line: 8 },
    { d: circle(353, 540, 262), tone: "stone" },
    { d: circle(353, 540, 222), tone: "slate" },
    { d: circle(353, 540, 178), tone: "ink" },
    { d: curve("190,560 270,520 353,560 440,520 516,565 490,650 420,704 353,718 280,702 215,650"), tone: "sea" },
    { d: curve("240,470 290,405 360,388 330,430 280,490"), tone: "stone" },
    { d: rect(588, 505, 40, 76, 14), tone: "ink" },
    { d: stroke("0,868! 706,868!"), tone: "slate", line: 6 },
    { d: rect(548, 898, 110, 68, 8), tone: "stone" },
  ],
};

export const zimmertuer: Drawing = {
  silhouette: rect(0, 0, 433, 1000),
  base: "ochre",
  layers: [
    { d: rect(58, 64, 317, 380) + rect(58, 540, 317, 396), tone: "rust" },
    { d: rect(76, 82, 281, 344) + rect(76, 558, 281, 360), tone: "ochre" },
    { d: rect(108, 114, 217, 280) + rect(108, 590, 217, 296), tone: "white", line: 5 },
    { d: rect(382, 446, 30, 118, 12), tone: "stone" },
    { d: rect(312, 474, 94, 17, 8), tone: "ink" },
    { d: circle(397, 532, 7), tone: "ink" },
    { d: rect(0, 118, 13, 66) + rect(0, 816, 13, 66), tone: "slate" },
  ],
};

// Kleine Scheiben rund um die Mitte, etwa für Sterne.
const studs = (count: number, r: number, size: number) =>
  Array.from({ length: count }, (_, i) => {
    const [x, y] = polar(r, -90 + (i * 360) / count).split(",").map(Number);
    return circle(x, y, size);
  }).join("");

export const euromuenze: Drawing = {
  silhouette: circle(500, 500, 500),
  base: "ochre",
  layers: [
    { d: curve("960,320 1010,520 900,820 640,1000 420,1010! 660,900 850,690"), tone: "rust" },
    { d: circle(500, 500, 352), tone: "stone" },
    { d: ring(500, 500, 352, 338), tone: "slate" },
    { d: studs(12, 426, 17), tone: "white" },
    // Stilisierte Landkarte rechts, große Ziffer links
    { d: curve("560,220 640,250 700,230 760,310 720,360 790,420 750,500 790,580 720,640 690,740 620,720 640,620 580,590 600,500 540,450 600,380 560,300"), tone: "slate" },
    { d: poly("300,330 396,262 450,262 450,738 368,738 368,372 322,404"), tone: "ink" },
    { d: stroke("250,800! 520,800!") + stroke("262,838! 500,838!"), tone: "slate", line: 8 },
  ],
};

export const batterie: Drawing = {
  silhouette: mirror(143.5, "143.5,0! 193,0! 193,42! 268,42! 287,62! 287,984! 270,1000! 143.5,1000!"),
  base: "slate",
  layers: [
    { d: rect(90, 0, 107, 42), tone: "stone" },
    { d: rect(0, 42, 287, 270), tone: "ochre" },
    { d: rect(0, 312, 287, 26), tone: "rust" },
    { d: rect(125, 112, 37, 130) + rect(78, 159, 131, 37), tone: "white" },
    { d: stroke("64,650! 108,470! 152,650!") + stroke("84,592! 132,592!") + stroke("148,830! 192,650! 236,830!") + stroke("168,772! 216,772!"), tone: "white", line: 17 },
    { d: rect(96, 890, 95, 17, 5), tone: "stone" },
    { d: rect(0, 952, 287, 48), tone: "stone" },
    { d: rect(34, 56, 30, 888), tone: "white", line: 6 },
  ],
};

const sticker: readonly Layer["tone"][] = ["rust", "white", "sea", "ochre", "rust", "ochre", "white", "sea", "slate"];
export const zauberwuerfel: Drawing = {
  silhouette: rect(0, 0, 1000, 1000, 70),
  base: "ink",
  layers: sticker.map((tone, i): Layer => ({ d: rect(36 + (i % 3) * 316, 36 + Math.floor(i / 3) * 316, 296, 296, 34), tone })),
};

export const schallplatte: Drawing = {
  silhouette: circle(500, 500, 500),
  base: "ink",
  layers: [
    { d: [470, 436, 402, 368, 334, 300, 266, 232].map((r) => ring(500, 500, r, r - 5)).join(""), tone: "slate" },
    { d: curve("500,500! 150,170 250,95 370,45"), tone: "slate" },
    { d: curve("500,500! 850,830 750,905 630,955"), tone: "slate" },
    { d: circle(500, 500, 178), tone: "rust" },
    { d: ring(500, 500, 150, 142), tone: "ochre" },
    { d: rect(420, 390, 160, 26, 6) + rect(446, 590, 108, 18, 5), tone: "white" },
    { d: circle(500, 500, 16), tone: "white" },
  ],
};

export const geige: Drawing = {
  // Liegend, Hals nach rechts, mit Wirbeln und Schnecke
  silhouette: curve(
    "0,175 14,90 60,25 130,0 210,14 270,55 300,80! 318,104 355,112 392,96 400,66! 440,40 500,34 550,60 580,110 590,150! 862,156! 870,126! 886,126! 888,156! 918,150 925,114! 944,114! 946,148 976,140 1000,176 976,212 946,203! 944,237! 925,237! 918,201 888,195! 886,225! 870,225! 862,195! 590,201! 580,241 550,291 500,317 440,311 400,285! 392,255 355,239 318,247 300,271! 270,296 210,337 130,351 60,326 14,261",
  ),
  base: "rust",
  layers: [
    { d: curve("40,175 60,80 130,42 220,56 290,116 370,142 430,80 500,66 548,104 556,175 548,247 500,285 430,271 370,209 290,235 220,295 130,309 60,271"), tone: "ochre" },
    { d: stroke("246,92 280,108 330,100 352,116") + stroke("246,259 280,243 330,251 352,235"), tone: "ink", line: 9 },
    { d: poly("396,160 866,162 866,189 396,191"), tone: "ink" },
    { d: poly("96,146 236,164 236,187 96,205"), tone: "ink" },
    { d: ellipse(52, 232, 26, 52), tone: "ink" },
    { d: rect(282, 116, 14, 119, 4), tone: "white" },
    { d: stroke("232,166! 880,167!") + stroke("232,173! 880,173!") + stroke("232,180! 880,180!") + stroke("232,186! 880,185!"), tone: "stone", line: 2 },
    { d: circle(955, 176, 20), tone: "ochre" },
  ],
};

export const europalette: Drawing = {
  // Längsseite: Deckbrett, drei Klötze, Bodenbrett
  silhouette: rect(0, 0, 1000, 120) + hole(145, 36, 282, 62) + hole(573, 36, 282, 62),
  base: "ochre",
  layers: [
    { d: stroke("0,36! 1000,36!") + stroke("0,98! 1000,98!"), tone: "rust", line: 5 },
    { d: rect(0, 36, 145, 62) + rect(427, 36, 146, 62) + rect(855, 36, 145, 62), tone: "rust" },
    { d: rect(8, 44, 129, 46) + rect(435, 44, 130, 46) + rect(863, 44, 129, 46), tone: "ochre" },
    { d: [30, 115, 300, 455, 545, 700, 885, 970].map((x) => circle(x, 18, 4) + circle(x, 109, 3)).join(""), tone: "slate" },
    { d: stroke("58,54! 42,54! 42,80! 58,80!") + stroke("42,67! 54,67!") + stroke("68,54! 68,80! 84,80! 84,54!") + stroke("94,80! 94,54! 108,54! 108,67! 94,67! 110,80!"), tone: "ink", line: 4 },
    { d: stroke("190,14 260,20 340,12") + stroke("620,22 700,14 800,20"), tone: "rust", line: 2 },
  ],
};

export const telefonzelle: Drawing = {
  silhouette: mirror(180, "180,0 242,14 302,40 328,66! 328,94! 346,94! 346,950! 360,950! 360,1000! 180,1000!"),
  base: "rust",
  layers: [
    { d: rect(58, 106, 244, 48, 5), tone: "white" },
    { d: rect(94, 123, 172, 15, 3), tone: "ink" },
    { d: circle(180, 58, 17), tone: "ochre" },
    { d: rect(50, 178, 260, 690, 6), tone: "ink" },
    { d: Array.from({ length: 8 }, (_, row) => [0, 1, 2].map((col) => rect(60 + col * 82, 188 + row * 84, 76, 76, 4)).join("")).join(""), tone: "sea" },
    { d: stroke("70,330! 190,200!") + stroke("70,370! 130,305!"), tone: "stone", line: 6 },
    { d: rect(296, 500, 12, 66, 4), tone: "ochre" },
    { d: rect(0, 950, 360, 50), tone: "ink" },
  ],
};

export const konzertfluegel: Drawing = {
  // Von der Seite, Deckel geschlossen, Tasten links
  silhouette: poly(
    "0,96 60,96 60,16 76,0 960,0 990,24 1000,80 995,170 976,190 946,190 938,348 946,370 902,370 910,348 902,190 292,190 280,330 302,330 302,370 220,370 220,330 242,330 230,190 135,190 126,348 134,370 90,370 98,348 88,190 60,190 60,136 0,136",
  ),
  base: "ink",
  layers: [
    { d: rect(0, 96, 62, 18), tone: "white" },
    { d: stroke("62,44! 998,44!"), tone: "slate", line: 6 },
    { d: stroke("130,66! 860,66!"), tone: "slate", line: 10 },
    { d: stroke("60,166! 990,166!"), tone: "slate", line: 4 },
    { d: rect(88, 348, 48, 22) + rect(900, 348, 48, 22), tone: "ochre" },
    { d: rect(220, 340, 82, 14, 4), tone: "ochre" },
    { d: stroke("250,190! 250,330!") + stroke("272,190! 272,330!"), tone: "slate", line: 6 },
  ],
};

export const fussballtor: Drawing = {
  silhouette: rect(0, 0, 1000, 333),
  base: "stone",
  layers: [
    { d: Array.from({ length: 24 }, (_, i) => stroke(`${40 + i * 40},0! ${40 + i * 40},333!`)).join(""), tone: "slate", line: 2 },
    { d: Array.from({ length: 8 }, (_, i) => stroke(`0,${40 + i * 40}! 1000,${40 + i * 40}!`)).join(""), tone: "slate", line: 2 },
    { d: rect(0, 0, 1000, 22) + rect(0, 0, 22, 333) + rect(978, 0, 22, 333), tone: "white" },
    { d: stroke("22,333! 22,22! 978,22! 978,333!"), tone: "ink", line: 5 },
    { d: stroke("22,22! 110,100! 110,333!") + stroke("978,22! 890,100! 890,333!") + stroke("110,100! 890,100!"), tone: "slate", line: 5 },
  ],
};

export const legostein: Drawing = {
  // Längsseite eines Achtersteins mit vier Noppen
  silhouette: rect(0, 57, 1000, 302, 6) + [126, 375, 625, 874].map((x) => rect(x - 75, 0, 150, 62, 10)).join(""),
  base: "rust",
  layers: [
    { d: stroke("0,62! 1000,62!"), tone: "ink", line: 6 },
    { d: [126, 375, 625, 874].map((x) => rect(x - 58, 8, 22, 44, 8)).join(""), tone: "ochre" },
    { d: rect(18, 82, 964, 20, 8), tone: "ochre" },
    { d: rect(0, 318, 1000, 41), tone: "ink" },
  ],
};

export const gluehbirne: Drawing = {
  silhouette: mirror(285.5, "285.5,0 440,38 540,140 571,285 545,420 478,530 428,630 415,712! 422,730! 422,925! 368,950! 345,1000! 285.5,1000!"),
  base: "white",
  layers: [
    { d: stroke("240,710! 228,450!") + stroke("331,710! 343,450!"), tone: "slate", line: 10 },
    { d: stroke("228,450 250,405 272,450 286,405 300,450 320,405 343,450"), tone: "ochre", line: 16 },
    { d: curve("90,240 140,130 230,80 200,150 140,230 110,330"), tone: "stone" },
    { d: rect(148, 712, 275, 216), tone: "stone" },
    { d: [752, 800, 848, 896].map((y) => stroke(`140,${y + 12}! 432,${y - 12}!`)).join(""), tone: "slate", line: 14 },
    { d: poly("150,928 421,928 368,952 345,1000 226,1000 203,952"), tone: "ink" },
  ],
};

// Ringabschnitt der Dartscheibe zwischen zwei Radien
const wedge = (inner: number, outer: number, from: number, to: number) =>
  poly([polar(outer, from), polar(outer, (from + to) / 2), polar(outer, to), polar(inner, to), polar(inner, (from + to) / 2), polar(inner, from)].join(" "));
const field = (inner: number, outer: number, parity: number) =>
  Array.from({ length: 10 }, (_, i) => wedge(inner, outer, -99 + (2 * i + parity) * 18, -81 + (2 * i + parity) * 18)).join("");

export const dartscheibe: Drawing = {
  silhouette: circle(500, 500, 500),
  base: "ink",
  layers: [
    { d: field(35, 377, 1), tone: "white" },
    { d: field(220, 237, 0) + field(359, 377, 0), tone: "rust" },
    { d: field(220, 237, 1) + field(359, 377, 1), tone: "sea" },
    { d: circle(500, 500, 37), tone: "sea" },
    { d: circle(500, 500, 16), tone: "rust" },
    { d: ring(500, 500, 380, 374), tone: "stone" },
    { d: Array.from({ length: 20 }, (_, i) => stroke(`${polar(418, -90 + i * 18)}! ${polar(455, -90 + i * 18)}!`)).join(""), tone: "white", line: 12 },
    { d: ring(500, 500, 486, 478), tone: "slate" },
  ],
};

export const einkaufswagen: Drawing = {
  silhouette:
    rect(0, 0, 130, 54, 24) +
    tube(70, 30, 160, 165, 46) +
    poly("130,160 950,160 868,620 240,620") +
    tube(280, 600, 220, 900, 44) +
    tube(760, 600, 820, 900, 44) +
    tube(200, 870, 850, 870, 40) +
    circle(225, 935, 65) +
    circle(820, 935, 65),
  base: "stone",
  layers: [
    { d: Array.from({ length: 9 }, (_, i) => stroke(`${190 + i * 88},165! ${265 + i * 71},615!`)).join(""), tone: "slate", line: 12 },
    { d: stroke("160,300! 925,300!") + stroke("185,440! 900,440!"), tone: "slate", line: 12 },
    { d: stroke("130,172! 950,172!") + stroke("240,608! 868,608!"), tone: "ink", line: 22 },
    { d: tube(280, 600, 220, 900, 44) + tube(760, 600, 820, 900, 44) + tube(200, 870, 850, 870, 40), tone: "slate" },
    { d: rect(0, 0, 130, 54, 24), tone: "rust" },
    { d: circle(225, 935, 65) + circle(820, 935, 65), tone: "ink" },
    { d: circle(225, 935, 22) + circle(820, 935, 22), tone: "white" },
  ],
};

export const basketballkorb: Drawing = {
  // Von vorn: Brett, Ring mit Netz, Mast und Fuß
  silhouette: rect(0, 0, 456, 266, 8) + poly("168,224 288,224 262,345 194,345") + rect(207, 255, 42, 632) + rect(143, 880, 170, 120, 24),
  base: "white",
  layers: [
    { d: stroke("8,8! 448,8! 448,258! 8,258! 8,8!"), tone: "ink", line: 12 },
    { d: stroke("154,226! 154,108! 302,108! 302,226!"), tone: "rust", line: 10 },
    { d: rect(207, 266, 42, 620), tone: "slate" },
    { d: poly("168,234 288,234 262,345 194,345"), tone: "stone" },
    { d: stroke("174,234! 222,345!") + stroke("204,234! 252,345!") + stroke("252,234! 204,345!") + stroke("282,234! 234,345!"), tone: "ink", line: 5 },
    { d: rect(162, 218, 132, 18, 8), tone: "rust" },
    { d: rect(143, 880, 170, 120, 24), tone: "sea" },
    { d: rect(160, 900, 136, 16, 6), tone: "white" },
  ],
};
