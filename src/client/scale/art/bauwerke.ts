import { circle, curve, ellipse, mirror, poly, rect, ring, stroke, tube, type Drawing } from "./draw.ts";

const columns = [206, 324, 430, 554, 660, 778];
export const brandenburgertor: Drawing = {
  silhouette: curve(
    "0,416! 0,230! 14,230! 14,214! 150,214! 150,150! 164,150! 164,112! 372,112! 372,84! 414,84! 410,58 430,36 452,42 470,28 492,40 512,26 530,34 540,0! 552,0! 560,34 578,52 586,84! 628,84! 628,112! 836,112! 836,150! 850,150! 850,214! 986,214! 986,230! 1000,230! 1000,416!",
  ),
  base: "ochre",
  layers: [
    { d: rect(360, 0, 280, 84), tone: "sea" },
    { d: [450, 474, 498].map((x) => rect(x, 54, 7, 30)).join("") + circle(556, 72, 12), tone: "ink" },
    { d: rect(150, 146, 700, 10) + rect(150, 200, 700, 10) + rect(0, 226, 150, 8) + rect(850, 226, 150, 8), tone: "rust" },
    { d: rect(172, 210, 656, 186), tone: "ink" },
    { d: columns.map((x) => rect(x - 22, 210, 38, 186)).join("") + rect(150, 210, 24, 186) + rect(826, 210, 24, 186), tone: "ochre" },
    { d: columns.map((x) => rect(x - 28, 210, 50, 10) + rect(x - 28, 386, 50, 10)).join(""), tone: "white" },
    { d: columns.map((x) => rect(x - 9, 222, 4, 162) + rect(x + 3, 222, 4, 162)).join(""), tone: "rust" },
    { d: [30, 82].map((x) => rect(x, 256, 34, 140)).join("") + [884, 936].map((x) => rect(x, 256, 34, 140)).join(""), tone: "slate" },
    { d: rect(0, 396, 1000, 20), tone: "stone" },
  ],
};

export const eiffelturm: Drawing = {
  silhouette: mirror(
    189.5,
    "193,0! 194,72! 203,78! 203,106! 206,220 214,360 226,500 242,640! 252,642! 252,664! 248,666! 262,736 286,814! 298,816! 298,844! 292,846! 326,916 379,1000! 296,1000! 278,944 244,888 189.5,868",
  ),
  base: "rust",
  layers: [
    {
      d: [
        "176,130! 204,190!",
        "204,130! 174,190!",
        "172,200! 210,280!",
        "208,200! 168,280!",
        "166,290! 216,380!",
        "212,290! 162,380!",
        "160,392! 224,490!",
        "218,392! 154,490!",
        "152,502! 236,626!",
        "228,502! 142,626!",
      ]
        .map(stroke)
        .join(""),
      tone: "ochre",
      line: 5,
    },
    { d: mirror(189.5, "189.5,676! 214,676! 236,804! 189.5,804!"), tone: "white" },
    { d: ["250,680! 238,740!", "222,690! 276,790!", "129,680! 141,740!", "157,690! 103,790!"].map(stroke).join(""), tone: "ochre", line: 5 },
    { d: ["270,860! 340,990!", "312,870! 292,980!", "109,860! 39,990!", "67,870! 87,980!"].map(stroke).join(""), tone: "ochre", line: 6 },
    { d: rect(120, 640, 139, 26) + rect(70, 814, 239, 32) + rect(174, 78, 31, 28), tone: "ink" },
    { d: rect(120, 650, 139, 5) + rect(70, 827, 239, 5), tone: "ochre" },
  ],
};

