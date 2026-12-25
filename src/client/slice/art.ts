// Perfect Slice: Zeichnungen der Figuren in den Koordinaten ihres Umrisses (`shared/sliceShapes.ts`). Gemalt wird immer
// innerhalb des Umrisses, darum kümmert sich paint.ts. Nichts darf wie ein Loch oder eine zweite Kontur aussehen.
import type { SliceShapeId } from "../../shared/sliceShapes.ts";

type Ctx = CanvasRenderingContext2D;
export type Art = { base: string; paint: (ctx: Ctx) => void };

export const ink = "#2b1b3d";

export function dot(ctx: Ctx, x: number, y: number, r: number, color: string, ry = r) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}
export function stroke(ctx: Ctx, color: string, width: number, path: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(new Path2D(path));
}
export function area(ctx: Ctx, color: string, path: string) {
  ctx.fillStyle = color;
  ctx.fill(new Path2D(path));
}
function eyes(ctx: Ctx, x: number, y: number, gap: number, size = 17) {
  for (const side of [-1, 1]) {
    dot(ctx, x + (side * gap) / 2, y, size, ink, size * 1.3);
    dot(ctx, x + (side * gap) / 2 + size * 0.3, y - size * 0.5, size * 0.35, "#fff");
  }
}
const smile = (ctx: Ctx, x: number, y: number, width: number) =>
  stroke(ctx, ink, 12, `M${x - width / 2} ${y} Q${x} ${y + width * 0.7} ${x + width / 2} ${y}`);

// Fünfzackiger Stern
function star(x: number, y: number, r: number) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const size = i % 2 ? r * 0.45 : r;
    return `${x + Math.sin((i * Math.PI) / 5) * size} ${y - Math.cos((i * Math.PI) / 5) * size}`;
  });
  return `M${points.join(" L")} Z`;
}

