import { circle, curve, ellipse, mirror, poly, rect, ring, stroke, type Drawing } from "./draw.ts";

export const mensch: Drawing = {
  silhouette: mirror(
    150,
    "150,0 190,20 202,68 190,112 172,136 174,158 226,176 256,212 270,310 284,420 296,520 300,560 286,592 268,572 262,510 242,410 226,300! 222,400 232,500 230,620 220,740 212,860 210,940 236,974 238,1000! 164,1000! 164,940 162,800 158,660 150,548!",
  ),
  base: "ochre",
  layers: [
    { d: rect(0, 160, 300, 344), tone: "sea" },
    { d: curve("112,150! 188,150! 176,184 150,196 124,184"), tone: "ochre" },
    { d: rect(66, 488, 168, 462), tone: "ink" },
    { d: rect(0, 504, 64, 100) + rect(236, 504, 64, 100), tone: "ochre" },
    { d: rect(66, 480, 168, 18), tone: "rust" },
    { d: rect(40, 944, 220, 60), tone: "rust" },
    { d: curve("150,-4 200,14 210,70 192,52 150,42 108,52 90,70 100,14"), tone: "rust" },
    { d: circle(132, 76, 4) + circle(168, 76, 4), tone: "ink" },
    { d: stroke("136,106 150,111 164,106"), tone: "ink", line: 4 },
    { d: stroke("150,200! 150,480!"), tone: "slate", line: 4 },
    { d: stroke("226,300 232,400 238,490") + stroke("74,300 68,400 62,490"), tone: "ink", line: 4 },
  ],
};

export const auge: Drawing = {
  silhouette: circle(500, 500, 500),
  base: "white",
  layers: [
    { d: curve("960,320 1010,520 900,820 640,1000 420,1010! 660,900 850,690"), tone: "stone" },
    {
      d: [
        "0,420 90,450 150,420 260,440",
        "90,450 130,520 220,540",
        "1000,560 900,540 830,580 740,560",
        "900,540 860,460 780,440",
        "230,110 270,190 250,270",
        "770,890 720,800 740,730",
        "140,790 220,730 300,740",
      ]
        .map(stroke)
        .join(""),
      tone: "rust",
      line: 7,
    },
    { d: circle(500, 500, 232), tone: "sea" },
    {
      d: Array.from({ length: 24 }, (_, i) => {
        const a = (i * Math.PI) / 12;
        const at = (r: number) => Math.round(500 + r * Math.cos(a)) + "," + Math.round(500 + r * Math.sin(a));
        return stroke(at(122) + " " + at(214));
      }).join(""),
      tone: "slate",
      line: 8,
    },
    { d: ring(500, 500, 232, 212), tone: "ink" },
    { d: circle(500, 500, 104), tone: "ink" },
    { d: circle(436, 432, 42) + circle(568, 566, 18), tone: "white" },
  ],
};

export const fichtenzapfen: Drawing = {
  // Liegend, Stiel links
  silhouette: curve("0,142! 34,132! 70,82 200,22 420,0 680,30 880,90 1000,156 880,222 680,282 420,312 200,292 70,232 34,180! 0,170!"),
  base: "rust",
  layers: [
    {
      d: Array.from({ length: 13 }, (_, col) =>
        Array.from({ length: 6 }, (_, row) => {
          const x = 70 + col * 72;
          const y = 4 + row * 60 + (col % 2) * 30;
          return stroke(`${x},${y - 30} ${x + 44},${y - 16} ${x + 56},${y} ${x + 44},${y + 16} ${x},${y + 30}`);
        }).join(""),
      ).join(""),
      tone: "ochre",
      line: 9,
    },
    { d: rect(0, 130, 46, 52), tone: "ink" },
    { d: curve("200,292 420,312 680,282 880,222 1000,156 1000,340! 200,340!"), tone: "rust" },
    { d: stroke("120,252 330,284 560,284 800,236 940,188"), tone: "ink", line: 6 },
  ],
};

