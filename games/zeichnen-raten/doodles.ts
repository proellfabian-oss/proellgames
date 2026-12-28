import { encode, type Point, type Stroke } from './strokes.ts';

/** Einfache Zeichnungen, mit denen auch Bots an die Reihe kommen können. Zeichenfläche 1024 × 768. */
type Line = [color: number, size: number, ...Point[]];
const [BLACK, GREY, RED, ORANGE, YELLOW, LIME, GREEN, SKY, BLUE, PURPLE, BROWN] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const arc = (cx: number, cy: number, rx: number, ry = rx, from = 0, to = 360): Point[] => {
  const n = Math.max(6, Math.round(Math.abs(to - from) / 14));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
};
const ring = (color: number, size: number, cx: number, cy: number, rx: number, ry = rx): Line => [color, size, ...arc(cx, cy, rx, ry)];
const box = (color: number, size: number, x: number, y: number, w: number, h: number): Line => [color, size, [x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
/** Gefüllte Fläche: breite Schlangenlinie */
const fill = (color: number, x: number, y: number, w: number, h: number): Line => {
  const rows = Math.max(1, Math.round(h / 50));
  return [color, 3, ...Array.from({ length: rows + 1 }, (_, i) => (i % 2 ? [[x + w, y + (h * i) / rows], [x, y + (h * i) / rows]] : [[x, y + (h * i) / rows], [x + w, y + (h * i) / rows]]) as Point[]).flat()];
};
const petals = (n: number, cx: number, cy: number, near: number, far: number): Line[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI;
    return [YELLOW, 2, [cx + near * Math.cos(a), cy + near * Math.sin(a)], [cx + far * Math.cos(a), cy + far * Math.sin(a)]] as Line;
  });

export const DOODLES: Record<string, Line[]> = {
  Sonne: [ring(ORANGE, 1, 512, 380, 150), fill(YELLOW, 440, 310, 144, 140), ...petals(10, 512, 380, 195, 300)],
  Haus: [box(BLACK, 1, 300, 360, 420, 300), [RED, 2, [270, 370], [510, 160], [750, 370], [270, 370]], box(BROWN, 1, 460, 490, 100, 170), box(BLUE, 1, 340, 420, 80, 80), box(BLUE, 1, 600, 420, 80, 80)],
  Baum: [[BROWN, 3, [510, 680], [512, 420]], fill(GREEN, 400, 180, 220, 210), ring(GREEN, 2, 510, 285, 200, 165), [LIME, 2, [200, 690], [820, 690]]],
  Auto: [[RED, 2, [200, 520], [200, 420], [330, 400], [410, 290], [640, 290], [720, 400], [840, 430], [840, 520], [200, 520]], ring(BLACK, 2, 340, 530, 62), ring(BLACK, 2, 710, 530, 62), [SKY, 1, [420, 390], [450, 320], [620, 320], [660, 390], [420, 390]]],
  Katze: [ring(BLACK, 1, 512, 400, 190, 165), [BLACK, 1, [355, 300], [345, 160], [440, 250]], [BLACK, 1, [585, 250], [680, 160], [670, 300]], ring(GREEN, 1, 440, 370, 22, 30), ring(GREEN, 1, 585, 370, 22, 30), [RED, 1, [495, 430], [530, 430], [512, 450], [495, 430]], [BLACK, 0, [470, 450], [280, 420]], [BLACK, 0, [470, 465], [280, 480]], [BLACK, 0, [555, 450], [745, 420]], [BLACK, 0, [555, 465], [745, 480]]],
  Fisch: [ring(ORANGE, 2, 480, 390, 220, 120), [ORANGE, 2, [690, 390], [830, 280], [830, 500], [690, 390]], ring(BLACK, 1, 360, 360, 14), [BLACK, 0, ...arc(420, 390, 40, 80, -80, 80)], [SKY, 1, [220, 200], [260, 180], [300, 200], [340, 180], [380, 200]]],
  Blume: [[GREEN, 2, [512, 700], [512, 400]], [GREEN, 2, [512, 590], [610, 520], [512, 590]], ...[0, 72, 144, 216, 288].map((a) => ring(PURPLE, 2, 512 + 95 * Math.cos((a * Math.PI) / 180), 290 + 95 * Math.sin((a * Math.PI) / 180), 58)), fill(YELLOW, 495, 270, 36, 40)],
  Segelboot: [[BROWN, 2, [260, 540], [760, 540], [680, 640], [340, 640], [260, 540]], [BLACK, 1, [512, 530], [512, 140]], [RED, 1, [530, 160], [740, 500], [530, 500], [530, 160]], [ORANGE, 1, [495, 220], [330, 500], [495, 500], [495, 220]], [BLUE, 2, [120, 670], [200, 650], [280, 670], [360, 650], [440, 670], [520, 650], [600, 670], [680, 650], [760, 670], [840, 650], [900, 670]]],
  Eis: [[BROWN, 2, [400, 390], [512, 700], [624, 390], [400, 390]], [BROWN, 0, [440, 400], [560, 560]], [BROWN, 0, [585, 400], [465, 560]], [RED, 3, ...arc(440, 330, 50)], [YELLOW, 3, ...arc(585, 330, 50)], [LIME, 3, ...arc(512, 230, 52)]],
  Brille: [ring(BLACK, 2, 350, 400, 120, 95), ring(BLACK, 2, 674, 400, 120, 95), [BLACK, 2, ...arc(512, 390, 44, 30, 180, 360)], [BLACK, 2, [232, 380], [150, 320]], [BLACK, 2, [792, 380], [874, 320]]],
  Herz: [[RED, 2, [512, 640], [300, 430], ...arc(406, 310, 118, 110, 160, 340), [512, 300], ...arc(618, 310, 118, 110, 200, 380), [724, 430], [512, 640]], fill(RED, 400, 300, 220, 150)],
  Schneemann: [ring(GREY, 1, 512, 580, 140, 130), ring(GREY, 1, 512, 370, 100, 92), ring(GREY, 1, 512, 215, 72, 66), [BLACK, 3, [470, 105], [554, 105]], [BLACK, 1, [420, 145], [604, 145]], [ORANGE, 1, [512, 215], [600, 228], [512, 234]], [BLACK, 1, [485, 195], [487, 197]], [BLACK, 1, [540, 195], [542, 197]], [BROWN, 1, [415, 350], [280, 270]], [BROWN, 1, [610, 350], [745, 270]]],
  Uhr: [ring(BLACK, 2, 512, 384, 250), ...[0, 90, 180, 270].map((a) => [BLACK, 2, [512 + 205 * Math.cos((a * Math.PI) / 180), 384 + 205 * Math.sin((a * Math.PI) / 180)], [512 + 230 * Math.cos((a * Math.PI) / 180), 384 + 230 * Math.sin((a * Math.PI) / 180)]] as Line), [RED, 2, [512, 384], [512, 220]], [RED, 2, [512, 384], [620, 440]]],
  Mond: [[YELLOW, 2, ...arc(512, 384, 240, 240, 60, 300), ...arc(640, 384, 208, 208, 270, 90)], [YELLOW, 1, [760, 200], [780, 220]], [YELLOW, 1, [820, 420], [840, 440]], [YELLOW, 1, [240, 160], [260, 180]]],
  Regenschirm: [[PURPLE, 2, ...arc(512, 390, 270, 220, 180, 360), [242, 390]], [PURPLE, 1, ...arc(377, 392, 135, 40, 180, 360), ...arc(647, 392, 135, 40, 180, 360)], [BLACK, 2, [512, 170], [512, 630], ...arc(470, 630, 42, 42, 0, 180)], [SKY, 1, [180, 120], [160, 180]], [SKY, 1, [860, 120], [840, 180]]],
  Apfel: [[RED, 2, [512, 290], ...arc(420, 420, 140, 170, 300, 90), ...arc(604, 420, 140, 170, 90, -120), [512, 290]], [BROWN, 2, [512, 290], [530, 190]], [GREEN, 2, [535, 220], [620, 160], [650, 200], [535, 225]]],
  Berg: [[GREY, 2, [120, 650], [400, 200], [540, 430], [680, 270], [910, 650], [120, 650]], [SKY, 1, [330, 315], [370, 350], [400, 310], [440, 350], [470, 315]], [SKY, 1, [630, 330], [670, 360], [700, 330], [735, 360]]],
  Regenbogen: [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE].map((c, i) => [c, 2, ...arc(512, 620, 390 - i * 34, 390 - i * 34, 180, 360)] as Line),
  Luftballon: [ring(RED, 2, 512, 270, 140, 170), [RED, 2, [512, 440], [490, 470], [534, 470], [512, 440]], [BLACK, 0, [512, 470], [540, 540], [490, 610], [520, 700]], [SKY, 1, ...arc(512, 270, 90, 115, 200, 260)]],
  Leiter: [[BROWN, 2, [400, 680], [430, 110]], [BROWN, 2, [624, 680], [594, 110]], ...[190, 290, 390, 490, 590].map((y) => [BROWN, 1, [420, y], [604, y]] as Line)],
  Schlüssel: [ring(YELLOW, 2, 300, 384, 110), ring(YELLOW, 1, 300, 384, 45), [YELLOW, 3, [420, 384], [800, 384]], [YELLOW, 2, [720, 390], [720, 480]], [YELLOW, 2, [790, 390], [790, 500]]],
  Pizza: [[BROWN, 3, ...arc(512, 330, 300, 120, 200, 340)], [ORANGE, 2, [235, 290], [512, 700], [790, 290]], ...([[430, 380], [580, 390], [510, 510]] as Point[]).map(([x, y]) => ring(RED, 2, x, y, 28)), [GREEN, 1, [480, 330], [510, 340]], [GREEN, 1, [500, 440], [530, 430]]],
  Kerze: [box(RED, 2, 440, 340, 144, 330), [BLACK, 1, [512, 335], [512, 290]], [ORANGE, 2, [512, 290], [470, 230], [512, 130], [554, 230], [512, 290]], [BROWN, 2, [360, 680], [664, 680]]],
  Pilz: [[RED, 2, ...arc(512, 390, 250, 220, 180, 360), [262, 390]], [BROWN, 2, [440, 400], [420, 650], [604, 650], [584, 400]], ring(GREY, 1, 420, 290, 30), ring(GREY, 1, 540, 240, 34), ring(GREY, 1, 640, 330, 26)],
  Stern: [[YELLOW, 2, ...Array.from({ length: 11 }, (_, i) => { const r = i % 2 ? 110 : 270; const a = ((i * 36 - 90) * Math.PI) / 180; return [512 + r * Math.cos(a), 390 + r * Math.sin(a)] as Point; })], fill(YELLOW, 460, 330, 104, 110)],
  Tasse: [[BLUE, 2, [320, 300], [340, 600], [640, 600], [660, 300], [320, 300]], [BLUE, 2, ...arc(665, 430, 90, 85, -80, 100)], [GREY, 1, [420, 250], [400, 200], [430, 160], [410, 110]], [GREY, 1, [540, 250], [520, 200], [550, 160], [530, 110]]],
};

/** Zwischenpunkte, damit die Linie beim Zuschauen gleichmäßig wächst */
function dense(points: Point[]): Point[] {
  const out: Point[] = [points[0]!];
  for (const [x, y] of points.slice(1)) {
    const [px, py] = out.at(-1)!;
    const n = Math.max(1, Math.round(Math.hypot(x - px, y - py) / 28));
    for (let i = 1; i <= n; i++) out.push([px + ((x - px) * i) / n, py + ((y - py) * i) / n]);
  }
  return out;
}
export const doodle = (word: string): Stroke[] | undefined =>
  DOODLES[word]?.map(([color, size, ...points], id) => ({ id, color, size, points: encode(dense(points)) }));
