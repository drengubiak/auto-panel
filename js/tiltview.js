// Obrázky auta: zozadu náklon do strán, zboku stúpanie a klesanie.
import { CONFIG } from './config.js';

const SVG = 'http://www.w3.org/2000/svg';

function svg(parent, tag, attrs) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  parent.appendChild(node);
  return node;
}

// Kolesá stoja na čiare y = 0, okolo jej stredu sa auto nakláňa.
function drawRear(car) {
  svg(car, 'rect', { x: -31, y: -13, width: 11, height: 13, rx: 2.5, class: 'car-tire' });
  svg(car, 'rect', { x: 20, y: -13, width: 11, height: 13, rx: 2.5, class: 'car-tire' });
  svg(car, 'path', { d: 'M-24 -31 L-18 -48 Q-17 -51 -13 -51 H13 Q17 -51 18 -48 L24 -31 Z', class: 'car-top' });
  svg(car, 'path', { d: 'M-19 -32 L-14.5 -46 Q-14 -47.5 -12 -47.5 H12 Q14 -47.5 14.5 -46 L19 -32 Z', class: 'car-glass' });
  svg(car, 'path', { d: 'M-28 -33 H28 Q34 -32 34 -25 V-11 Q34 -7 30 -7 H-30 Q-34 -7 -34 -11 V-25 Q-34 -32 -28 -33 Z', class: 'car-body' });
  svg(car, 'rect', { x: -32, y: -28, width: 14, height: 6, rx: 2, class: 'car-light' });
  svg(car, 'rect', { x: 18, y: -28, width: 14, height: 6, rx: 2, class: 'car-light' });
  svg(car, 'rect', { x: -10, y: -20, width: 20, height: 6, rx: 1, class: 'car-plate' });
}

function drawSide(car) { // predok je vpravo
  svg(car, 'path', { d: 'M-34 -27 L-22 -41 Q-20 -43 -16 -43 H6 Q10 -43 13 -40 L26 -27 Z', class: 'car-top' });
  svg(car, 'path', { d: 'M-27 -28 L-18 -38.5 Q-17 -39.5 -15 -39.5 H-6 V-28 Z M-2 -28 V-39.5 H5 Q8 -39.5 10 -37.5 L20 -28 Z', class: 'car-glass' });
  svg(car, 'path', { d: 'M-46 -26 Q-46 -29 -42 -29 H27 Q43 -27 46 -20 Q48 -14 46 -10 Q45 -8 42 -8 H-43 Q-47 -8 -47 -12 Z', class: 'car-body' });
  svg(car, 'rect', { x: -47, y: -25, width: 5, height: 6, rx: 1.5, class: 'car-light' });
  svg(car, 'rect', { x: 38, y: -22, width: 7, height: 5, rx: 2, class: 'car-lamp' });
  for (const x of [-28, 28]) {
    svg(car, 'circle', { cx: x, cy: -9, r: 9, class: 'car-tire' });
    svg(car, 'circle', { cx: x, cy: -9, r: 4, class: 'car-rim' });
  }
}

class Gauge {
  constructor(host, draw, words) {
    this.words = words; // [záporný smer, rovina, kladný smer]
    const picture = svg(host, 'svg', { viewBox: '-62 -62 124 84', class: 'tilt-picture', 'aria-hidden': 'true' });
    svg(picture, 'line', { x1: -60, x2: 60, y1: 0, y2: 0, class: 'horizon' });
    this.car = svg(picture, 'g', { class: 'car' });
    svg(this.car, 'line', { x1: -52, x2: 52, y1: 0, y2: 0, class: 'road' });
    draw(this.car);

    const text = document.createElement('div');
    text.className = 'tilt-text';
    this.number = document.createElement('div');
    this.number.className = 'tilt-number';
    this.word = document.createElement('div');
    this.word.className = 'tilt-word';
    text.append(this.number, this.word);
    host.appendChild(text);
    this.show(null, 1);
  }

  show(deg, side) {
    const angle = deg === null ? 0 : Math.max(-40, Math.min(40, deg * CONFIG.tiltPictureGain)) * side;
    if (this.angle === undefined || Math.abs(angle - this.angle) > 0.1) {
      this.angle = angle;
      this.car.style.transform = `rotate(${angle.toFixed(1)}deg)`;
    }
    // Číslo zmeň, až keď je zmena zreteľná, inak by na hranici preblikávalo.
    if (deg === null) this.value = null;
    else if (this.value === null || this.value === undefined || Math.abs(deg - this.value) > 0.7) this.value = Math.round(deg);
    const number = this.value === null ? '–' : `${Math.abs(this.value)}°`;
    const word = this.value === null ? '' : this.words[Math.sign(this.value) + 1];
    if (this.number.textContent !== number) this.number.textContent = number;
    if (this.word.textContent !== word) this.word.textContent = word;
  }
}

export class TiltView {
  constructor(rollHost, pitchHost) {
    this.roll = new Gauge(rollHost, drawRear, ['doľava', 'rovno', 'doprava']);
    this.pitch = new Gauge(pitchHost, drawSide, ['klesanie', 'rovina', 'stúpanie']);
  }

  show(roll, pitch) {
    this.roll.show(roll, 1);
    this.pitch.show(pitch, -1); // predok vpravo: stúpanie otáča auto proti hodinám
  }
}
