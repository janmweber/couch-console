import { circle, curve, ellipse, mirror, poly, rect, ring, stroke, tube, type Drawing } from "./draw.ts";

const wheel = (x: number, y: number, r: number) =>
  [
    { d: circle(x, y, r), tone: "ink" },
    { d: circle(x, y, r * 0.6), tone: "stone" },
    { d: circle(x, y, r * 0.24), tone: "slate" },
  ] as const;

export const doppeldecker: Drawing = {
  silhouette: curve(
    "44,0! 956,0! 988,12 1000,44! 1000,476! 834,476! 818,502 762,523 706,502 690,476! 222,476! 206,502 150,523 94,502 78,476! 8,476! 0,466! 0,300! 14,286! 14,40! 24,12",
  ),
  base: "rust",
  layers: [
    { d: rect(0, 206, 1000, 34), tone: "white" },
    { d: [62, 206, 350, 494, 638, 782].map((x) => rect(x, 82, 126, 88, 12)).join("") + rect(924, 82, 60, 88, 12), tone: "stone" },
    { d: [206, 350, 494, 638].map((x) => rect(x, 276, 126, 92, 12)).join(""), tone: "stone" },
    { d: rect(28, 272, 128, 88, 12), tone: "sea" },
    { d: rect(806, 262, 176, 200, 10), tone: "ink" },
    { d: rect(888, 262, 14, 200), tone: "white" },
    { d: rect(806, 448, 194, 28), tone: "slate" },
    { d: rect(230, 180, 440, 20), tone: "ochre" },
    { d: rect(0, 384, 790, 9), tone: "ochre" },
    { d: rect(6, 410, 34, 28, 8), tone: "white" },
    { d: circle(150, 463, 78) + circle(762, 463, 78), tone: "ink" },
    ...wheel(150, 463, 60),
    ...wheel(762, 463, 60),
    { d: rect(14, 0, 986, 26), tone: "stone" },
  ],
};

const frame: readonly (readonly [number, number, number, number])[] = [
  [194, 394, 455, 404],
  [194, 394, 402, 178],
  [455, 404, 384, 112],
  [402, 182, 706, 162],
  [455, 404, 722, 212],
  [694, 112, 728, 222],
  [722, 204, 806, 394],
];
export const fahrrad: Drawing = {
  silhouette:
    ring(194, 394, 194, 172) +
    ring(806, 394, 194, 172) +
    frame.map(([a, b, c, d]) => tube(a, b, c, d, 20)).join("") +
    tube(690, 124, 676, 16, 18) +
    rect(596, 0, 128, 28, 12) +
    rect(312, 88, 142, 28, 12) +
    circle(455, 404, 46) +
    tube(455, 404, 484, 502, 16) +
    rect(446, 492, 80, 20, 6) +
    circle(194, 394, 20) +
    circle(806, 394, 20),
  base: "ink",
  layers: [
    { d: frame.map(([a, b, c, d]) => tube(a, b, c, d, 11)).join(""), tone: "sea" },
    { d: rect(312, 88, 142, 28, 12) + rect(596, 0, 66, 28, 12), tone: "rust" },
    { d: circle(455, 404, 30), tone: "stone" },
    { d: circle(194, 394, 9) + circle(806, 394, 9), tone: "stone" },
  ],
};

export const kaefer: Drawing = {
  silhouette: curve(
    "0,236 12,198 60,150 150,92 250,42 360,10 450,0 540,6 612,32 664,98! 720,108 810,122 890,152 948,200 988,236 1000,268 988,304! 874,304! 864,336 834,360 795,369 756,360 726,336 716,316! 284,316! 274,336 244,360 205,369 166,360 136,336 126,304! 16,304! 2,270",
  ),
  base: "sea",
  layers: [
    { d: curve("334,40 400,24 450,22 450,104! 296,104! 304,70"), tone: "stone" },
    { d: curve("470,22 536,28 590,52 626,104! 470,104!"), tone: "stone" },
    { d: curve("170,108 236,74 278,62 262,104! 190,114"), tone: "slate" },
    { d: stroke("462,22! 462,300!") + stroke("640,110 652,200 636,300"), tone: "ink", line: 5 },
    { d: rect(486, 142, 52, 9, 4), tone: "ink" },
    { d: curve("70,300! 84,226 140,182 214,178 284,212 316,300!"), tone: "slate" },
    { d: curve("682,300! 706,216 774,178 852,186 916,232 940,300!"), tone: "slate" },
    { d: rect(296, 296, 410, 20), tone: "ink" },
    { d: circle(205, 290, 88) + circle(795, 290, 88), tone: "ink" },
    ...wheel(205, 290, 79),
    ...wheel(795, 290, 79),
    { d: circle(918, 210, 22), tone: "white" },
    { d: rect(944, 268, 60, 18, 8) + rect(0, 268, 56, 18, 8), tone: "stone" },
    { d: poly("26,206 44,186 48,222 30,230"), tone: "rust" },
  ],
};