export const freiheitsstatue: Drawing = {
  silhouette: curve(
    "94,0! 106,20 104,36! 114,40! 106,60! 104,108 116,150 130,174 142,150 136,112! 122,92! 142,100! 148,76! 158,98! 178,82! 176,106! 174,146 180,168 206,186 222,216! 240,204! 252,276! 230,292 226,352 232,430 238,495! 246,495! 246,520! 226,530! 226,690! 240,700! 240,720! 234,722! 246,860! 264,866! 264,900! 300,904! 300,1000! 0,1000! 0,904! 36,900! 36,866! 54,860! 66,722! 60,720! 60,700! 74,690! 74,530! 54,520! 54,495! 70,495! 76,430 84,350 96,270 98,214 86,160 82,110 82,60! 74,40! 84,36! 82,20",
  ),
  base: "sea",
  layers: [
    { d: rect(0, 495, 300, 510), tone: "stone" },
    { d: curve("94,0! 108,20 102,38! 86,38! 80,20"), tone: "ochre" },
    { d: ["120,200 112,330 96,480", "150,190 146,330 134,490", "180,200 182,340 178,490", "206,220 208,340 214,490"].map(stroke).join(""), tone: "ink", line: 5 },
    { d: poly("222,216 240,206 251,275 232,286"), tone: "slate" },
    { d: circle(151, 128, 3) + circle(165, 128, 3), tone: "ink" },
    { d: rect(54, 512, 192, 8) + rect(60, 704, 180, 9) + rect(36, 880, 228, 9), tone: "slate" },
    { d: [96, 126, 156, 186].map((x) => rect(x, 560, 18, 96)).join(""), tone: "ink" },
    { d: rect(136, 780, 28, 80), tone: "ink" },
    { d: [30, 90, 150, 210, 260].map((x) => stroke(`${x},910! ${x},1000!`)).join("") + stroke("0,952! 300,952!"), tone: "slate", line: 4 },
  ],
};

export const mauer: Drawing = {
  // Ein Segment von vorn mit Rohr oben und Fuß unten
  silhouette: rect(0, 0, 333, 78, 36) + rect(9, 50, 315, 920) + rect(0, 955, 333, 45),
  base: "stone",
  layers: [
    { d: stroke("9,78! 324,78!") + stroke("9,955! 324,955!"), tone: "slate", line: 6 },
    { d: curve("30,420 90,330 190,360 300,300 310,520 220,600 120,560 40,640"), tone: "sea" },
    { d: curve("60,640 160,600 260,660 290,800 190,860 80,820"), tone: "ochre" },
    { d: curve("110,190 200,150 280,210 260,290 160,300 90,260"), tone: "rust" },
    { d: circle(150, 222, 20) + circle(216, 218, 20), tone: "white" },
    { d: circle(154, 224, 8) + circle(212, 222, 8), tone: "ink" },
    { d: stroke("50,520 100,420 140,510 190,410 230,500 290,420"), tone: "white", line: 22 },
    { d: stroke("70,750 130,700 170,770 230,720 270,760"), tone: "ink", line: 14 },
    { d: stroke("9,500! 324,500!"), tone: "slate", line: 2 },
  ],
};

export const moai: Drawing = {
  silhouette: mirror(200, "200,0 296,10 336,58! 352,148! 330,158! 334,380 344,520 326,598! 286,620! 296,652 366,696 396,792 400,1000! 200,1000!"),
  base: "stone",
  layers: [
    { d: rect(66, 148, 268, 46), tone: "slate" },
    { d: ellipse(130, 206, 36, 19) + ellipse(270, 206, 36, 19), tone: "ink" },
    { d: poly("178,190 222,190 250,424 222,448 178,448 150,424"), tone: "slate" },
    { d: poly("186,190 210,190 224,420 186,420"), tone: "stone" },
    { d: stroke("140,492! 200,478! 260,492!") + stroke("154,520! 200,530! 246,520!"), tone: "ink", line: 9 },
    { d: rect(70, 220, 32, 240, 14) + rect(298, 220, 32, 240, 14), tone: "slate" },
    { d: stroke("70,730 62,880 120,930 190,940") + stroke("330,730 338,880 280,930 210,940"), tone: "slate", line: 12 },
    { d: circle(90, 640, 6) + circle(280, 90, 8) + circle(130, 60, 5) + circle(320, 860, 7) + circle(100, 800, 5), tone: "slate" },
  ],
};

