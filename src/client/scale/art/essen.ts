import { circle, curve, ellipse, mirror, poly, rect, stroke, type Drawing } from "./draw.ts";

export const getraenkedose: Drawing = {
  silhouette: mirror(289, "504,0! 508,18! 498,26! 508,44 574,100 578,122! 578,908! 572,934 506,990 496,1000!"),
  base: "ochre",
  layers: [
    { d: rect(0, 0, 578, 102), tone: "stone" },
    { d: stroke("60,26! 518,26!"), tone: "slate", line: 7 },
    { d: rect(0, 926, 578, 80), tone: "stone" },
    { d: curve("0,420! 160,330 330,400 578,270! 578,620! 400,740 220,650 0,790!"), tone: "white" },
    { d: curve("0,470! 160,380 330,450 578,320! 578,372! 340,506 160,436 0,526!"), tone: "rust" },
    { d: circle(289, 566, 84), tone: "rust" },
    { d: circle(289, 566, 50), tone: "ochre" },
    { d: rect(44, 122, 34, 786), tone: "white" },
    { d: rect(520, 122, 58, 786), tone: "rust" },
  ],
};

export const weinflasche: Drawing = {
  silhouette: mirror(125, "170,0! 176,6! 176,34! 168,40! 168,292! 172,330 226,384 248,430 250,470! 250,978! 244,996 232,1000!"),
  base: "sea",
  layers: [
    { d: rect(0, 0, 250, 214), tone: "rust" },
    { d: stroke("60,40! 190,40!") + stroke("70,196! 180,196!"), tone: "ochre", line: 6 },
    { d: rect(0, 560, 250, 270), tone: "white" },
    { d: circle(125, 632, 38), tone: "ochre" },
    { d: rect(52, 694, 146, 18) + rect(76, 730, 98, 11) + rect(64, 756, 122, 8), tone: "ink" },
    { d: rect(0, 556, 250, 8) + rect(0, 826, 250, 8), tone: "ochre" },
    { d: curve("18,452 30,420 36,440 34,540 20,548"), tone: "stone" },
    { d: rect(214, 440, 36, 116) + rect(214, 834, 36, 160), tone: "ink" },
  ],
};

export const pizza: Drawing = {
  silhouette: circle(500, 500, 500),
  base: "ochre",
  layers: [
    { d: circle(500, 500, 440), tone: "rust" },
    { d: curve("500,85 700,120 860,260 915,480 880,690 740,850 520,915 300,880 140,730 85,520 130,300 290,140"), tone: "ochre" },
    {
      d: ellipse(400, 300, 78, 56) + ellipse(690, 430, 66, 84) + ellipse(330, 640, 92, 62) + ellipse(600, 720, 80, 54) + ellipse(520, 480, 54, 46),
      tone: "white",
    },
    {
      d: [[300, 420], [560, 240], [760, 330], [780, 620], [470, 610], [230, 560], [420, 800], [640, 560], [690, 790]]
        .map(([x, y]) => circle(x, y, 60))
        .join(""),
      tone: "rust",
    },
    {
      d: curve("420,430 480,390 540,410 480,450") + curve("620,640 690,650 720,700 650,690") + curve("260,300 330,250 360,290 300,330"),
      tone: "sea",
    },
    { d: stroke("500,20! 500,980!") + stroke("84,260! 916,740!") + stroke("84,740! 916,260!"), tone: "ink", line: 7 },
  ],
};

export const reiskorn: Drawing = {
  silhouette: curve("0,148 82,52 250,8 500,0 760,20 930,72 1000,150 946,230 764,278 500,286 270,272 120,238 78,196! 30,186"),
  base: "white",
  layers: [
    { d: curve("70,190 130,150 160,196 130,240"), tone: "stone" },
    { d: curve("120,230 400,262 700,250 960,190 900,262 640,300 300,294"), tone: "stone" },
    { d: stroke("180,130 450,112 780,134"), tone: "stone", line: 6 },
    { d: stroke("230,180 520,184 850,176"), tone: "stone", line: 4 },
  ],
};

export const kaffeebohne: Drawing = {
  silhouette: ellipse(500, 370.5, 500, 370.5),
  base: "rust",
  layers: [
    { d: curve("960,230 1010,460 850,660 560,760 300,730! 590,650 820,500"), tone: "ink" },
    { d: stroke("30,372 190,300 360,330 520,420 700,450 860,380 975,372"), tone: "ink", line: 54 },
    { d: stroke("190,318 360,350 520,440 700,470 850,408"), tone: "ochre", line: 10 },
    { d: curve("150,200 300,80 480,56 340,120 230,230"), tone: "ochre" },
  ],
};

export const huehnerei: Drawing = {
  silhouette: mirror(385, "385,0 566,84 694,272 770,560 716,832 580,958 385,1000"),
  base: "ochre",
  layers: [
    { d: curve("640,180 790,500 760,830 560,1010 330,1010! 580,880 700,640"), tone: "rust" },
    { d: curve("160,360 230,180 340,90 290,210 220,380"), tone: "white" },
    {
      d: [[250, 520], [420, 300], [520, 660], [330, 780], [600, 430], [180, 690], [470, 870], [540, 180]]
        .map(([x, y]) => circle(x, y, 8))
        .join(""),
      tone: "rust",
    },
  ],
};