export const diskette: Drawing = {
  silhouette: poly("0,16 16,0 888,0 957,70 957,984 941,1000 16,1000 0,984"),
  base: "slate",
  layers: [
    { d: rect(200, 0, 540, 350, 12), tone: "stone" },
    { d: rect(560, 46, 120, 258, 10), tone: "ink" },
    { d: rect(96, 440, 765, 560, 18), tone: "white" },
    { d: rect(96, 440, 765, 92), tone: "rust" },
    { d: [610, 690, 770, 850].map((y) => stroke(`150,${y}! 808,${y}!`)).join(""), tone: "stone", line: 8 },
    { d: rect(30, 900, 46, 56, 6) + rect(882, 900, 46, 56, 6), tone: "ink" },
    { d: poly("48,104 86,44 124,104"), tone: "stone" },
  ],
};

export const cd: Drawing = {
  silhouette: ring(500, 500, 500, 64),
  base: "stone",
  layers: [
    { d: curve("500,500! 80,240 190,110 330,34"), tone: "sea" },
    { d: curve("500,500! 40,360 80,240"), tone: "ochre" },
    { d: curve("500,500! 920,760 810,890 670,966"), tone: "rust" },
    { d: curve("500,500! 960,640 920,760"), tone: "ochre" },
    { d: curve("500,500! 420,20 560,16"), tone: "white" },
    { d: curve("500,500! 580,980 440,984"), tone: "white" },
    { d: circle(500, 500, 200), tone: "white" },
    { d: ring(500, 500, 200, 188), tone: "slate" },
    { d: ring(500, 500, 120, 104), tone: "stone" },
    { d: ring(500, 500, 480, 474), tone: "slate" },
  ],
};

export const gameboy: Drawing = {
  silhouette: curve("0,22! 22,0! 586,0! 608,22! 608,850! 590,920 520,978 450,1000! 22,1000! 0,978!"),
  base: "stone",
  layers: [
    { d: stroke("0,44! 608,44!") + stroke("56,0! 56,44!") + stroke("552,0! 552,44!"), tone: "slate", line: 6 },
    { d: curve("54,92! 554,92! 554,460! 526,500 470,512! 54,512!"), tone: "slate" },
    { d: rect(134, 140, 340, 310, 6), tone: "sea" },
    { d: circle(94, 250, 11), tone: "rust" },
    { d: rect(196, 226, 90, 90) + rect(316, 300, 60, 60), tone: "ink" },
    { d: rect(70, 530, 220, 18, 6), tone: "slate" },
    { d: rect(118, 600, 62, 184, 10) + rect(57, 661, 184, 62, 10), tone: "ink" },
    { d: circle(476, 650, 48) + circle(372, 706, 48), tone: "rust" },
    { d: tube(196, 868, 258, 840, 26) + tube(308, 868, 370, 840, 26), tone: "slate" },
    { d: [0, 1, 2, 3, 4].map((i) => tube(404 + i * 36, 948, 448 + i * 36, 858, 14)).join(""), tone: "slate" },
  ],
};

export const formel1: Drawing = {
  // Von der Seite, Nase rechts
  silhouette:
    poly("0,0 92,0 98,62 240,68 360,14 420,16 452,52 520,70 562,56 602,72 702,86 862,112 962,132 1000,143 1000,158 896,158 862,142 718,142 640,152 298,152 250,132 92,118 82,60 0,42") +
    circle(186, 107, 65) +
    circle(792, 107, 65),
  base: "rust",
  layers: [
    { d: poly("0,0 92,0 96,42 0,42"), tone: "ink" },
    { d: curve("250,100 400,66 520,86 640,108 620,128 420,120 300,124"), tone: "white" },
    { d: rect(282, 136, 370, 16), tone: "ink" },
    { d: circle(490, 62, 22), tone: "ochre" },
    { d: stroke("452,54 500,30 562,58"), tone: "ink", line: 10 },
    { d: circle(186, 107, 65) + circle(792, 107, 65), tone: "ink" },
    { d: ring(186, 107, 52, 45) + ring(792, 107, 52, 45), tone: "ochre" },
    { d: circle(186, 107, 31) + circle(792, 107, 31), tone: "stone" },
    { d: circle(186, 107, 10) + circle(792, 107, 10), tone: "slate" },
  ],
};