export const hollywood: Drawing = {
  // Ein „H“ aus Blechtafeln
  silhouette: poly("0,0 262,0 262,392 538,392 538,0 800,0 800,1000 538,1000 538,608 262,608 262,1000 0,1000"),
  base: "white",
  layers: [
    { d: rect(210, 0, 52, 1000) + rect(748, 0, 52, 1000) + rect(262, 562, 276, 46), tone: "stone" },
    { d: [200, 400, 600, 800].map((y) => stroke(`0,${y}! 800,${y}!`)).join(""), tone: "stone", line: 6 },
    { d: stroke("131,0! 131,1000!") + stroke("669,0! 669,1000!"), tone: "stone", line: 6 },
    {
      d: [30, 232, 568, 770].flatMap((x) => [30, 170, 230, 370, 430, 570, 630, 770, 830, 970].map((y) => circle(x, y, 7))).join(""),
      tone: "slate",
    },
  ],
};

export const christus: Drawing = {
  silhouette: mirror(
    465,
    "465,0 502,14 518,60 506,108! 532,126! 624,150 800,160 900,170! 930,186! 916,216! 878,216 800,226 702,240 622,250 592,290! 576,420 586,620 602,860 612,934! 562,938! 566,1000! 465,1000!",
  ),
  base: "stone",
  layers: [
    { d: curve("465,4 500,18 512,60 494,100 465,116 436,100 418,60 430,18"), tone: "white" },
    { d: curve("425,44 465,20 505,44 490,30 465,34 440,30"), tone: "slate" },
    { d: stroke("442,62 456,62") + stroke("474,62 488,62") + stroke("465,62 465,80") + stroke("450,94 480,94"), tone: "slate", line: 4 },
    { d: ["430,320 420,600 392,930", "465,330 466,640 468,930", "500,320 512,600 540,930", "400,300 380,600 340,930", "534,300 556,600 592,930"].map(stroke).join(""), tone: "slate", line: 6 },
    { d: stroke("386,142 465,280 544,142") + stroke("350,240 250,232 120,214") + stroke("580,240 680,232 810,214"), tone: "slate", line: 6 },
    { d: circle(465, 302, 16), tone: "white" },
    { d: rect(360, 934, 210, 8), tone: "slate" },
  ],
};

// Schiefer Turm: aufrecht gezeichnet und dann nach oben hin nach rechts geschert.
const lean = (x: number, y: number) => Math.round((x + (1000 - y) * 0.08) * 10) / 10 + "," + y;
const tilted = (x: number, y: number, w: number, h: number) =>
  poly([lean(x, y), lean(x + w, y), lean(x + w, y + h), lean(x, y + h)].join(" "));
const floors = [230, 340, 450, 560, 670, 780];
export const pisa: Drawing = {
  silhouette: poly(
    [[40, 0], [238, 0], [238, 110], [278, 110], [278, 1000], [0, 1000], [0, 110], [40, 110]].map(([x, y]) => lean(x, y)).join(" "),
  ),
  base: "white",
  layers: [
    { d: floors.map((y) => [0, 1, 2, 3, 4, 5].map((i) => tilted(18 + i * 42, y + 24, 26, 80)).join("")).join(""), tone: "slate" },
    { d: [0, 1, 2, 3].map((i) => tilted(58 + i * 44, 34, 30, 66)).join(""), tone: "slate" },
    { d: [110, 122, ...floors, 890].map((y) => tilted(0, y, 278, 10)).join(""), tone: "stone" },
    { d: [0, 1, 2, 3].map((i) => tilted(20 + i * 66, 912, 44, 88)).join(""), tone: "stone" },
    { d: tilted(116, 930, 46, 70), tone: "ink" },
    { d: tilted(240, 110, 38, 890), tone: "stone" },
  ],
};