export const art: Record<SliceShapeId, Art> = {
  pizza: {
    base: "#ffcf4d",
    paint(ctx) {
      stroke(ctx, "#d98a3d", 130, "M60 270 Q300 90 500 90 Q700 90 940 270");
      for (const [x, y] of [[340, 330], [540, 290], [430, 530], [510, 730]]) {
        dot(ctx, x, y, 58, "#d8432f");
        dot(ctx, x - 16, y - 14, 14, "#f0735c");
      }
      eyes(ctx, 450, 420, 100);
      smile(ctx, 450, 450, 50);
    },
  },
  kaktus: {
    base: "#4fae5b",
    paint(ctx) {
      stroke(ctx, "#398a4a", 14, "M460 120 L460 780 M550 120 L550 780");
      area(ctx, "#d9774a", "M280 780 L730 780 L680 980 L330 980 Z");
      area(ctx, "#b95c36", "M280 780 L730 780 L718 830 L292 830 Z");
      eyes(ctx, 505, 300, 90);
      smile(ctx, 505, 335, 56);
    },
  },
  ente: {
    base: "#ffd93b",
    paint(ctx) {
      area(ctx, "#ff8a2a", "M0 260 L160 300 Q190 350 188 405 L0 420 Z");
      stroke(ctx, "#e8b21d", 18, "M430 640 Q620 800 780 610 Q640 690 560 600");
      dot(ctx, 300, 250, 28, ink, 36);
      dot(ctx, 309, 236, 10, "#fff");
    },
  },
  krone: {
    base: "#ffc52e",
    paint(ctx) {
      area(ctx, "#e39a16", "M100 760 Q500 830 900 760 L900 960 L100 960 Z");
      dot(ctx, 300, 850, 34, "#e8456b");
      dot(ctx, 505, 865, 34, "#3f9bea");
      dot(ctx, 710, 850, 34, "#e8456b");
      eyes(ctx, 480, 640, 130, 20);
      smile(ctx, 480, 680, 70);
    },
  },
  blitz: {
    base: "#ffe04a",
    paint(ctx) {
      area(ctx, "#ffb92e", "M700 40 L540 400 L800 400 L300 960 L380 700 L640 460 L440 460 L620 40 Z");
      eyes(ctx, 470, 480, 90);
      smile(ctx, 470, 510, 50);
    },
  },
  rakete: {
    base: "#f3f0fa",
    paint(ctx) {
      area(ctx, "#e8456b", "M300 250 Q500 200 700 250 L700 0 L300 0 Z");
      area(ctx, "#e8456b", "M340 500 L340 790 L60 960 L60 640 Z M660 600 L660 790 L840 900 L840 700 Z");
      area(ctx, "#ff9b2f", "M395 790 L615 790 L600 1000 L400 1000 Z");
      area(ctx, "#ffe04a", "M450 790 L560 790 L530 880 L480 880 Z");
      dot(ctx, 500, 420, 88, "#3b4a86");
      dot(ctx, 500, 420, 68, "#7fc8f5");
      eyes(ctx, 500, 415, 58, 12);
      smile(ctx, 500, 440, 36);
    },
  },
  insel: {
    base: "#f2d38a",
    paint(ctx) {
      stroke(ctx, "#6cb35c", 150, "M300 270 Q330 400 330 520 Q250 700 400 760 Q600 700 780 720");
      for (const [x, y] of [[300, 260], [260, 720], [760, 710]]) {
        dot(ctx, x, y, 50, "#3f8a4a");
        dot(ctx, x - 12, y - 14, 30, "#57a85c");
      }
      dot(ctx, 700, 190, 26, "#a98e62");
    },
  },
  eistuete: {
    base: "#e6a65a",
    paint(ctx) {
      stroke(ctx, "#c07f38", 12, "M300 560 L560 860 M390 480 L620 740 M540 480 L680 620 M700 540 L450 860 M600 480 L390 720 M460 480 L330 620");
      area(ctx, "#f58fb2", "M100 250 L900 250 L900 700 L738 700 L730 500 L700 500 Q500 560 290 500 L100 520 Z");
      dot(ctx, 440, 210, 205, "#8ad6c0", 170);
      dot(ctx, 340, 150, 10, "#e8456b", 22);
      dot(ctx, 520, 130, 22, "#ffd93b", 10);
      dot(ctx, 580, 230, 10, "#6a5bd0", 22);
      eyes(ctx, 470, 380, 110);
      smile(ctx, 470, 410, 60);
    },
  },
  trex: {
    base: "#7cc25a",
    paint(ctx) {
      area(ctx, "#cfe8a0", "M700 330 L700 480 Q690 640 600 740 Q560 600 600 330 Z");
      stroke(ctx, "#5a9c40", 26, "M430 440 L470 520 M330 490 L370 580 M230 510 L265 590 M520 330 L570 380");
      dot(ctx, 690, 130, 24, "#fff");
      dot(ctx, 697, 132, 14, ink);
      dot(ctx, 860, 130, 9, ink);
      stroke(ctx, "#fff", 14, "M790 206 L800 222 L812 204 M840 202 L850 216 L862 200");
    },
  },
  wal: {
    base: "#4d8fd6",
    paint(ctx) {
      area(ctx, "#cfe6fb", "M40 620 Q300 720 640 640 Q700 700 760 740 L300 860 Q60 800 40 620 Z");
      stroke(ctx, "#a9cdf0", 9, "M180 690 Q200 740 260 790 M300 700 Q320 750 380 800 M430 690 Q450 740 510 780");
      dot(ctx, 235, 520, 20, ink, 27);
      dot(ctx, 242, 510, 7, "#fff");
      stroke(ctx, ink, 12, "M100 600 Q160 650 230 610");
      area(ctx, "#3a76b8", "M430 560 Q520 560 540 660 Q450 680 410 610 Z");
    },
  },
  teekanne: {
    base: "#f7f1e6",
    paint(ctx) {
      area(ctx, "#4f9bd0", "M200 720 L800 720 L760 830 L300 830 Z");
      stroke(ctx, "#4f9bd0", 16, "M330 335 Q490 380 660 335");
      dot(ctx, 480, 240, 44, "#4f9bd0");
      for (const [x, y] of [[400, 480], [600, 560], [420, 640]]) {
        for (let i = 0; i < 5; i++) dot(ctx, x + Math.cos(i * 1.257) * 26, y + Math.sin(i * 1.257) * 26, 19, "#e8456b");
        dot(ctx, x, y, 15, "#ffd93b");
      }
      eyes(ctx, 530, 450, 80, 14);
    },
  },
  schnecke: {
    base: "#f0bf8c",
    paint(ctx) {
      dot(ctx, 462, 490, 262, "#c9693f");
      stroke(ctx, "#8f4527", 30, "M462 500 Q520 470 500 420 Q440 370 380 430 Q330 520 400 590 Q500 650 590 560 Q640 440 560 340 Q440 270 330 340");
      dot(ctx, 850, 560, 15, ink, 21);
      dot(ctx, 905, 555, 13, ink, 19);
      smile(ctx, 880, 595, 40);
    },
  },
  socke: {
    base: "#f25f5c",
    paint(ctx) {
      stroke(ctx, "#fff3df", 46, "M280 240 L660 270 M280 380 L660 410 M270 520 L640 540");
      stroke(ctx, "#fff3df", 46, "M560 960 L700 560");
      area(ctx, "#ffc845", "M280 40 L700 70 L690 160 L280 130 Z");
      area(ctx, "#ffc845", "M780 1000 Q720 800 830 640 L1000 700 L1000 1000 Z");
      area(ctx, "#ffc845", "M260 620 Q420 640 470 860 L300 860 Z");
    },
  },
  banane: {
    base: "#ffe04a",
    paint(ctx) {
      stroke(ctx, "#e5b92a", 16, "M240 220 Q260 600 520 750 Q700 830 890 760");
      area(ctx, "#7a5a2c", "M150 80 L290 60 L290 160 L160 190 Z");
      area(ctx, "#7a5a2c", "M890 680 L960 680 L960 800 L905 790 Z");
      eyes(ctx, 420, 640, 80, 13);
      smile(ctx, 415, 670, 44);
    },
  },
  faeustling: {
    base: "#3f9bea",
    paint(ctx) {
      area(ctx, "#fff3df", "M240 760 L740 760 L740 980 L240 980 Z");
      stroke(ctx, "#d9c7a8", 12, "M370 770 L370 960 M450 770 L450 960 M530 770 L530 960 M610 770 L610 960");
      stroke(ctx, "#fff", 18, "M480 250 L480 530 M360 320 L600 460 M600 320 L360 460");
      dot(ctx, 480, 390, 26, "#fff");
      stroke(ctx, "#2f78bb", 14, "M690 470 Q680 580 640 640");
    },
  },
  zauberhut: {
    base: "#6a4bb8",
    paint(ctx) {
      area(ctx, "#4e3494", "M0 750 Q500 680 1000 760 L1000 960 L0 960 Z");
      stroke(ctx, "#ffc845", 52, "M290 720 Q520 770 750 715");
      for (const [x, y, r] of [[600, 300, 28], [530, 480, 22], [650, 560, 30], [470, 620, 18], [760, 150, 18]])
        area(ctx, "#ffe04a", star(x, y, r));
    },
  },
  pilz: {
    base: "#f7e6c8",
    paint(ctx) {
      area(ctx, "#e2412f", "M0 0 L1000 0 L1000 500 Q700 560 400 500 L180 530 L0 500 Z");
      for (const [x, y, r] of [[300, 300, 62], [520, 200, 50], [600, 400, 58], [190, 440, 36], [860, 460, 32]]) dot(ctx, x, y, r, "#fff3df", r * 0.85);
      eyes(ctx, 510, 680, 90);
      smile(ctx, 510, 720, 56);
    },
  },
  gespenst: {
    base: "#eef0ff",
    paint(ctx) {
      stroke(ctx, "#c6caee", 34, "M285 420 L285 820 M740 560 L745 800");
      eyes(ctx, 500, 360, 150, 32);
      dot(ctx, 500, 500, 36, ink, 48);
      dot(ctx, 500, 525, 22, "#f07a93", 18);
      dot(ctx, 370, 450, 34, "#ffb3c4", 20);
      dot(ctx, 630, 450, 34, "#ffb3c4", 20);
    },
  },
  igel: {
    base: "#7d5136",
    paint(ctx) {
      stroke(ctx, "#a8754f", 16, "M480 300 L460 480 M650 390 L600 520 M330 340 L370 520 M190 460 L300 570 M160 600 L290 640 M190 740 L310 710");
      area(ctx, "#f0c79a", "M1000 600 L800 540 Q640 600 620 740 L640 830 L1000 830 Z");
      stroke(ctx, "#f0c79a", 90, "M240 870 L390 870 M640 870 L780 870");
      dot(ctx, 965, 692, 32, ink);
      dot(ctx, 800, 660, 18, ink, 24);
      dot(ctx, 806, 650, 6, "#fff");
      stroke(ctx, ink, 11, "M830 755 Q870 775 900 745");
    },
  },
  segelboot: {
    base: "#fff6e6",
    paint(ctx) {
      stroke(ctx, "#ff9b2f", 60, "M200 560 L480 590 M330 390 L480 400");
      area(ctx, "#4f9bd0", "M520 200 L740 200 L740 660 L520 660 Z");
      stroke(ctx, "#8a5a3c", 40, "M500 40 L500 720");
      area(ctx, "#d8432f", "M0 690 L1000 690 L1000 920 L0 920 Z");
      stroke(ctx, "#fff6e6", 26, "M60 765 L920 765");
      for (const x of [300, 480, 660]) dot(ctx, x, 835, 26, "#ffd93b");
    },
  },
  keule: {
    base: "#c9793a",
    paint(ctx) {
      stroke(ctx, "#e39a5a", 40, "M420 240 Q360 360 420 480");
      stroke(ctx, "#a35c26", 14, "M560 200 L600 240 M640 480 L690 520 M520 580 L560 610");
      area(ctx, "#fff3df", "M380 560 L520 700 L300 1000 L0 1000 L0 700 Z");
      area(ctx, "#c9793a", "M330 590 Q430 600 490 700 L560 640 L400 500 Z");
      eyes(ctx, 560, 380, 100);
      smile(ctx, 560, 415, 56);
    },
  },
  croissant: {
    base: "#e6a84f",
    paint(ctx) {
      stroke(ctx, "#b8742a", 18, "M160 480 Q260 520 370 580 M330 290 Q400 420 450 530 M560 190 Q560 380 560 520 M760 270 Q680 400 640 530 M880 360 Q800 460 740 590 M60 700 Q180 680 310 720");
      stroke(ctx, "#f6cd86", 24, "M230 420 Q290 430 340 460 M440 260 Q470 330 490 400 M660 230 Q640 320 620 390");
      eyes(ctx, 555, 440, 80, 14);
    },
  },
  tannenbaum: {
    base: "#3f9a5a",
    paint(ctx) {
      stroke(ctx, "#2d7843", 26, "M360 300 Q540 370 710 290 M220 550 Q480 640 810 535");
      area(ctx, "#8a5a3c", "M400 800 L610 800 L610 980 L400 980 Z");
      for (const [x, y, color] of [[540, 220, "#ffd93b"], [470, 430, "#e8456b"], [620, 460, "#ffd93b"], [350, 690, "#ffd93b"], [530, 680, "#e8456b"], [710, 720, "#4f9bd0"]] as const) {
        dot(ctx, x, y, 32, color);
        dot(ctx, x - 9, y - 10, 9, "#fff");
      }
    },
  },
  regenschirm: {
    base: "#e8456b",
    paint(ctx) {
      area(ctx, "#ffc845", "M500 90 Q300 180 270 480 L480 480 L500 90 Z");
      area(ctx, "#ffc845", "M530 90 Q760 200 760 490 L960 520 Q900 130 530 90 Z");
      stroke(ctx, "#8f2342", 10, "M500 90 Q300 180 270 480 M520 90 L520 480 M530 90 Q760 200 760 490");
      stroke(ctx, "#6b4a2f", 90, "M512 470 L512 800 Q510 920 415 918 Q320 910 320 810");
      stroke(ctx, "#6b4a2f", 60, "M510 0 L510 80");
    },
  },
};