export const straussenei: Drawing = {
  silhouette: mirror(415, "415,0 620,62 762,240 830,520 778,806 624,954 415,1000"),
  base: "white",
  layers: [
    { d: curve("660,120 850,480 820,830 600,1010 340,1010! 610,880 740,620"), tone: "stone" },
    {
      d: Array.from({ length: 11 }, (_, row) =>
        Array.from({ length: 8 }, (_, col) => circle(70 + col * 104 + (row % 2) * 52 + (col % 3) * 9, 60 + row * 90 + (col % 2) * 20, 7)).join(""),
      ).join(""),
      tone: "slate",
    },
    { d: curve("150,380 220,200 340,100 290,230 210,400"), tone: "white" },
    { d: stroke("120,600 190,780 320,890"), tone: "ochre", line: 12 },
  ],
};

export const hand: Drawing = {
  // Handfläche, Finger oben: Handgelenk bis Spitze des Mittelfingers
  silhouette: curve(
    "148,1000! 150,862 92,744 22,604 0,540 30,506 76,522 130,618 152,656! 122,402 104,142 126,90 168,90 192,132 206,418! 216,426! 214,92 224,22 262,0 302,20 312,92 318,418! 330,426! 344,122 360,62 398,48 434,70 442,132 426,438! 440,458! 470,250 490,186 524,174 550,200 548,300 532,522 512,702 462,852 442,1000!",
  ),
  base: "ochre",
  layers: [
    { d: ellipse(146, 130, 25, 40) + ellipse(262, 48, 30, 42) + ellipse(394, 98, 28, 40) + ellipse(519, 224, 23, 34), tone: "white" },
    { d: stroke("70,640 160,650 230,720 260,850") + stroke("150,660 260,610 400,620 520,590") + stroke("170,560 300,530 430,550"), tone: "rust", line: 8 },
    {
      d: ["128,300 188,292", "134,450 196,444", "230,250 298,250", "232,420 300,420", "352,270 424,280", "348,430 418,442", "476,340 534,350", "468,460 526,474"]
        .map(stroke)
        .join(""),
      tone: "rust",
      line: 6,
    },
    { d: stroke("150,930 290,950 440,926"), tone: "rust", line: 7 },
  ],
};

export const oberschenkel: Drawing = {
  // Liegend: Hüftkopf links, Gelenkrollen rechts
  silhouette: curve(
    "0,58 30,12 90,0 142,32 170,74! 300,82 600,78 820,64 898,28 958,18 1000,58 982,100 1000,148 952,188 882,182 820,140 600,124 300,130 182,152 132,188 80,200 50,170! 72,124! 20,112",
  ),
  base: "white",
  layers: [
    { d: curve("170,120 300,118 600,110 820,122 900,170 990,160 990,220! 100,220! 100,190 182,150"), tone: "stone" },
    { d: stroke("140,20 126,70 144,112") + stroke("892,34 872,100 896,176"), tone: "slate", line: 5 },
    { d: stroke("936,100 1000,104"), tone: "slate", line: 8 },
    { d: stroke("240,104 500,96 760,100"), tone: "stone", line: 5 },
    { d: ellipse(190, 106, 14, 8) + ellipse(420, 116, 8, 4), tone: "slate" },
  ],
};

// Blütenblätter: abwechselnd lange und kurze Spitzen.
const petals = Array.from({ length: 32 }, (_, i) => {
  const a = (i * Math.PI) / 16;
  const r = i % 2 ? 116 : 150;
  return Math.round(150 + r * Math.cos(a)) + "," + Math.round(150 + r * Math.sin(a));
}).join(" ");
export const sonnenblume: Drawing = {
  silhouette:
    poly(petals) +
    rect(136, 240, 28, 760) +
    curve("150,520! 204,462 292,474 252,540 188,562!") +
    curve("8,640 96,612 150,668! 112,694 48,688") +
    curve("150,800! 206,748 284,762 242,818 186,836!"),
  base: "sea",
  layers: [
    { d: poly(petals), tone: "ochre" },
    { d: circle(150, 150, 82), tone: "rust" },
    {
      d: Array.from({ length: 40 }, (_, i) => {
        const r = 11 * Math.sqrt(i);
        const a = i * 2.4;
        return circle(150 + r * Math.cos(a), 150 + r * Math.sin(a), 4.5);
      }).join(""),
      tone: "ink",
    },
    { d: stroke("150,530 270,486") + stroke("150,672 28,644") + stroke("150,808 262,772") + stroke("150,320! 150,996!"), tone: "ink", line: 4 },
  ],
};

