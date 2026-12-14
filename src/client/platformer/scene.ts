import { draw } from "./pack.ts";
import { landscape, brush, panel, ink } from "./landscape.ts";
import { tile, world, type Runner, type PlatformerView } from "../../shared/platformer.ts";

const courier = [
  "     ######     ",
  "   ##yyyyyy#    ",
  "  #yywwyyyyy#   ",
  "  #yo#########  ",
  "  ###bbbb#bbbw# ",
  "  #o#bwwb#bwwb# ",
  "  #oo#########  ",
  "   #ooosssss#   ",
  " rr##rrrrrr#    ",
  "rroo#ccwwccs#   ",
  "   #scchhccs#   ",
  "   ##ccyycc#    ",
  "    #hhhhhh#    ",
];
type Context = CanvasRenderingContext2D;

function sprite(c: Context, color: string, stride: number) {
  const palette: Record<string, string> = {
    "#": "#20203e", y: "#ffcb41", w: "#fffbe5", o: "#cd5c31",
    b: "#49dbe4", s: "#ffbf87", r: "#ff4547", c: color, h: "#363463",
  };
  const boots = [
    ["    #hh##hh#    ", "   #oo# #oo#    ", "   #### ####    "],
    ["   #hh#  #hh#   ", "  #oo#    #oo#  ", "  ###     ####  "],
    ["  #oo#   #hhoo# ", "  ###     ####  ", "                "],
  ];
  [...courier, ...boots[stride]].forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === " ") continue;
      c.fillStyle = palette[row[x]];
      c.fillRect(x - 8, y - 16, 1, 1);
    }
  });
}

// Fünf Spalten je Zeichen, sieben Bits von oben nach unten.
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-?♥.";
const glyphs = [
  "7e1111117e","7f49494936","3e41414122","7f4141221c","7f49494941","7f09090901",
  "3e41495132","7f0808087f","41417f4141","2040413f01","7f08142241","7f40404040",
  "7f020c027f","7f0408107f","3e4141413e","7f09090906","3e4151215e","7f09192946",
  "2649494932","01017f0101","3f4040403f","1f2040201f","7f2018207f","6314081463",
  "0304780403","6151494543","3e5149453e","00427f4000","6249514946","2249494936",
  "1814127f10","2745454539","3e49494932","0109710503","3649494936","264949493e",
  "0808080808","0201510906","0e1f3e1f0e","0060600000",
].map(hex => hex.match(/../g)!.map(n => parseInt(n, 16)));

function label(c: Context, text: string, x: number, y: number, tint = "#ffffff") {
  for (const outline of [true, false]) {
    let at = x;
    for (const char of text) {
      if (char !== " ") {
        const glyph = glyphs[alphabet.indexOf(char)] ?? glyphs[37];
        glyph.forEach((bits, i) => {
          for (let j = 0; j < 7; j++) {
            if (!(bits & (1 << j))) continue;
            c.fillStyle = outline ? ink : j === 6 && tint === "#ffffff" ? "#b9deff" : tint;
            if (outline) c.fillRect(at + i - 1, y + j - 1, 3, 3);
            else c.fillRect(at + i, y + j, 1, 1);
          }
        });
      }
      at += 7;
    }
  }
}

function clock(c: Context, x: number, y: number) {
  const p = brush(c);
  panel(p,x-6,y-6,13,13,"#fffde0","#ffed6f","#ed8739");
  p(x-2,y-8,5,2,ink);
  p(x,y-3,1,4,ink);
  p(x,y,3,1,ink);
}

function hud(c: Context, game: PlatformerView, name: string, tick: number) {
  const p = brush(c);
  const title = name.toUpperCase().normalize("NFD").replace(/\p{M}/gu, "");
  label(c, [...title].slice(0, 9).join(""), 8, 10, "#ffde77");
  label(c, String(game.score).padStart(6, "0"), 8, 21);
  label(c, "♥", 77, 10, "#ff7890");
  label(c, String(game.lives), 92, 10);
  if (!draw(c, "coin", 79, 29)) {
    panel(p,75,20,8,10,"#ffc02d","#fff981","#cb6220");
    p(78,22,1,5,"#fff");
  }
  if (tick % 90 < 14) {
    p(83,18,1,5,"white");
    p(81,20,5,1,"white");
  }
  label(c,"X00",87,21);
  panel(p,114,5,28,28,"#4072d5","#a8f3ff","#22449a");
  panel(p,118,9,20,20,"#72bdfc","#2352a7","#94eaff");
  if (game.reserve) clock(c,128,19);
  label(c,"WORLD",154,10,"#ffe672");
  label(c,game.level,161,21);
  label(c,"TIME",215,10,"#ffe672");
  label(c,String(game.seconds).padStart(3,"0"),222,21);
}

export class Motion {
  previous?: Runner;
  jump = -100;
  land = -100;
  dust = -100;
  origin = 0;
  direction = 1;

  update(body: Runner, t: number) {
    const old = this.previous;
    if (old) {
      if (old.grounded && !body.grounded && body.y < old.y) this.jump = t;
      if (!old.grounded && body.grounded) this.land = t;
      if (body.grounded && Math.abs(old.vx) > 48 &&
          Math.abs(body.vx) < Math.abs(old.vx) && t - this.dust > 10) {
        this.dust = t;
        this.origin = body.x;
        this.direction = Math.sign(old.vx);
      }
    }
    this.previous = body;
  }
}

export function paint(c: Context, body: Runner, tick: number, color: string,
  facing: number, game: PlatformerView, name: string, motion: Motion) {
  const cam = Math.round(Math.max(0, Math.min(world.width * tile - 256, body.x - 96)));
  landscape(c,cam,tick,game);
  motion.update(body,tick);
  const age = tick - motion.dust;
  if (age < 12) {
    const p = brush(c);
    for (let i=0;i<4;i++) {
      const x = motion.origin - cam + motion.direction * (4 + age * i / 3);
      p(x,body.y - age * (i+1) / 5 - 2,age < 7 ? 3 : 2,2,i%2 ? "#fff" : "#ffd7a4");
    }
  }
  const hit = game.bump && tick - game.bump.tick < 6;
  const scale = hit || tick - motion.land < 5 ? -1 : tick - motion.jump < 7 ? 1 : 0;
  const frame = !body.grounded ? "jump" : !body.vx ? "idle" : Math.floor(tick / 5) % 2 ? "run2" : "run1";
  c.save();
  c.translate(Math.round(body.x) - cam, Math.round(body.y));
  c.scale(1 - scale / 16, 1 + scale / 16);
  if (!draw(c,frame,0,0,facing < 0)) {
    c.scale(facing,1);
    sprite(c,color,frame === "jump" ? 2 : frame === "run2" ? 1 : 0);
  }
  c.restore();
  if (game.drop) clock(c,game.drop.x - cam,game.drop.y);
  hud(c,game,name,tick);
}
