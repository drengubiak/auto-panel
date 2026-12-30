// Stĺpec rýchlosti z dielikov ako ukazovateľ hlasitosti: zelená, oranžová, červená.
// Čiarka nad ním chvíľu drží najvyššiu dosiahnutú rýchlosť.
import { CONFIG } from './config.js';

const zoneOf = (kmh) => (kmh > CONFIG.speedRedKmh ? 'red' : kmh > CONFIG.speedOrangeKmh ? 'orange' : 'green');

export class SpeedMeter {
  constructor(host, number) {
    this.number = number;
    this.level = 0;   // čo stĺpec práve ukazuje
    this.target = 0;  // kam sa má plynulo dostať
    this.peak = 0;
    this.peakAt = 0;
    this.lit = 0;
    this.frame = 0;
    this.timer = 0;

    const { speedMaxKmh: max, speedStepKmh: step } = CONFIG;
    const bars = document.createElement('div');
    bars.className = 'meter-bars';
    this.bars = [];
    for (let top = step; top <= max; top += step) {
      const bar = document.createElement('i');
      bar.className = `bar ${zoneOf(top)}`;
      this.bars.push(bar);
      bars.prepend(bar);
    }
    this.mark = document.createElement('b');
    this.mark.className = 'meter-peak';
    bars.append(this.mark);

    const scale = document.createElement('div');
    scale.className = 'meter-scale';
    for (const kmh of [0, CONFIG.speedOrangeKmh, CONFIG.speedRedKmh, max]) {
      const label = document.createElement('span');
      label.textContent = kmh;
      label.style.bottom = `${(kmh / max) * 100}%`;
      scale.append(label);
    }
    host.append(scale, bars);
  }

  // kmh = null znamená, že rýchlosť nepoznáme: stĺpec zhasne.
  set(kmh) {
    this.colorNumber(kmh);
    this.target = Math.min(kmh || 0, CONFIG.speedMaxKmh);
    if (kmh === null) this.peak = 0;
    this.wake();
  }

  reset() {
    this.level = this.peak = 0;
    this.set(null);
  }

  wake() {
    clearTimeout(this.timer);
    if (this.frame) return;
    this.lastTs = 0;
    this.frame = requestAnimationFrame((ts) => this.animate(ts));
  }

  animate(ts) {
    const dt = this.lastTs ? Math.min((ts - this.lastTs) / 1000, 0.1) : 1 / 60;
    this.lastTs = ts;
    this.level += (this.target - this.level) * (1 - Math.exp(-dt / CONFIG.speedSmoothS));
    if (Math.abs(this.target - this.level) < 0.2) this.level = this.target;

    if (this.level >= this.peak) {
      this.peak = this.level;
      this.peakAt = ts;
    }
    const holdLeft = CONFIG.speedPeakHoldMs - (ts - this.peakAt);
    if (holdLeft <= 0) this.peak = Math.max(this.level, this.peak - 25 * dt);
    this.draw();

    this.frame = 0;
    if (this.level !== this.target || (holdLeft <= 0 && this.peak > this.level)) {
      this.frame = requestAnimationFrame((t) => this.animate(t));
    } else if (this.peak > this.level) {
      this.timer = setTimeout(() => this.wake(), holdLeft); // dovtedy netreba kresliť
    }
  }

  draw() {
    const lit = Math.ceil(this.level / CONFIG.speedStepKmh - 0.05);
    while (this.lit < lit) this.bars[this.lit++].classList.add('on');
    while (this.lit > lit) this.bars[--this.lit].classList.remove('on');
    // Čiarku ukáž, len keď je zreteľne nad stĺpcom.
    this.mark.style.opacity = this.peak - this.level > CONFIG.speedStepKmh ? 1 : 0;
    this.mark.style.bottom = `${((this.peak / CONFIG.speedMaxKmh) * 100).toFixed(1)}%`;
  }

  // Pri jazde presne na hranici by farba čísla preblikávala, preto späť mení až o 2 km/h nižšie.
  colorNumber(kmh) {
    let zone = 'none';
    if (kmh !== null) {
      zone = zoneOf(kmh);
      const slack = zoneOf(kmh + 2);
      if (zone !== this.zone && slack === this.zone) zone = this.zone;
    }
    this.zone = zone;
    if (this.number.dataset.zone !== zone) this.number.dataset.zone = zone;
  }
}