export const bigben: Drawing = {
  silhouette: mirror(70, "70,0! 73,0! 73,40! 78,60! 90,150! 102,190! 97,198! 97,268! 112,272! 130,302! 140,302! 140,440! 128,446! 128,1000! 70,1000!"),
  base: "ochre",
  layers: [
    { d: poly("67,0 73,0 73,40 90,150 102,190 38,190 50,150 67,40"), tone: "slate" },
    { d: [50, 66, 82].map((x) => rect(x, 214, 9, 44, 4)).join(""), tone: "ink" },
    { d: rect(0, 300, 140, 142), tone: "rust" },
    { d: circle(70, 371, 55), tone: "white" },
    { d: ring(70, 371, 55, 48), tone: "ink" },
    { d: stroke("70,371! 70,330!") + stroke("70,371! 98,386!"), tone: "ink", line: 6 },
    { d: [30, 50, 70, 90, 110].map((x) => stroke(`${x},460! ${x},990!`)).join(""), tone: "rust", line: 4 },
    { d: [560, 690, 820].map((y) => stroke(`12,${y}! 128,${y}!`)).join(""), tone: "rust", line: 8 },
    { d: rect(56, 946, 28, 54, 12), tone: "ink" },
  ],
};

export const cheops: Drawing = {
  // Ohne Spitze, wie heute
  silhouette: poly("482,0 518,0 1000,602 0,602"),
  base: "ochre",
  layers: [
    { d: poly("500,0 518,0 1000,602 640,602"), tone: "rust" },
    { d: Array.from({ length: 17 }, (_, i) => stroke(`0,${34 + i * 34}! 1000,${34 + i * 34}!`)).join(""), tone: "rust", line: 3 },
    { d: stroke("500,0! 640,602!"), tone: "ink", line: 4 },
    { d: poly("430,500 452,478 474,500 474,522 430,522"), tone: "ink" },
    { d: rect(0, 588, 1000, 14), tone: "rust" },
  ],
};

export const koelnerdom: Drawing = {
  // Westfassade mit zwei Türmen
  silhouette: mirror(
    200,
    "200,590! 246,540! 250,430! 264,372! 272,352! 296,296! 318,146 327,56 330,0! 336,40 344,146! 366,296! 388,356! 392,378! 392,600! 400,610! 400,1000! 200,1000!",
  ),
  base: "slate",
  layers: [
    { d: ["300,350 330,60 360,350", "40,350 70,60 100,350"].map(stroke).join(""), tone: "stone", line: 4 },
    { d: [120, 170, 230].flatMap((y) => [stroke(`${326},${y}! ${334},${y}!`), stroke(`${66},${y}! ${74},${y}!`)]).join(""), tone: "ink", line: 10 },
    { d: [30, 80, 290, 340].map((x) => rect(x, 420, 30, 150, 15) + rect(x, 640, 30, 140, 15)).join(""), tone: "ink" },
    { d: rect(178, 660, 44, 120, 22), tone: "ink" },
    { d: circle(200, 630, 24), tone: "ochre" },
    { d: ["40,1000 40,920 75,850 110,920 110,1000", "150,1000 150,900 200,820 250,900 250,1000", "290,1000 290,920 325,850 360,920 360,1000"].map(poly).join(""), tone: "ink" },
    { d: [400, 600, 800].map((y) => stroke(`0,${y}! 400,${y}!`)).join(""), tone: "stone", line: 7 },
    { d: [15, 135, 265, 385].map((x) => stroke(`${x},380! ${x},1000!`)).join(""), tone: "stone", line: 6 },
  ],
};

