// Shared template definitions: used by the print page, the scanner and the projector display.
// Page units are 1/100 inch on US Letter (850 x 1100). Creature artwork lives in a 700x700
// "box" coordinate space (y down) that maps 1:1 onto the scanned texture.

export const PAGE = { w: 850, h: 1100 };
export const BOX = { x: 75, y: 140, size: 700 };
export const NAME_BOX = { x: 175, y: 868, w: 500, h: 92 };
export const MARKER = {
  size: 100, // printed size including the white quiet border
  centers: [[80, 80], [770, 80], [770, 1020], [80, 1020]], // TL, TR, BR, BL
};
export const MARKER_DICT = 'ARUCO_4X4_1000';
export const MARKER_BASE = 40;
export const OUTLINE = 5; // printed outline width
export const OUT = { size: 768, nameW: 640, nameH: 118 }; // scan output pixels

export const markerIds = (t) => [0, 1, 2, 3].map((k) => MARKER_BASE + t * 4 + k);

const circ = (cx, cy, r) => `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z`;

// ---------------------------------------------------------------- Owl (front view, wings spread)
const owlChevrons = [[325, 385], [375, 385], [350, 425], [320, 465], [380, 465], [350, 505]]
  .map(([x, y]) => `M ${x - 13} ${y} L ${x} ${y + 11} L ${x + 13} ${y}`).join(' ');
const owlWingR = 'M 445 270 Q 540 262 630 290 M 452 315 Q 520 315 585 330 M 456 352 Q 500 352 535 360';
const owlWingL = 'M 255 270 Q 160 262 70 290 M 248 315 Q 180 315 115 330 M 244 352 Q 200 352 165 360';

const OWL = {
  id: 0, key: 'owl', label: 'Snowy Owl', title: 'Draw an Owl',
  blurb: 'Give your owl wild colours. It will soar over the winter forest.',
  world: 190, ground: 650, // on-screen size of the 700-unit box, in world units
  layers: [
    { shape: `M 350 182 Q 372 180 392 168 L 418 128 Q 438 175 440 215
      C 510 205 600 172 674 152 Q 664 250 630 290 Q 620 320 585 330 Q 570 355 535 360
      Q 520 385 485 390 Q 470 405 455 405 C 470 470 455 545 400 575
      Q 400 600 398 625 Q 375 650 350 648 Q 325 650 302 625 Q 300 600 300 575
      C 245 545 230 470 245 405 Q 230 405 215 390 Q 180 385 165 360 Q 130 355 115 330
      Q 80 320 70 290 Q 36 250 26 152 C 100 172 190 205 260 215
      Q 262 175 282 128 L 308 168 Q 328 180 350 182 Z` },
  ],
  details: [
    'M 350 228 C 320 205 262 215 265 268 C 268 318 320 325 350 312 C 380 325 432 318 435 268 C 438 215 380 205 350 228',
    circ(310, 265, 30), circ(390, 265, 30),
    'M 339 292 L 361 292 L 350 317 Z',
    owlChevrons, owlWingR, owlWingL,
    'M 333 590 L 330 640 M 367 590 L 370 640',
  ],
  dots: [[313, 268, 11], [387, 268, 11]],
};