export const seecontainer: Drawing = {
  silhouette: rect(0, 0, 1000, 428, 6),
  base: "rust",
  layers: [
    { d: Array.from({ length: 21 }, (_, i) => rect(40 + i * 36, 40, 17, 348)).join(""), tone: "ochre" },
    { d: stroke("28,28! 816,28! 816,400! 28,400! 28,28!"), tone: "ink", line: 8 },
    { d: rect(816, 28, 156, 372), tone: "rust" },
    { d: stroke("894,28! 894,400!"), tone: "ink", line: 6 },
    { d: [842, 872, 916, 946].map((x) => stroke(`${x},40! ${x},388!`)).join(""), tone: "stone", line: 7 },
    { d: stroke("830,250! 884,250!") + stroke("904,250! 958,250!"), tone: "ink", line: 9 },
    { d: rect(90, 70, 190, 60, 4), tone: "white" },
    { d: rect(108, 92, 150, 16), tone: "ink" },
    { d: rect(0, 0, 40, 30) + rect(960, 0, 40, 30) + rect(0, 398, 40, 30) + rect(960, 398, 40, 30), tone: "ink" },
  ],
};

export const a380: Drawing = {
  // Von der Seite, Nase rechts, Leitwerk links
  silhouette:
    curve("0,172! 34,160! 20,0! 96,0! 232,142! 330,150 700,148 880,154 952,176 1000,222 974,252 898,270 700,276 430,276 200,250 60,204") +
    ellipse(478, 288, 56, 27) +
    ellipse(604, 282, 50, 25) +
    tube(360, 260, 360, 314, 12) +
    circle(345, 314, 17) +
    circle(381, 314, 17) +
    tube(850, 260, 850, 314, 10) +
    circle(850, 314, 17),
  base: "white",
  layers: [
    { d: poly("20,0 96,0 232,142 196,160 62,156"), tone: "sea" },
    { d: stroke("250,186! 890,186!") + stroke("300,226! 880,226!"), tone: "slate", line: 9 },
    { d: poly("920,176 952,180 978,202 930,200"), tone: "ink" },
    { d: poly("380,232 650,240 430,296 300,304"), tone: "stone" },
    { d: ellipse(478, 288, 56, 27) + ellipse(604, 282, 50, 25), tone: "slate" },
    { d: ellipse(530, 288, 10, 24) + ellipse(650, 282, 9, 22), tone: "ink" },
    { d: circle(345, 314, 17) + circle(381, 314, 17) + circle(850, 314, 17), tone: "ink" },
    { d: stroke("60,190 250,240 520,262 900,252"), tone: "stone", line: 6 },
  ],
};

const panel = (x: number, y: number) => rect(x, y, 84, 300);
const panelSpots = [20, 122, 794, 896].flatMap((x) => [[x, 0], [x, 371]]);
export const iss: Drawing = {
  // Von oben: Gitterträger quer, Module längs, acht Sonnensegel
  silhouette:
    rect(0, 318, 1000, 36) +
    panelSpots.map(([x, y]) => panel(x, y) + rect(x + 34, y ? 340 : 290, 16, 40)).join("") +
    rect(466, 110, 68, 480, 30) +
    rect(380, 430, 240, 56, 22) +
    rect(424, 556, 152, 44, 18) +
    rect(292, 340, 70, 190) +
    rect(638, 340, 70, 190),
  base: "stone",
  layers: [
    { d: panelSpots.map(([x, y]) => panel(x, y)).join(""), tone: "ochre" },
    { d: panelSpots.map(([x, y]) => stroke(`${x + 42},${y}! ${x + 42},${y + 300}!`) + [1, 2, 3, 4, 5, 6].map((i) => stroke(`${x},${y + i * 43}! ${x + 84},${y + i * 43}!`)).join("")).join(""), tone: "ink", line: 4 },
    { d: rect(292, 366, 70, 164) + rect(638, 366, 70, 164), tone: "white" },
    { d: stroke("327,366! 327,530!") + stroke("673,366! 673,530!"), tone: "slate", line: 4 },
    { d: rect(466, 110, 68, 480, 30) + rect(380, 430, 240, 56, 22) + rect(424, 556, 152, 44, 18), tone: "white" },
    { d: [180, 260, 360, 420, 500].map((y) => stroke(`466,${y}! 534,${y}!`)).join(""), tone: "slate", line: 6 },
    { d: Array.from({ length: 16 }, (_, i) => stroke(`${i * 64},318! ${i * 64 + 32},354! ${i * 64 + 64},318!`)).join(""), tone: "slate", line: 4 },
  ],
};