export const kaktus: Drawing = {
  silhouette: curve(
    "225,0 288,30 305,104! 305,420! 362,418 372,372! 372,230 388,192 418,188 446,222 450,300 450,438 424,500 364,530! 305,532! 305,1000! 145,1000! 145,662! 90,660 30,630 0,566 0,348 14,310 46,298 76,318 80,362! 80,498 98,538 145,542! 145,104! 162,30",
  ),
  base: "sea",
  layers: [
    { d: ["185,30 184,500 184,990", "225,10 225,500 225,990", "265,30 266,500 266,990", "40,330 40,560 90,600 145,600", "411,220 411,440 370,474 305,474"].map(stroke).join(""), tone: "ink", line: 5 },
    {
      d: [145, 305].flatMap((x) => Array.from({ length: 11 }, (_, i) => circle(x + (x < 200 ? 12 : -12), 80 + i * 82, 4))).join(""),
      tone: "white",
    },
    { d: circle(196, 20, 18) + circle(236, 8, 18) + circle(268, 32, 16) + circle(420, 192, 14), tone: "white" },
    { d: circle(236, 8, 7) + circle(196, 20, 7), tone: "ochre" },
    { d: rect(145, 930, 160, 70), tone: "slate" },
  ],
};

export const eiche: Drawing = {
  silhouette: curve(
    "500,0 624,22 704,70 822,90 902,182 980,262 960,352 1000,452 950,560 860,600 780,678 664,660! 580,700! 590,860 640,956 722,1000! 278,1000! 360,956 410,860 420,700! 338,660! 220,690 128,610 40,570 0,460 40,358 20,262 110,180 180,88 300,70 378,20",
  ),
  base: "sea",
  layers: [
    {
      d: [[260, 210, 120], [520, 130, 130], [760, 260, 115], [170, 420, 110], [420, 340, 100], [660, 440, 130], [850, 440, 90], [320, 540, 90]]
        .map(([x, y, r]) => curve(`${x - r},${y} ${x - r / 2},${y - r * 0.6} ${x + r / 3},${y - r * 0.7} ${x + r},${y} ${x + r / 3},${y + r / 4} ${x - r / 2},${y + r / 4}`))
        .join(""),
      tone: "slate",
    },
    { d: curve("420,640! 580,640! 590,860 640,960 730,1010! 270,1010! 360,960 410,860"), tone: "rust" },
    { d: stroke("490,720 430,560 300,470 200,450") + stroke("510,720 560,540 690,420 790,400") + stroke("500,680 500,480 440,330 370,260") + stroke("520,560 560,360 640,250"), tone: "rust", line: 30 },
    { d: stroke("460,740 450,880 390,980") + stroke("530,760 540,900 600,985"), tone: "ink", line: 9 },
    { d: ellipse(500, 800, 26, 44), tone: "ink" },
    {
      d: [[200, 270], [420, 100], [640, 180], [880, 340], [130, 500], [560, 290], [780, 540], [300, 360]].map(([x, y]) => circle(x, y, 26)).join(""),
      tone: "ochre",
    },
  ],
};

export const mammutbaum: Drawing = {
  silhouette: poly(
    "190,0 232,62 254,128 236,134 290,228 266,232 330,338 300,340 360,448 320,444 380,558 330,560 300,600 250,600 256,800 272,940 320,1000 60,1000 108,940 124,800 130,600 80,600 50,560 0,540 60,440 30,440 90,340 60,336 120,232 96,232 144,134 126,128 150,60",
  ),
  base: "sea",
  layers: [
    { d: ["190,150 232,158 290,228 210,212", "190,260 250,268 330,338 224,324", "190,380 270,388 360,448 236,440", "190,480 280,494 380,558 240,548"].map(poly).join(""), tone: "slate" },
    { d: poly("148,470 190,420 232,470 250,600 256,800 272,940 320,1000 60,1000 108,940 124,800 130,600"), tone: "rust" },
    { d: ["160,560 154,780 130,960", "192,520 194,760 190,990", "224,580 228,800 256,970"].map(stroke).join(""), tone: "ink", line: 6 },
    { d: stroke("176,640 172,860") + stroke("210,700 216,900"), tone: "ochre", line: 5 },
  ],
};