// ---------------------------------------------------------------- Deer (side view, facing right)
const DEER = {
  id: 1, key: 'deer', label: 'Winter Deer', title: 'Draw a Deer',
  blurb: 'Decorate your deer however you like. It will wander the snowy meadow.',
  world: 250, ground: 632,
  legs: [
    { x0: 430, x1: 486, phase: 0 },
    { x0: 486, x1: 545, phase: Math.PI },
    { x0: 150, x1: 220, phase: Math.PI * 0.5 },
    { x0: 220, x1: 280, phase: Math.PI * 1.5 },
  ],
  layers: [
    { tubes: [
      { d: 'M 462 420 L 458 528 L 464 610', w: 34 },
      { d: 'M 196 420 L 184 505 L 200 560 L 196 610', w: 34 },
    ] },
    { tubes: [
      { d: 'M 512 420 L 518 525 L 512 610', w: 36 },
      { d: 'M 246 420 L 234 510 L 250 562 L 244 610', w: 36 },
    ] },
    { tubes: [
      { d: 'M 585 182 C 576 140 560 112 545 78', w: 16 },
      { d: 'M 570 130 L 600 104', w: 14 },
      { d: 'M 557 102 L 528 84', w: 14 },
      { d: 'M 606 180 C 612 142 622 118 640 92', w: 16 },
      { d: 'M 616 134 L 648 126', w: 14 },
    ] },
    { shape: 'M 182 336 C 162 318 150 300 158 286 C 174 292 186 312 192 332 Z' },
    { shape: `M 175 330 C 230 290 400 290 470 300 C 505 270 530 230 555 195
      C 575 175 610 170 630 190 C 650 205 672 215 668 232 C 664 247 645 250 625 247
      C 600 245 590 250 578 262 C 565 300 555 350 530 395 C 515 430 480 445 430 445
      C 350 452 270 450 220 440 C 180 430 160 400 165 360 C 168 345 170 335 175 330 Z` },
    { shape: 'M 583 200 C 562 180 552 158 560 144 C 582 150 598 170 600 194 Z' },
  ],
  details: [
    'M 445 596 L 481 596 M 494 596 L 530 596 M 178 596 L 214 596 M 226 596 L 262 596',
    'M 300 330 Q 310 322 320 330 M 360 318 Q 370 310 380 318 M 250 360 Q 260 352 270 360 M 410 330 Q 420 322 430 330',
  ],
  dots: [[620, 206, 7], [664, 229, 6]],
};

// ---------------------------------------------------------------- Penguin (front view, with bow tie)
const PENGUIN = {
  id: 2, key: 'penguin', label: 'Party Penguin', title: 'Draw a Penguin',
  blurb: 'Dress your penguin up for New Year’s Eve. It will waddle along the snow.',
  world: 165, ground: 656,
  layers: [
    { shape: 'M 470 262 C 540 300 580 400 592 472 C 560 474 520 424 478 384 Z' },
    { shape: 'M 230 262 C 160 300 120 400 108 472 C 140 474 180 424 222 384 Z' },
    { shape: 'M 372 588 C 382 640 412 656 452 650 C 447 630 422 604 402 594 Z' },
    { shape: 'M 328 588 C 318 640 288 656 248 650 C 253 630 278 604 298 594 Z' },
    { shape: 'M 350 88 C 452 88 490 200 495 330 C 500 470 470 600 350 610 C 230 600 200 470 205 330 C 210 200 248 88 350 88 Z' },
  ],
  details: [
    'M 350 272 C 292 272 266 318 266 392 C 266 486 296 566 350 576 C 404 566 434 486 434 392 C 434 318 408 272 350 272',
    circ(315, 172, 17), circ(385, 172, 17),
    'M 328 204 Q 350 198 372 204 L 350 240 Z',
    'M 350 258 L 308 236 L 308 280 Z M 350 258 L 392 236 L 392 280 Z', circ(350, 258, 9),
  ],
  dots: [[318, 175, 7], [382, 175, 7]],
};