export const saturn5: Drawing = {
  silhouette: mirror(80, "80,0! 84,0! 84,90! 96,108! 106,150! 106,296! 128,338! 128,878! 160,948! 160,1000! 134,986! 122,1000! 80,1000!"),
  base: "white",
  layers: [
    { d: stroke("80,0! 80,90!"), tone: "rust", line: 8 },
    { d: rect(54, 150, 52, 30) + rect(30, 300, 100, 38), tone: "ink" },
    { d: rect(32, 340, 24, 150) + rect(80, 340, 24, 150), tone: "ink" },
    { d: rect(32, 604, 96, 40), tone: "ink" },
    { d: rect(32, 830, 24, 120) + rect(80, 830, 24, 120), tone: "ink" },
    { d: [500, 530, 560].map((y) => rect(70, y, 20, 20)).join(""), tone: "rust" },
    { d: stroke("32,500! 128,500!") + stroke("32,720! 128,720!") + stroke("54,230! 106,230!"), tone: "slate", line: 5 },
    { d: rect(0, 948, 160, 52), tone: "slate" },
    { d: rect(108, 340, 20, 540), tone: "stone" },
  ],
};

// Rotorblatt nach oben, um die Nabe gedreht.
const hub = { x: 300, y: 346 };
const blade = (turn: number) => {
  const a = (turn * Math.PI) / 180;
  return [[-14, 0], [-22, -96], [-12, -240], [0, -346], [9, -290], [18, -110], [13, 0]]
    .map(([x, y]) => {
      const rx = hub.x + x * Math.cos(a) - y * Math.sin(a);
      const ry = hub.y + x * Math.sin(a) + y * Math.cos(a);
      return Math.round(rx * 10) / 10 + "," + Math.round(ry * 10) / 10 + "!";
    })
    .join(" ");
};
export const windrad: Drawing = {
  silhouette: [0, 120, 240].map((turn) => poly(blade(turn))).join("") + circle(300, 346, 26) + poly("290,346 310,346 326,1000 274,1000"),
  base: "white",
  layers: [
    { d: poly("300,346 326,1000 300,1000"), tone: "stone" },
    { d: [0, 120, 240].map((turn) => poly(blade(turn))).join(""), tone: "white" },
    { d: rect(285, 0, 30, 34) + rect(285, 56, 30, 24), tone: "rust" },
    { d: circle(300, 346, 26), tone: "stone" },
    { d: circle(300, 346, 10), tone: "slate" },
    { d: rect(291, 964, 18, 36, 8), tone: "ink" },
  ],
};

export const titanic: Drawing = {
  silhouette:
    poly("0,112 990,100 1000,108 962,200 72,200 28,168") +
    rect(128, 80, 724, 34) +
    [300, 420, 540, 660].map((x) => poly(`${x - 12},30 ${x + 24},30 ${x + 36},82 ${x},82`)).join("") +
    tube(182, 112, 170, 0, 5) +
    tube(866, 106, 852, 0, 5),
  base: "ink",
  layers: [
    { d: rect(128, 80, 724, 30), tone: "white" },
    { d: stroke("140,96! 840,96!"), tone: "ink", line: 5 },
    { d: stroke("60,124! 970,114!"), tone: "ochre", line: 4 },
    { d: rect(0, 172, 1000, 30), tone: "rust" },
    { d: Array.from({ length: 38 }, (_, i) => circle(80 + i * 23, 142, 3.5)).join(""), tone: "white" },
    { d: [300, 420, 540, 660].map((x) => poly(`${x - 12},30 ${x + 24},30 ${x + 36},82 ${x},82`)).join(""), tone: "ochre" },
    { d: [300, 420, 540, 660].map((x) => poly(`${x - 12},30 ${x + 24},30 ${x + 27},46 ${x - 9},46`)).join(""), tone: "ink" },
  ],
};