export const fernsehturm: Drawing = {
  silhouette: mirror(45, "45,0! 47,0! 47,150! 50,150! 51,268! 56,272! 57,354! 70,362 85,380 90,400 85,420 70,438 56,448! 57,600! 60,800! 68,940! 84,986! 90,1000! 45,1000!"),
  base: "stone",
  layers: [
    { d: rect(0, 0, 90, 270), tone: "white" },
    { d: [0, 70, 140, 210].map((y) => rect(0, y, 90, 36)).join(""), tone: "rust" },
    { d: circle(45, 400, 46), tone: "slate" },
    { d: ["0,388! 90,388!", "0,412! 90,412!", "45,354 30,400 45,446", "45,354 60,400 45,446"].map(stroke).join(""), tone: "stone", line: 3 },
    { d: rect(36, 450, 10, 540), tone: "white" },
    { d: rect(0, 972, 90, 28), tone: "slate" },
  ],
};

export const burj: Drawing = {
  silhouette: poly(
    "98,0 102,0 104,180 110,190 112,300 124,300 124,420 140,425 140,540 158,545 158,660 176,665 176,860 200,860 200,1000 0,1000 0,900 22,900 22,740 38,740 38,620 55,620 55,500 70,500 70,380 84,380 84,250 96,240 96,180",
  ),
  base: "stone",
  layers: [
    { d: [30, 48, 64, 78, 92, 108, 118, 132, 150, 168, 186].map((x) => stroke(`${x},200! ${x},1000!`)).join(""), tone: "sea", line: 7 },
    { d: [250, 300, 380, 420, 500, 540, 620, 660, 740, 860, 900].map((y) => stroke(`0,${y}! 200,${y}!`)).join(""), tone: "slate", line: 4 },
    { d: stroke("100,0! 100,240!"), tone: "slate", line: 4 },
    { d: rect(96, 240, 8, 760), tone: "white" },
    { d: rect(0, 970, 200, 30), tone: "slate" },
  ],
};

// Würfel auf der Spitze: neun Kugeln, verbunden entlang der Kanten und zur Mitte.
const atoms: [number, number][] = [
  [424, 88], [88, 363], [424, 363], [760, 363], [424, 500], [88, 637], [424, 637], [760, 637], [424, 912],
];
const links = [
  [0, 1], [0, 3], [0, 2], [1, 5], [1, 6], [3, 7], [3, 6], [2, 5], [2, 7], [8, 5], [8, 7], [8, 6], [4, 0], [4, 8], [4, 1], [4, 3], [4, 5], [4, 7],
].map(([a, b]) => {
  // Die Streben enden an den Kugeln, sonst liefen ihre Konturen quer hindurch.
  const [[x1, y1], [x2, y2]] = [atoms[a], atoms[b]];
  const cut = Math.min(0.45, 80 / Math.hypot(x2 - x1, y2 - y1));
  return tube(x1 + (x2 - x1) * cut, y1 + (y2 - y1) * cut, x2 - (x2 - x1) * cut, y2 - (y2 - y1) * cut, 30);
}).join("");
const props = tube(86, 718, 60, 978, 26) + tube(762, 718, 788, 978, 26);
const spheres = atoms.map(([x, y]) => circle(x, y, 88)).join("");

export const atomium: Drawing = {
  silhouette: spheres + links + props + rect(30, 972, 788, 28),
  base: "stone",
  layers: [
    { d: props, tone: "slate" },
    { d: links, tone: "slate" },
    { d: spheres, tone: "stone" },
    { d: atoms.map(([x, y]) => curve(`${x - 58},${y - 6} ${x - 40},${y - 46} ${x},${y - 62} ${x - 20},${y - 34} ${x - 40},${y}`)).join(""), tone: "white" },
    { d: atoms.map(([x, y]) => stroke(`${x - 82},${y + 18} ${x},${y + 34} ${x + 82},${y + 18}`)).join(""), tone: "slate", line: 6 },
  ],
};

