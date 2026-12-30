// Simulovaná jazda. Vyrába vymyslené GPS aj pohybové senzory a posiela ich tou
// istou cestou ako skutočné, takže sa skúša aj výpočet. Na obrazovke svieti DEMO.
import { cross, unit } from './tilt.js';

// s = trvanie v sekundách, kmh = cieľová rýchlosť, turn = zatáčanie v °/s (+ doprava),
// up = stúpanie v °, lean = náklon cesty doprava v °,
// rate = ako prudko mení rýchlosť v km/h za sekundu,
// noHeading = GPS nedá smer (musí sa vypočítať), noSignal = tunel
const ROUTE = [
  { s: 6, kmh: 0, turn: 0 },
  { s: 9, kmh: 48, turn: 0 },
  { s: 6, kmh: 30, turn: 15 },
  { s: 8, kmh: 50, turn: 0, up: 6 },
  { s: 6, kmh: 26, turn: -20, up: 3 }, // cez sever späť, kratšou stranou
  { s: 7, kmh: 45, turn: 0, up: -5 },
  { s: 8, kmh: 0, turn: 0, rate: 15 }, // semafor, prudké brzdenie
  { s: 7, kmh: 35, turn: 0, lean: 4 },
  { s: 9, kmh: 28, turn: -20, lean: -3 },
  { s: 10, kmh: 50, turn: 0, noHeading: true },
  { s: 13, kmh: 50, turn: 0, up: -4, noSignal: true },
  { s: 8, kmh: 50, turn: 4, up: 4 },
  { s: 10, kmh: 24, turn: 18, lean: 5 },
  { s: 5, kmh: 40, turn: 0 },
];

const STEP_S = 0.02;
const G = 9.81;
const RAD = Math.PI / 180;
const M_PER_DEG = 111195;

const noise = (size) => (Math.random() + Math.random() + Math.random() - 1.5) * size;
const toward = (now, goal, step) => now + Math.sign(goal - now) * Math.min(Math.abs(goal - now), step);

// Stĺpce matice: predok, ľavý bok a strecha auta vo svete (x východ, y sever, z hore).
function carAxes(headingDeg, pitchDeg, leanDeg) {
  const h = headingDeg * RAD, p = pitchDeg * RAD, l = leanDeg * RAD;
  const forward = [Math.sin(h) * Math.cos(p), Math.cos(h) * Math.cos(p), Math.sin(p)];
  const left0 = [-Math.cos(h), Math.sin(h), 0];
  const up0 = cross(forward, left0);
  const mix = (i) => left0[i] * Math.cos(l) + up0[i] * Math.sin(l);
  const left = [mix(0), mix(1), mix(2)];
  return [forward, left, cross(forward, left)];
}

// Telefón v držiaku: na šírku, displej k vodičovi, sklonený dozadu a natočený nabok.
function phoneAxes(yawDeg, backDeg) {
  const y = yawDeg * RAD, b = backDeg * RAD;
  const screen = unit([-Math.cos(y) * Math.cos(b), -Math.sin(y) * Math.cos(b), Math.sin(b)]);
  const x = unit(cross([0, 0, 1], screen)); // na šírku: os x vodorovne
  return [x, cross(screen, x), screen];
}

export class Demo {
  constructor({ onFix, onMotion, time = Date.now(), holderYaw = 20, holderBack = 15 }) {
    this.onFix = onFix;
    this.onMotion = onMotion;
    this.time = time;
    this.phone = phoneAxes(holderYaw, holderBack);
    Object.assign(this, { lat: 49, lon: 20, altitude: 300, heading: 340, kmh: 0, turn: 0, up: 0, lean: 0 });
    this.index = 0;
    this.left = ROUTE[0].s;
    this.sinceFix = 1;
    this.axes = carAxes(this.heading, 0, 0);
    this.velocity = [0, 0, 0];
  }

  start() {
    this.timer = setInterval(() => {
      // Po návrate z pozadia nedobiehaj celý zameškaný čas naraz.
      if (Date.now() - this.time > 1000) this.time = Date.now() - 20;
      while (this.time + STEP_S * 1000 <= Date.now()) this.step();
    }, 20);
  }

  stop() { clearInterval(this.timer); }

  get leg() { return ROUTE[this.index]; }

  step() {
    const dt = STEP_S;
    this.time += dt * 1000;
    this.left -= dt;
    if (this.left <= 0) {
      this.index = (this.index + 1) % ROUTE.length;
      this.left += this.leg.s;
    }
    const { kmh, turn, up = 0, lean = 0, rate = 6 } = this.leg;
    this.kmh = toward(this.kmh, kmh, rate * dt);
    this.turn = toward(this.turn, this.kmh > 5 ? turn : 0, 15 * dt);
    this.up = toward(this.up, up, 3 * dt);
    this.lean = toward(this.lean, lean, 3 * dt);
    this.heading = (this.heading + this.turn * dt + 360) % 360;
    this.move(dt);
    this.sense(dt);

    this.sinceFix += dt;
    if (this.sinceFix >= 1) {
      this.sinceFix -= 1;
      if (!this.leg.noSignal) this.locate();
    }
  }

  move(dt) {
    const m = (this.kmh / 3.6) * dt;
    this.altitude += m * Math.sin(this.up * RAD);
    this.lat += (m * Math.cos(this.heading * RAD)) / M_PER_DEG;
    this.lon += (m * Math.sin(this.heading * RAD)) / (M_PER_DEG * Math.cos(this.lat * RAD));
  }

  sense(dt) {
    const old = this.axes;
    this.axes = carAxes(this.heading, this.up, this.lean);
    const v = this.axes[0].map((c) => (c * this.kmh) / 3.6);
    const force = v.map((c, i) => (c - this.velocity[i]) / dt + (i === 2 ? G : 0));
    this.velocity = v;

    // Otáčanie auta z rozdielu osí: ω = ½ Σ os × zmena osi
    let spin = [0, 0, 0];
    this.axes.forEach((axis, i) => {
      const c = cross(old[i], axis.map((a, k) => (a - old[i][k]) / dt));
      spin = spin.map((s, k) => s + c[k] / 2);
    });

    const shake = this.kmh > 2 ? 2.5 : 0.05; // otrasy z cesty
    const toPhone = (world) => {
      const car = this.axes.map((axis) => axis[0] * world[0] + axis[1] * world[1] + axis[2] * world[2]);
      return this.phone.map((p) => p[0] * car[0] + p[1] * car[1] + p[2] * car[2]);
    };
    this.onMotion(this.time,
      toPhone(force).map((f) => f + noise(shake)),
      toPhone(spin).map((s) => s / RAD + noise(this.kmh > 2 ? 2 : 0.1) + 0.05));
  }

  locate() {
    this.onFix({
      time: this.time,
      lat: this.lat + noise(1) / M_PER_DEG,
      lon: this.lon + noise(1) / M_PER_DEG,
      accuracy: 6,
      speed: this.kmh / 3.6,
      heading: this.leg.noHeading || this.kmh < 1 ? null : this.heading,
      altitude: this.altitude + noise(2),
      altitudeAccuracy: 5,
    });
  }
}