const cap = mirror(400, "400,0 605,40 742,165 800,330 782,402! 600,425 400,430");

export const fliegenpilz: Drawing = {
  silhouette: cap + mirror(400, "400,380! 478,395 488,690 545,875 525,975 400,1000"),
  base: "white",
  layers: [
    { d: cap, tone: "rust" },
    {
      d:
        ellipse(400, 75, 52, 32) + ellipse(235, 150, 46, 34) + ellipse(575, 140, 50, 36) + ellipse(120, 300, 40, 40) +
        ellipse(330, 260, 62, 44) + ellipse(520, 300, 46, 36) + ellipse(690, 280, 40, 40),
      tone: "white",
    },
    { d: curve("18,400! 200,388 400,384 600,388 782,400! 600,426 400,432 200,426"), tone: "stone" },
    { d: curve("312,520 400,505 488,520 525,610 462,585 400,615 338,585 275,610"), tone: "stone" },
    { d: stroke("350,650 340,800 318,900") + stroke("450,660 462,800 486,890"), tone: "stone", line: 8 },
    { d: stroke("280,915 400,940 520,915"), tone: "slate", line: 8 },
  ],
};

export const schaedel: Drawing = {
  // Von vorn mit Unterkiefer
  silhouette: mirror(
    350,
    "350,0 525,38 648,170 695,340 682,480 640,560 648,640 585,695 540,705! 545,790 575,830 548,930 455,995 350,1000",
  ),
  base: "white",
  layers: [
    { d: curve("150,420 245,390 318,430 310,520 240,562 160,540 130,480") + curve("550,420 455,390 382,430 390,520 460,562 540,540 570,480"), tone: "ink" },
    { d: curve("350,540! 392,620 398,660 368,668 350,648! 332,668 302,660 308,620"), tone: "ink" },
    { d: rect(196, 712, 308, 100, 20), tone: "stone" },
    { d: [232, 271, 310, 350, 390, 429, 468].map((x) => stroke(`${x},716! ${x},808!`)).join(""), tone: "slate", line: 7 },
    { d: stroke("200,762! 500,762!"), tone: "ink", line: 10 },
    { d: stroke("120,370 230,345 320,375") + stroke("580,370 470,345 380,375"), tone: "stone", line: 14 },
    { d: stroke("70,500 105,600 190,650 200,710") + stroke("630,500 595,600 510,650 500,710"), tone: "stone", line: 10 },
    { d: stroke("350,20 335,90 362,150 342,215"), tone: "stone", line: 6 },
  ],
};

const fronds = [
  "250,250! 236,120 275,0! 314,120 300,250!",
  "270,235! 330,85 430,15 510,5! 475,55 405,105 345,210 322,262!",
  "280,225! 390,145 495,185 550,345! 480,272 395,255 300,285!",
  "40,5! 120,15 215,85 280,238! 228,262! 205,200 145,95 75,55",
  "0,345! 55,185 160,145 270,225! 250,285! 160,252 70,270",
];

export const kokospalme: Drawing = {
  silhouette:
    curve("250,240! 302,240! 305,450 330,700 348,880 362,1000! 262,1000! 272,880 262,700 244,450") +
    fronds.map(curve).join(""),
  base: "ochre",
  layers: [
    { d: [360, 430, 500, 570, 640, 710, 780, 850, 920].map((y) => stroke(`215,${y}! 290,${y + 16} 385,${y - 6}!`)).join(""), tone: "rust", line: 10 },
    { d: fronds.map(curve).join(""), tone: "sea" },
    { d: stroke("275,240 275,120 275,20") + stroke("292,230 390,90 500,12") + stroke("300,252 440,210 545,335") + stroke("262,235 170,95 48,12") + stroke("255,252 110,200 6,335"), tone: "ink", line: 5 },
    // Nüsse nur aufgemalt: Als Teil des Umrisses überlagerten ihre Konturen die Wedel.
    { d: circle(258, 262, 27) + circle(300, 264, 27) + circle(278, 292, 25), tone: "rust" },
    { d: circle(250, 252, 7) + circle(293, 254, 7) + circle(270, 283, 7), tone: "ochre" },
  ],
};
