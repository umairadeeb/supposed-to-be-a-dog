// Doodles for the screenshot script, on the game's 1024x768 canvas. One per word in its prompt pack.
const BLACK = '#111111', RED = '#ff595e', YELLOW = '#ffca3a', GREEN = '#34d399', BLUE = '#1982c4',
  PURPLE = '#6a4c93', PINK = '#f957a8', BROWN = '#8b5a2b', ORANGE = '#f5821f', SKY = '#a8dcff';

const path = (color, points, size = 10) => ({ color, size, points });
const line = (color, ...xy) => path(color, pairs(xy));
const pairs = (xy) => Array.from({ length: xy.length / 2 }, (_, i) => [xy[2 * i], xy[2 * i + 1]]);
const oval = (color, cx, cy, rx, ry = rx, size = 10) =>
  path(color, Array.from({ length: 41 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    return [Math.round(cx + rx * Math.cos(a)), Math.round(cy + ry * Math.sin(a))];
  }), size);
const fill = (color, x, y) => ({ color, size: 10, points: [[x, y]], fill: true });

export const ART = {
  cat: [
    oval(BLACK, 512, 420, 220, 190), line(BLACK, 340, 300, 330, 130, 450, 240), line(BLACK, 574, 240, 694, 130, 684, 300),
    fill(ORANGE, 512, 330), oval(BLACK, 430, 370, 30, 40), oval(BLACK, 594, 370, 30, 40), fill(GREEN, 430, 370), fill(GREEN, 594, 370),
    line(PINK, 485, 450, 540, 450, 512, 485, 485, 450), line(BLACK, 512, 485, 470, 525), line(BLACK, 512, 485, 554, 525),
    line(BLACK, 390, 460, 210, 430), line(BLACK, 390, 490, 215, 505), line(BLACK, 634, 460, 814, 430), line(BLACK, 634, 490, 809, 505),
  ],
  house: [
    line(BLACK, 270, 340, 270, 640, 750, 640, 750, 340, 270, 340), line(BLACK, 230, 340, 512, 120, 794, 340, 230, 340),
    fill(YELLOW, 500, 500), fill(RED, 512, 250), line(BLACK, 455, 640, 455, 470, 575, 470, 575, 640), fill(BROWN, 515, 560),
    line(BLACK, 310, 400, 310, 490, 400, 490, 400, 400, 310, 400), fill(SKY, 355, 445),
    line(BLACK, 630, 400, 630, 490, 720, 490, 720, 400, 630, 400), fill(SKY, 675, 445), line(GREEN, 120, 650, 900, 650),
  ],
  sun: [
    oval(ORANGE, 512, 384, 150), fill(YELLOW, 512, 384),
    ...Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      return line(ORANGE, ...[190, 300].flatMap((r) => [Math.round(512 + r * Math.cos(a)), Math.round(384 + r * Math.sin(a))]));
    }),
    oval(BLACK, 460, 350, 14, 20), oval(BLACK, 564, 350, 14, 20), line(BLACK, 440, 430, 475, 465, 512, 476, 549, 465, 584, 430),
  ],
  fish: [
    oval(BLACK, 470, 390, 240, 150), line(BLACK, 700, 390, 860, 260, 860, 520, 700, 390), fill(ORANGE, 470, 390), fill(RED, 810, 390),
    oval(BLACK, 340, 350, 28), line(BLACK, 250, 430, 300, 450, 350, 440), line(BLACK, 470, 250, 520, 390, 470, 530),
    oval(BLUE, 180, 230, 28), oval(BLUE, 140, 140, 20), line(BLUE, 130, 640, 230, 600, 330, 640, 430, 600, 530, 640, 630, 600, 730, 640, 830, 600),
  ],
  tree: [
    line(BLACK, 460, 650, 470, 430, 560, 430, 570, 650, 460, 650), fill(BROWN, 515, 560), oval(GREEN, 515, 280, 230, 180),
    fill(GREEN, 515, 280), oval(RED, 420, 240, 30), oval(RED, 610, 220, 30), oval(RED, 540, 340, 30),
    fill(RED, 420, 240), fill(RED, 610, 220), fill(RED, 540, 340), line(GREEN, 200, 660, 830, 660),
  ],
  flower: [
    line(GREEN, 512, 390, 500, 690), line(GREEN, 505, 570, 410, 500, 505, 610), line(GREEN, 503, 540, 610, 480, 502, 590),
    ...Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return oval(PINK, Math.round(512 + 125 * Math.cos(a)), Math.round(290 + 125 * Math.sin(a)), 68);
    }),
    oval(ORANGE, 512, 290, 60), fill(YELLOW, 512, 290),
  ],
  boat: [
    line(BLACK, 250, 490, 790, 490, 690, 620, 350, 620, 250, 490), fill(BROWN, 512, 550), line(BLACK, 512, 490, 512, 120),
    line(BLACK, 530, 140, 760, 440, 530, 440, 530, 140), fill(RED, 600, 350), line(BLACK, 495, 180, 320, 440, 495, 440, 495, 180),
    fill(YELLOW, 450, 370), line(BLUE, 150, 660, 250, 620, 350, 660, 450, 620, 550, 660, 650, 620, 750, 660, 870, 620),
  ],
  snail: [
    oval(BLACK, 570, 420, 180), oval(BLACK, 585, 425, 110), oval(BLACK, 600, 430, 45), fill(PURPLE, 420, 420),
    fill(PINK, 500, 420), line(BLACK, 180, 640, 800, 640, 760, 580, 640, 570), line(BLACK, 180, 640, 210, 440, 300, 420, 390, 500, 410, 560),
    line(BLACK, 230, 440, 190, 320), line(BLACK, 290, 425, 320, 310), oval(BLACK, 190, 305, 18), oval(BLACK, 320, 295, 18),
  ],
  balloon: [
    oval(BLACK, 512, 270, 180, 210), fill(RED, 512, 270), line(BLACK, 490, 500, 534, 500, 512, 478, 490, 500),
    line(BLACK, 512, 500, 480, 560, 540, 610, 490, 670, 520, 720), oval(PINK, 440, 190, 30, 50),
    oval(BLUE, 800, 420, 90, 110), fill(BLUE, 800, 420), line(BLACK, 800, 530, 780, 690),
  ],
  car: [
    line(BLACK, 180, 520, 190, 420, 330, 400, 420, 270, 660, 270, 750, 400, 860, 430, 860, 520, 180, 520), fill(BLUE, 500, 470),
    line(BLACK, 440, 300, 390, 390, 520, 390, 520, 300, 440, 300), fill(SKY, 460, 350),
    line(BLACK, 560, 300, 560, 390, 690, 390, 640, 300, 560, 300), fill(SKY, 600, 350),
    oval(BLACK, 320, 530, 80), oval(BLACK, 710, 530, 80), fill(BLACK, 320, 560), fill(BLACK, 710, 560), line(BLACK, 100, 620, 940, 620),
  ],
};
