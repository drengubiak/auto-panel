// 3D kompas z vrstiev, ktoré skladá grafický čip (CSS 3D). Počas otáčania sa nič
// neprekresľuje, menia sa len polohy vrstiev. V pokoji animácia úplne stojí.
import { CONFIG } from './config.js';
import { norm360, shortestDelta } from './tracker.js';

const SVG = 'http://www.w3.org/2000/svg';
const TILT = 52;
const RIM_LAYERS = 4;

export const DIRECTIONS = [
  { short: 'S', name: 'sever' },
  { short: 'SV', name: 'severovýchod' },
  { short: 'V', name: 'východ' },
  { short: 'JV', name: 'juhovýchod' },
  { short: 'J', name: 'juh' },
  { short: 'JZ', name: 'juhozápad' },
  { short: 'Z', name: 'západ' },
  { short: 'SZ', name: 'severozápad' },
];

function el(parent, className) {
  const node = document.createElement('div');
  node.className = className;
  parent.appendChild(node);
  return node;
}

function svg(parent, tag, attrs) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  parent.appendChild(node);
  return node;
}

function drawTicks(parent) {
  const root = svg(parent, 'svg', { viewBox: '-100 -100 200 200' });
  for (let deg = 0; deg < 360; deg += 5) {
    const kind = deg % 45 === 0 ? 'major' : deg % 15 === 0 ? 'mid' : 'minor';
    const inner = { major: 84, mid: 89, minor: 92 }[kind];
    svg(root, 'line', { x1: 0, x2: 0, y1: -inner, y2: -96, class: `tick ${kind}`, transform: `rotate(${deg})` });
  }
  svg(root, 'circle', { r: 50, class: 'inner-ring' });
  svg(root, 'path', { d: 'M-2.6 -97 H2.6 V-82 H-2.6 Z', class: 'north' });
}

// Šípka = tvoje auto. Dve plôšky s iným odtieňom vyzerajú ako hrana.
function drawPointer(parent) {
  const root = svg(parent, 'svg', { viewBox: '-50 -50 100 100' });
  svg(root, 'path', { d: 'M0 -46 L0 22 L-30 40 Z', class: 'facet-light' });
  svg(root, 'path', { d: 'M0 -46 L30 40 L0 22 Z', class: 'facet-dark' });
}

export class Compass {
  constructor(host, onSector) {
    this.host = host;
    this.onSector = onSector;
    this.angle = null;
    this.velocity = 0;
    this.target = null;
    this.sector = null;
    this.frame = 0;
    this.lastTs = 0;

    this.scene = el(host, 'scene');
    const plate = el(this.scene, 'plate');
    for (let i = RIM_LAYERS; i > 0; i--) el(plate, `rim rim-${i}`);
    el(plate, 'face');
    this.dial = el(plate, 'dial');
    drawTicks(this.dial);
    drawPointer(el(plate, 'pointer-shadow'));
    drawPointer(el(plate, 'pointer'));
    this.labels = DIRECTIONS.map((d, i) => {
      const node = el(plate, `label ${i % 2 ? 'half' : 'main'}${i === 0 ? ' label-north' : ''}`);
      node.textContent = d.short;
      return node;
    });

    this.resize();
    new ResizeObserver(() => this.resize()).observe(host);
  }

  resize() {
    const size = Math.round(Math.min(this.host.clientWidth * 0.86, this.host.clientHeight * 1.12));
    if (!size || size === this.size) return;
    this.size = size;
    this.scene.style.setProperty('--d', `${size}px`);
    if (this.angle !== null) this.render();
  }

  reset() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.angle = this.target = this.sector = null;
    this.velocity = 0;
  }

  setHeading(deg) {
    if (deg === null || deg === this.target) return;
    this.target = deg;
    if (this.angle === null) { // prvý známy smer ukáž rovno
      this.angle = deg;
      this.render();
    } else if (!this.frame) {
      this.lastTs = 0;
      this.frame = requestAnimationFrame((ts) => this.animate(ts));
    }
  }

  // Tlmená pružina: plynulý rozbeh aj dobeh, bez prekmitnutia.
  animate(ts) {
    const dt = this.lastTs ? Math.min((ts - this.lastTs) / 1000, 0.05) : 1 / 60;
    this.lastTs = ts;
    const w = CONFIG.compassStiffness;
    const error = shortestDelta(this.angle, this.target);
    this.velocity += (w * w * error - 2 * w * this.velocity) * dt;
    this.angle = norm360(this.angle + this.velocity * dt);

    if (Math.abs(error) < 0.05 && Math.abs(this.velocity) < 0.1) {
      this.angle = this.target;
      this.velocity = 0;
      this.frame = 0;
    } else {
      this.frame = requestAnimationFrame((t) => this.animate(t));
    }
    this.render();
  }

  render() {
    this.dial.style.transform = `translateZ(1px) rotateZ(${(-this.angle).toFixed(2)}deg)`;

    this.labels.forEach((node, i) => {
      const a = ((i * 45 - this.angle) * Math.PI) / 180;
      const front = (Math.cos(a) + 1) / 2; // 1 = pred autom, 0 = za autom
      const radius = this.size * (0.315 - 0.04 * front ** 4); // miesto pre väčšie písmeno vpredu
      const x = (Math.sin(a) * radius).toFixed(1);
      const y = (-Math.cos(a) * radius).toFixed(1);
      const scale = (0.85 + 0.5 * front ** 4).toFixed(3);
      node.style.transform =
        `translate3d(${x}px, ${y}px, ${(this.size * 0.06).toFixed(1)}px) rotateX(${-TILT}deg) scale(${scale})`;
      node.style.opacity = (0.4 + 0.6 * front ** 2).toFixed(2);
    });

    this.updateSector();
  }

  updateSector() {
    if (this.sector !== null &&
        Math.abs(shortestDelta(this.sector * 45, this.angle)) <= 22.5 + CONFIG.labelHysteresisDeg) return;
    this.sector = Math.round(this.angle / 45) % 8;
    this.onSector(DIRECTIONS[this.sector]);
  }
}