export const triumphbogen: Drawing = {
  // Der große Bogen ist eine Öffnung, deshalb läuft er gegen den Uhrzeigersinn.
  silhouette:
    rect(0, 0, 905, 1000) +
    "M600 1000L600 558C600 476 534 411 452 411C371 411 305 476 305 558L305 1000Z",
  base: "ochre",
  layers: [
    { d: rect(0, 0, 905, 34) + rect(0, 196, 905, 30) + rect(0, 300, 905, 40), tone: "rust" },
    { d: Array.from({ length: 16 }, (_, i) => circle(40 + i * 55, 118, 19)).join(""), tone: "rust" },
    { d: Array.from({ length: 30 }, (_, i) => rect(18 + i * 30, 240, 14, 46)).join(""), tone: "rust" },
    { d: rect(50, 380, 195, 180) + rect(660, 380, 195, 180), tone: "stone" },
    { d: rect(70, 620, 155, 300, 20) + rect(680, 620, 155, 300, 20), tone: "stone" },
    { d: curve("148,645 180,700 165,760 205,880 90,880 130,760 115,700") + curve("758,645 790,700 775,760 815,880 700,880 740,760 725,700"), tone: "slate" },
    { d: stroke("288,1000! 288,555 300,470 370,398 452,386 535,398 605,470 617,555 617,1000!"), tone: "rust", line: 12 },
    { d: rect(0, 952, 305, 48) + rect(600, 952, 305, 48), tone: "slate" },
  ],
};

const spoke = (i: number, count: number, r: number) => {
  const a = (i * 2 * Math.PI) / count;
  return [444.5 + r * Math.cos(a), 444.5 + r * Math.sin(a)] as const;
};
const supports = tube(444, 444, 318, 985, 34) + tube(444, 444, 520, 985, 22) + rect(230, 966, 390, 34, 8);
const pods = Array.from({ length: 32 }, (_, i) => circle(...spoke(i, 32, 426), 18)).join("");

export const londoneye: Drawing = {
  silhouette:
    ring(444.5, 444.5, 426, 398) +
    Array.from({ length: 16 }, (_, i) => tube(444.5, 444.5, ...spoke(i, 16, 410), 6)).join("") +
    circle(444.5, 444.5, 34) +
    pods +
    supports,
  base: "stone",
  layers: [
    { d: Array.from({ length: 16 }, (_, i) => tube(444.5, 444.5, ...spoke(i, 16, 410), 6)).join(""), tone: "slate" },
    { d: ring(444.5, 444.5, 420, 406), tone: "white" },
    { d: supports, tone: "slate" },
    { d: pods, tone: "sea" },
    { d: circle(444.5, 444.5, 34), tone: "ink" },
    { d: circle(444.5, 444.5, 14), tone: "white" },
  ],
};

export const empirestate: Drawing = {
  silhouette: mirror(
    145,
    "145,0! 149,0! 149,95! 158,100! 158,140! 172,148! 172,196! 195,202! 195,285! 212,290! 212,740! 248,745! 248,855! 290,860! 290,1000! 145,1000!",
  ),
  base: "stone",
  layers: [
    { d: [100, 122, 145, 168, 190].map((x) => stroke(`${x},215! ${x},735!`)).join(""), tone: "slate", line: 10 },
    { d: Array.from({ length: 12 }, (_, i) => stroke(`78,${250 + i * 40}! 212,${250 + i * 40}!`)).join(""), tone: "stone", line: 8 },
    { d: [52, 76, 100, 122, 168, 190, 214, 238].map((x) => stroke(`${x},760! ${x},850!`)).join(""), tone: "slate", line: 10 },
    { d: [20, 48, 76, 104, 132, 158, 186, 214, 242, 270].map((x) => rect(x - 6, 885, 12, 70)).join(""), tone: "slate" },
    { d: rect(120, 958, 50, 42, 14), tone: "ink" },
    { d: rect(137, 100, 16, 100), tone: "slate" },
  ],
};
