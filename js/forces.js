// Sily v aute a skóre plynulosti.
//
// Od toho, čo cíti akcelerometer, odpočíta gravitáciu podľa náklonu z tilt.js.
// Zostane brzdenie, zrýchľovanie a sila v zákrute, v násobkoch gravitácie (g).
import { CONFIG } from './config.js';
import { dot, cross, unit } from './tilt.js';

const G = 9.81;

export class Forces {
  constructor() {
    this.score = 100;
    this.drivenS = 0;
    this.restart();
  }

  restart() {
    this.lastT = 0;
    this.first = [0, 0];
    this.now = [0, 0]; // [dopredu, doprava] = kam to tlačí človeka v aute
    this.zone = 'green';
  }

  // Volá sa pri každom údaji zo senzorov. driving = auto ide.
  add(t, force, tilt, driving) {
    const gap = t - this.lastT;
    if (gap <= 0) return;
    if (gap > 500) this.restart();
    this.lastT = t;
    if (!tilt.up || !tilt.forward || gap > 500) return;

    const { up } = tilt;
    const slope = dot(tilt.forward, up);
    const forward = unit(tilt.forward.map((f, i) => f - up[i] * slope));
    const left = cross(up, forward);
    // Brzdenie tlačí dopredu, zákruta doľava tlačí doprava. Zvislé otrasy sem nejdú vôbec.
    const push = [-dot(force, forward) / G, dot(force, left) / G];

    // Dvojité vyhladenie odfiltruje výtlky a mačacie hlavy.
    const dt = gap / 1000;
    const k = 1 - Math.exp(-dt / CONFIG.forceSmoothS);
    for (const i of [0, 1]) {
      this.first[i] += (push[i] - this.first[i]) * k;
      this.now[i] += (this.first[i] - this.now[i]) * k;
    }
    this.updateZone();
    if (driving) this.rate(dt);
  }

  get size() { return Math.hypot(this.now[0], this.now[1]); }

  // Späť na pokojnejšiu farbu až o kúsok nižšie, aby na hranici nepreblikávala.
  updateZone() {
    const zone = (g) => (g > CONFIG.forceRedG ? 'red' : g > CONFIG.forceOrangeG ? 'orange' : 'green');
    const next = zone(this.size);
    if (next !== this.zone && zone(this.size + 0.02) !== this.zone) this.zone = next;
  }

  // Čo je nad hranicou, uberá: čím silnejšie a dlhšie, tým viac. Pokojná jazda pomaly vracia k 100.
  rate(dt) {
    this.drivenS += dt;
    const over = this.size - CONFIG.forceOrangeG;
    if (over > 0) this.score = Math.max(0, this.score - over * CONFIG.scoreLossPerG * dt);
    else this.score += ((100 - this.score) * dt) / CONFIG.scoreRecoverS;
  }

  // Skóre ukáž, až keď je z čoho hodnotiť.
  snapshot(t) {
    const live = this.lastT > 0 && t - this.lastT < 1500;
    const score = this.drivenS >= CONFIG.scoreReadyS ? Math.round(this.score) : null;
    return {
      forward: live ? this.now[0] : null,
      right: live ? this.now[1] : null,
      zone: this.zone,
      score,
      scoreZone: score === null ? 'none' : score >= CONFIG.scoreGreen ? 'green' : score >= CONFIG.scoreOrange ? 'orange' : 'red',
    };
  }
}