// ---------------------------------------------------------------- Ice skater (side view, gliding right)
const SKATER = {
  id: 3, key: 'skater', label: 'Ice Skater', title: 'Draw an Ice Skater',
  blurb: 'Colour in the outfit, hat and scarf. They will glide across the frozen pond.',
  world: 230, ground: 648,
  layers: [
    { tubes: [
      { d: 'M 352 268 Q 300 258 268 252 L 205 236', w: 28 }, // back arm
    ] },
    { tubes: [
      { d: 'M 318 400 L 225 428 L 140 452', w: 36 }, // free leg
      { d: 'M 340 405 L 352 500 L 340 585', w: 38 }, // skating leg
    ] },
    { shape: 'M 154 434 L 158 476 L 86 478 C 80 464 92 456 108 450 L 110 438 Z' }, // back boot
    { tubes: [{ d: 'M 78 494 L 160 494', w: 6 }, { d: 'M 300 644 L 398 644', w: 6 }] }, // blades
    { shape: 'M 318 572 L 364 572 C 366 590 388 598 396 612 L 396 628 L 316 628 Z' }, // front boot
    { shape: `M 345 255 C 375 245 400 250 410 265 C 416 300 402 340 392 370
      C 410 395 420 420 428 442 C 382 454 300 452 262 434 C 284 406 300 386 318 366
      C 322 330 326 290 345 255 Z` }, // coat
    { shape: 'M 356 250 C 322 246 284 228 246 240 C 260 252 256 266 242 280 C 286 272 322 276 360 276 Z' }, // scarf
    { tubes: [{ d: 'M 398 270 Q 445 300 478 300 L 542 296', w: 28 }] }, // front arm
    { shape: circ(397, 200, 42) }, // head
    { shape: 'M 352 196 C 350 150 380 140 400 140 C 428 141 446 165 442 196 C 410 186 384 186 352 196 Z' }, // hat
    { shape: circ(402, 127, 17) }, // pompom
  ],
  details: [
    'M 302 640 L 302 628 M 392 640 L 392 628 M 92 490 L 94 478 M 150 490 L 150 478',
    'M 300 420 L 300 446 M 340 416 L 340 450 M 380 416 L 380 448',
    'M 362 162 Q 398 156 434 166',
    'M 420 214 Q 428 220 436 214',
  ],
  dots: [[424, 198, 5]],
};

export const TEMPLATES = [OWL, DEER, PENGUIN, SKATER];
export const byKey = Object.fromEntries(TEMPLATES.map((t) => [t.key, t]));

// ---------------------------------------------------------------- Rendering helpers (canvas)
// All functions expect ctx already transformed into box units.

export function drawMask(ctx, tpl, pad = 3) {
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const layer of tpl.layers) {
    if (layer.shape) {
      const p = new Path2D(layer.shape);
      ctx.fill(p);
      ctx.lineWidth = OUTLINE + pad * 2;
      ctx.stroke(p);
    } else {
      for (const t of layer.tubes) {
        ctx.lineWidth = t.w + OUTLINE * 2 + pad * 2;
        ctx.stroke(new Path2D(t.d));
      }
    }
  }
  ctx.restore();
}

// Draw the coloring-book artwork. fill(i) returns a fill style per layer (or null for white).
export function drawArtwork(ctx, tpl, fill = () => '#fff', ink = '#111') {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  tpl.layers.forEach((layer, i) => {
    const f = fill(i) || '#fff';
    if (layer.shape) {
      const p = new Path2D(layer.shape);
      ctx.fillStyle = f; ctx.fill(p);
      ctx.strokeStyle = ink; ctx.lineWidth = OUTLINE; ctx.stroke(p);
    } else {
      ctx.strokeStyle = ink;
      for (const t of layer.tubes) { ctx.lineWidth = t.w + OUTLINE * 2; ctx.stroke(new Path2D(t.d)); }
      ctx.strokeStyle = f;
      for (const t of layer.tubes) { ctx.lineWidth = t.w; ctx.stroke(new Path2D(t.d)); }
    }
  });
  ctx.strokeStyle = ink; ctx.lineWidth = OUTLINE * 0.7;
  for (const d of tpl.details) ctx.stroke(new Path2D(d));
  ctx.fillStyle = ink;
  for (const [x, y, r] of tpl.dots) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

// Same artwork as SVG markup (for crisp printing).
export function artworkSVG(tpl) {
  let s = '';
  for (const layer of tpl.layers) {
    if (layer.shape) {
      s += `<path d="${layer.shape}" fill="#fff" stroke="#111" stroke-width="${OUTLINE}" stroke-linejoin="round"/>`;
    } else {
      for (const t of layer.tubes) s += `<path d="${t.d}" fill="none" stroke="#111" stroke-width="${t.w + OUTLINE * 2}" stroke-linecap="round" stroke-linejoin="round"/>`;
      for (const t of layer.tubes) s += `<path d="${t.d}" fill="none" stroke="#fff" stroke-width="${t.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  }
  for (const d of tpl.details) s += `<path d="${d}" fill="none" stroke="#111" stroke-width="${OUTLINE * 0.7}" stroke-linecap="round" stroke-linejoin="round"/>`;
  for (const [x, y, r] of tpl.dots) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#111"/>`;
  return s;
}
