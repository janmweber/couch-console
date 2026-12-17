import { draw, hasFrame } from "./pack.ts";
import { goal, world, ledges, boxes, blockRow, ledgeRow, type PlatformerView } from "../../shared/platformer.ts";

type Context = CanvasRenderingContext2D;
export const ink = "#232343";

export function brush(c: Context) {
  return (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
}
type Pen = ReturnType<typeof brush>;

export function panel(p: Pen, x: number, y: number, w: number, h: number, base: string, light: string, shade: string) {
  p(x + 2, y, w - 4, h, ink);
  p(x, y + 2, w, h - 4, ink);
  p(x + 1, y + 1, w - 2, h - 2, ink);
  p(x + 2, y + 1, w - 4, h - 2, shade);
  p(x + 1, y + 2, w - 2, h - 4, shade);
  p(x + 2, y + 1, w - 5, h - 4, light);
  p(x + 1, y + 2, w - 4, h - 5, light);
  p(x + 3, y + 3, w - 6, h - 6, base);
}

function hills(p: Pen, cam: number) {
  for (const far of [true, false]) {
    const stride = far ? 84 : 117;
    const shift = Math.round(cam * (far ? 0.19 : 0.4));
    for (let i = Math.floor(shift / stride) - 1; i < (shift + 330) / stride; i++) {
      const x = stride * i - shift + (far ? 21 : 76);
      const radius = far ? 33 : 44;
      const top = (far ? 99 : 136) + Math.round(20 * Math.sin(i * 8 + 1));
      const palette = far ? ["#448cba","#abf5ef","#88dfe5","#68c7dd"] :
        ["#287d91","#a5ffd1","#65dfad","#42bdac"];
      let previous = 0;
      for (let y = top; y < 240; y++) {
        const d = Math.max(0, radius - (y - top));
        const r = Math.round(Math.sqrt(radius ** 2 - d * d)) + 2;
        p(x - r, y, r * 2, 1, palette[0]);
        const inner = Math.min(r - 1, previous);
        previous = r;
        if (!inner) continue;
        p(x - inner, y, inner * 2, 1, palette[1]);
        if (y < top + 4) continue;
        p(x - r + 6, y, r * 2 - 7, 1, palette[3]);
        p(x - r + 6, y, r * 2 - Math.floor(r / 3) - 6, 1, palette[2]);
      }
      for (let j = 0; j < 5; j++) {
        const u = x - 16 + (j * 17) % 35, v = top + 16 + j * 13;
        p(u, v, 4, 8, palette[1]);
        p(u - 1, v + 1, 6, 6, palette[1]);
      }
    }
  }
}

// Eine gemeinsame Silhouette verhindert Konturen zwischen den Rundungen.
function puff(p: Pen, x: number, y: number, cloud: boolean) {
  const edge = cloud ? "#405588" : "#144a46";
  function profile(dx: number) {
    const h = Math.round(Math.max(...[-15, -3, 10, 17].map((center, i) => {
      const r = [9, 14, 11, 7][i];
      return Math.sqrt(Math.max(0, r * r - (center - dx) ** 2)) * (i === 1 ? 1.4 : 1);
    })));
    return 4 + h;
  }
  for (let dx = -24; dx <= 24; dx++) {
    const height = profile(dx);
    p(x + dx, y - height, 1, height, edge);
  }
  for (let dx = -23; dx <= 23; dx++) {
    const height = Math.min(profile(dx), profile(dx - 1) + 1, profile(dx + 1) + 1);
    p(x + dx, y - height + 1, 1, height - 2, cloud ? "#a3c6f0" : "#248452");
    p(x + dx, y - height + 1, 1, height - 5, cloud ? "#d8f6ff" : "#67ca45");
    p(x + dx, y - height + 1, 1, cloud ? Math.max(1, height - 8) : 3, cloud ? "#fffefa" : "#c5f956");
  }
}

function soil(p: Pen, x: number, y: number, col: number, row: number) {
  p(x, y, 16, 16, "#ffcb81");
  for (let k = 0; k < 2; k++) {
    const a = x + (k === 0 ? 1 : 9) + (row + col + k) % 2;
    const b = y + (k === 0 ? 1 : 8) + (col * 5 + row) % 3;
    p(a, b + 1, 6, 4, "#ffe8a6");
    p(a + 1, b, 4, 6, "#ffe8a6");
    p(a, b + 1, 5, 3, "#e9955c");
    p(a + 1, b, 4, 3, "#bd624a");
    p(a + 2, b + 2, 2, 2, "#f5ab65");
  }
  const left = world.grid[row][col - 1] !== "#";
  const right = world.grid[row][col + 1] !== "#";
  if (left) p(x, y, 1, 16, ink);
  if (right) p(x + 15, y, 1, 16, ink);
  if (world.grid[row - 1][col] === "#") return;
  for (let j = -1; j <= 16; j++) {
    const round = (j <= 0 && left) || (j >= 15 && right);
    const depth = [7,7,8,9,10,10,9,8,7,7,7,8,9,9,8,7][j & 15];
    p(x + j, y + (round ? 2 : 0), 1, depth - (round ? 2 : 0), ink);
    if (round) continue;
    p(x + j, y + 1, 1, depth - 2, "#188549");
    p(x + j, y + 1, 1, depth - 4, "#54cd35");
    p(x + j, y + 1, 1, 2, "#bafa48");
    if (j % 7 === 0) p(x + j, y + 1, 1, 1, "#fcffa6");
  }
}

function tube(p: Pen, x: number, y: number) {
  function barrel(a: number, b: number, w: number, h: number) {
    p(a,b,w,h,ink);
    for (const [off, color] of [
      [1,"#138553"],[3,"#55d339"],[6,"#d1ff80"],[9,"#8ff34a"],
      [13,"#46c535"],[w - 8,"#1b9942"],[w - 4,"#086442"],[w - 2,"#7bd952"],
    ] as const) p(a + off,b + 1,w - off - 1,h - 2,color);
    p(a + 2,b + 1,w - 5,1,"#d6ff82");
  }
  barrel(x + 2, y + 7, 28, 25);
  barrel(x, y, 32, 10);
  p(x + 3, y + 10, 26, 2, "#165139");
}

export function landscape(c: Context, cam: number, t: number, game: PlatformerView) {
  const p = brush(c);
  const sky = c.createLinearGradient(0, 0, 0, 192);
  sky.addColorStop(0, "#508ce9");
  sky.addColorStop(0.58, "#7be1ff");
  sky.addColorStop(1, "#fffac1");
  c.fillStyle = sky;
  c.fillRect(0, 0, 256, 240);
  if (!hasFrame("hill")) hills(p, cam);
  for (let i = 0; i < 16; i++) {
    const x = 36 + i * 121 - Math.round(cam * 0.27);
    const y = 64 + (i * 29) % 38;
    if (x > -28 && x < 284 && !draw(c, "cloud", x, y)) puff(p,x,y,true);
    const bush = 34 + i * 144 - cam;
    if (bush < -36 || bush > 292) continue;
    draw(c, "hill", bush, 208);
    if (!draw(c, "bush", bush, 208)) puff(p,bush,208,false);
  }
  for (let col = Math.floor(cam / 16); col <= Math.floor(cam / 16) + 16; col++) {
    const x = col * 16 - cam;
    for (let row = 11; row < 15; row++) {
      if (world.grid[row][col] !== "#") continue;
      const y = row * 16;
      if (!draw(c, "stone", x + 8, y + 16)) soil(p,x,y,col,row);
    }
  }
  if (!hasFrame("stone")) tube(p, 49 * 16 - cam, 176);
  ledges.forEach((col, i) => {
    const x = col * 16 - cam, y = ledgeRow * 16;
    const pink = i % 2 === 0;
    panel(p,x,y,48,9,pink ? "#ff839b" : "#68b9ff","#fff2d6",pink ? "#ce4276" : "#4362ce");
    for (let j = 5; j < 46; j += 8) p(x + j, y + 3, 3, 2, "#fff");
  });
  boxes.forEach((col, i) => {
    const x = col * 16 - cam;
    const age = game.bump?.x === col ? Math.max(0,t - game.bump.tick) : Infinity;
    const y = blockRow * 16 - (age < 12 ? Math.round(4 * Math.sin(age * Math.PI / 12)) : 0);
    const turn = i % 3 !== 1;
    const h = turn ? Math.round(7 + 9 * Math.abs(Math.cos((age < 28 ? age / 4 : t / 52) + i))) : 16;
    const top = y + Math.floor((16 - h) / 2);
    panel(p,x,top,16,h,turn ? "#ffa340" : "#ffca22","#fff585","#c85422");
    if (turn) {
      p(x + 4, top + 2, 8, 1, "#fff6ac");
      p(x + 5, top + h - 3, 6, 1, "#cf602a");
    } else {
      for (const j of [2,12]) for (const k of [2,12]) p(x+j,y+k,2,2,"#934126");
      p(x+6,y+3,5,2,ink); p(x+5,y+4,2,2,ink); p(x+10,y+4,2,4,ink);
      p(x+7,y+7,4,2,ink); p(x+7,y+9,2,1,ink); p(x+7,y+11,2,2,ink);
    }
    if (age < 20) for (const j of [-2,-1,1,2])
      p(x+8+j*age/2,y-age*1.3+age*age/12,2,2,j > 0 ? "#fff08c" : "#d96d28");
  });
  const pole = goal.x * 16 - cam;
  if (!draw(c, "flag", pole, 208)) {
    for (const dx of [-16, 11]) {
      panel(p,pole+dx,112,7,96,"#ab9bff","#fff","#7753b2");
      for (let j = 0; j < 8; j++) p(pole+dx+1,118+j*11,5,5,"#644ac1");
      panel(p,pole+dx-1,109,9,9,"#ffca34","#fff","#f78538");
    }
    const y = 156 + Math.round(33 * Math.sin(t / 32));
    p(pole-10,y,22,6,ink);
    for (let i=0;i<5;i++) p(pole-9+i*4,y+1,4,4,i%2 ? "#fff" : "#ff4f68");
  }
}
