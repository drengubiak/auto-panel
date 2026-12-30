// Kruh so silami: bodka ide tam, kam to v aute tlačí teba. Vedľa je skóre plynulosti.
import { CONFIG } from './config.js';

const SVG = 'http://www.w3.org/2000/svg';
const R = 50;

export class ForceView {
  constructor(host) {
    const add = (tag, attrs) => {
      const node = document.createElementNS(SVG, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      this.picture.appendChild(node);
      return node;
    };
    this.picture = document.createElementNS(SVG, 'svg');
    this.picture.setAttribute('viewBox', '-56 -56 112 112');
    this.picture.setAttribute('class', 'force-picture');
    this.picture.setAttribute('aria-hidden', 'true');
    add('circle', { r: R, class: 'force-plate' });
    add('path', { d: `M${-R} 0H${R}M0 ${-R}V${R}`, class: 'force-cross' });
    add('circle', { r: (CONFIG.forceOrangeG / CONFIG.forceMaxG) * R, class: 'force-ring orange' });
    add('circle', { r: (CONFIG.forceRedG / CONFIG.forceMaxG) * R, class: 'force-ring red' });
    this.dot = add('circle', { r: 8, class: 'force-dot' });

    const text = document.createElement('div');
    this.number = document.createElement('div');
    this.number.className = 'score-number';
    this.word = document.createElement('div');
    this.word.className = 'score-word';
    text.append(this.number, this.word);
    host.append(this.picture, text);
  }

  showDot({ forward, right, zone }) {
    const known = forward !== null;
    let x = known ? (right / CONFIG.forceMaxG) * R : 0;
    let y = known ? (-forward / CONFIG.forceMaxG) * R : 0;
    const far = Math.hypot(x, y);
    if (far > R) { x *= R / far; y *= R / far; }
    const place = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    if (place !== this.place) this.dot.style.transform = this.place = place;
    const state = known ? zone : 'none';
    if (this.dot.dataset.zone !== state) this.dot.dataset.zone = state;
  }

  showScore({ score, scoreZone }) {
    const number = score === null ? '–' : String(score);
    if (this.number.textContent !== number) this.number.textContent = number;
    const word = score === null ? 'skóre po chvíli jazdy' : 'plynulosť';
    if (this.word.textContent !== word) this.word.textContent = word;
    if (this.number.dataset.zone !== scoreZone) this.number.dataset.zone = scoreZone;
  }
}