export const brezel: Drawing = {
  // Umriss und drei Löcher, die gegen den Uhrzeigersinn laufen
  silhouette:
    curve("500,86 640,6 822,8 950,106 1000,270 962,448 846,590 686,698 500,741 314,698 154,590 38,448 0,270 50,106 178,8 360,6") +
    curve("262,128 150,194 128,306 190,420 300,476 376,420 430,308 414,200 350,134") +
    curve("738,128 650,134 586,200 570,308 624,420 700,476 810,420 872,306 850,194") +
    curve("500,452 432,528 332,570 410,622 500,640 590,622 668,570 568,528"),
  base: "rust",
  layers: [
    { d: stroke("330,560 420,470 520,330 640,180 800,100") + stroke("670,560 580,470 480,330 360,180 200,100"), tone: "ink", line: 12 },
    { d: stroke("90,200 160,90 300,60") + stroke("910,200 840,90 700,60") + stroke("240,620 360,690 500,704 640,690 760,620"), tone: "ochre", line: 40 },
    {
      d: [[90, 260], [110, 380], [230, 60], [300, 40], [760, 50], [890, 150], [920, 340], [830, 500], [520, 700], [380, 680], [640, 660], [190, 520], [500, 340], [470, 130]]
        .map(([x, y]) => rect(x, y, 26, 20, 7))
        .join(""),
      tone: "white",
    },
  ],
};

export const banane: Drawing = {
  silhouette: curve(
    "0,62! 36,22! 92,38 196,174 358,272 540,290 718,232 868,112 926,24! 972,0! 970,58! 1000,96! 950,192 834,320 664,420 470,455 280,424 130,316 50,188",
  ),
  base: "ochre",
  layers: [
    { d: stroke("70,110 200,270 380,362 580,372 760,300 900,170 958,80"), tone: "rust", line: 8 },
    { d: stroke("60,170 180,330 380,426 580,424 770,350 930,200"), tone: "white", line: 14 },
    { d: poly("920,26 976,-10 1010,96 958,88"), tone: "rust" },
    { d: curve("0,62! 36,18! 76,42 46,92"), tone: "ink" },
    { d: ellipse(340, 340, 16, 9) + ellipse(620, 330, 22, 11) + ellipse(690, 370, 10, 7) + ellipse(230, 270, 9, 6), tone: "rust" },
  ],
};

export const masskrug: Drawing = {
  // Glas mit Schaum, Henkel rechts
  silhouette:
    curve("0,168! 40,70 150,66 240,4 362,38 472,10 572,76 600,170! 600,296! 704,300 786,374 800,540 784,680 706,756 600,776! 600,976! 580,1000! 20,1000! 0,976!") +
    "M600 384L600 690C660 690 700 650 708 596C716 540 716 500 704 450C692 410 660 384 600 384Z",
  base: "ochre",
  layers: [
    { d: curve("-20,-20! 640,-20! 620,180! 540,220 480,180 390,214 300,184 230,250 180,196 90,214 -20,180!"), tone: "white" },
    { d: rect(600, 290, 210, 496), tone: "stone" },
    {
      d: [0, 1, 2, 3].map((row) => [0, 1, 2, 3].map((col) => ellipse(98 + col * 135, 350 + row * 160, 46, 58)).join("")).join(""),
      tone: "white",
      line: 9,
    },
    { d: rect(46, 260, 30, 640, 14), tone: "white" },
    { d: rect(0, 930, 600, 70), tone: "stone" },
    { d: stroke("0,930! 600,930!"), tone: "slate", line: 7 },
  ],
};

export const bierfass: Drawing = {
  silhouette: mirror(383.5, "383.5,0! 690,0! 712,16! 712,112! 752,132! 767,210 767,790 752,868! 712,888! 712,984! 690,1000! 383.5,1000!"),
  base: "stone",
  layers: [
    { d: rect(0, 0, 767, 122) + rect(0, 878, 767, 122), tone: "slate" },
    { d: rect(150, 36, 150, 52, 24) + rect(467, 36, 150, 52, 24), tone: "ink" },
    { d: rect(0, 290, 767, 30) + rect(0, 690, 767, 30), tone: "slate" },
    { d: rect(96, 134, 52, 732, 20), tone: "white" },
    { d: rect(196, 396, 375, 220, 16), tone: "rust" },
    { d: circle(383.5, 472, 40), tone: "ochre" },
    { d: rect(256, 536, 255, 22, 6) + rect(296, 574, 175, 16, 5), tone: "white" },
    { d: rect(690, 122, 77, 756), tone: "slate" },
  ],
};

export const baguette: Drawing = {
  silhouette: curve("0,52 22,20 84,4 500,0 916,4 978,18 1000,50 978,82 916,96 500,100 84,96 22,82"),
  base: "ochre",
  layers: [
    { d: curve("0,58! 200,78 500,84 800,78 1000,56! 1000,120! 0,120!"), tone: "rust" },
    { d: [140, 300, 460, 620, 780].map((x) => curve(`${x},62 ${x + 50},30 ${x + 130},16 ${x + 100},40 ${x + 40},66`)).join(""), tone: "rust" },
    { d: [140, 300, 460, 620, 780].map((x) => curve(`${x + 14},58 ${x + 56},34 ${x + 118},22 ${x + 88},38 ${x + 44},58`)).join(""), tone: "white" },
    { d: ellipse(24, 50, 24, 22) + ellipse(976, 50, 24, 22), tone: "rust" },
  ],
};