export const smartphone: Drawing = {
  silhouette: rect(0, 0, 485, 1000, 74),
  base: "ink",
  layers: [
    { d: rect(20, 20, 445, 960, 58), tone: "sea" },
    { d: rect(182, 42, 121, 36, 18), tone: "ink" },
    { d: rect(46, 48, 70, 16, 6) + rect(372, 48, 66, 16, 6), tone: "white" },
    { d: rect(140, 150, 205, 80, 14), tone: "white" },
    { d: [0, 1, 2].map((row) => [0, 2].map((col) => rect(52 + col * 101, 420 + row * 116, 78, 78, 20)).join("")).join(""), tone: "white" },
    { d: [0, 1, 2].map((row) => [1, 3].map((col) => rect(52 + col * 101, 420 + row * 116, 78, 78, 20)).join("")).join(""), tone: "ochre" },
    { d: rect(36, 830, 413, 118, 36), tone: "stone" },
    { d: [0, 1, 2, 3].map((col) => rect(56 + col * 98, 850, 78, 78, 20)).join(""), tone: "slate" },
    { d: rect(165, 958, 155, 10, 5), tone: "white" },
  ],
};

export const heissluftballon: Drawing = {
  silhouette:
    mirror(360, "360,0 555,45 685,175 720,335 660,520 530,695 432,815! 418,840! 360,840!") +
    tube(306, 830, 312, 905, 14) + tube(414, 830, 408, 905, 14) + rect(290, 895, 140, 105, 16),
  base: "rust",
  layers: [
    { d: curve("360,0! 500,110 560,340 500,600 410,840! 390,840! 440,600 470,340 430,110"), tone: "ochre" },
    { d: curve("360,0! 290,110 250,340 280,600 330,840! 310,840! 220,600 160,340 220,110"), tone: "ochre" },
    { d: curve("360,0! 392,120 405,340 392,600 372,840! 348,840! 328,600 315,340 328,120"), tone: "white" },
    { d: stroke("20,335 190,395 360,410 530,395 700,335"), tone: "ink", line: 10 },
    { d: rect(302, 815, 116, 25), tone: "ink" },
    { d: poly("360,842 378,876 360,894 342,876"), tone: "ochre" },
    { d: tube(306, 830, 312, 905, 14) + tube(414, 830, 408, 905, 14), tone: "slate" },
    { d: rect(290, 895, 140, 105, 16), tone: "ochre" },
    { d: stroke("292,928! 428,928!") + stroke("292,964! 428,964!") + stroke("337,897! 337,998!") + stroke("383,897! 383,998!"), tone: "ink", line: 6 },
  ],
};

export const zeppelin: Drawing = {
  // Von der Seite, Bug rechts: Rumpf, Leitwerk, Führergondel
  silhouette:
    curve("12,88! 110,46 270,12 500,0 750,8 915,36 1000,86 915,134 750,162 500,170 270,160 110,126") +
    poly("0,14 74,14 190,50 40,80") +
    poly("40,92 190,122 74,166 0,166") +
    rect(722, 156, 92, 29, 12),
  base: "stone",
  layers: [
    { d: stroke("60,66 270,38 500,28 750,34 970,66") + stroke("30,88! 1000,86!") + stroke("60,110 270,134 500,142 750,136 965,108"), tone: "slate", line: 3 },
    { d: [220, 330, 440, 550, 660, 770, 870].map((x) => stroke(`${x},12 ${x + 14},86 ${x},164`)).join(""), tone: "slate", line: 2 },
    { d: poly("0,14 74,14 190,50 40,80") + poly("40,92 190,122 74,166 0,166"), tone: "slate" },
    { d: rect(596, 58, 120, 20, 6), tone: "rust" },
    { d: rect(560, 92, 150, 12, 4), tone: "ink" },
    { d: rect(722, 160, 92, 25, 12), tone: "slate" },
    { d: [736, 754, 772, 790].map((x) => rect(x, 167, 10, 8)).join(""), tone: "white" },
    { d: ellipse(330, 148, 24, 9) + ellipse(520, 154, 24, 9), tone: "ink" },
  ],
};
