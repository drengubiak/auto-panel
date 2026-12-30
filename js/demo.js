// Simulovaná jazda. Vyrába vymyslené polohy a posiela ich tou istou cestou ako
// skutočné GPS, takže sa skúša aj výpočet. Na obrazovke vždy svieti nápis DEMO.

// s = trvanie v sekundách, kmh = cieľová rýchlosť, turn = zatáčanie v °/s,
// noHeading = GPS nedá smer (musí sa vypočítať), noSignal = tunel
const ROUTE = [
  { s: 4, kmh: 0, turn: 0 },
  { s: 8, kmh: 48, turn: 0 },
  { s: 6, kmh: 30, turn: 15 },
  { s: 7, kmh: 50, turn: 0 },
  { s: 6, kmh: 26, turn: -20 },   // cez sever späť, kratšou stranou
  { s: 7, kmh: 45, turn: 0 },
  { s: 7, kmh: 0, turn: 0 },      // semafor
  { s: 6, kmh: 35, turn: 0 },
  { s: 9, kmh: 28, turn: -20 },
  { s: 10, kmh: 50, turn: 0, noHeading: true },
  { s: 13, kmh: 50, turn: 0, noSignal: true },
  { s: 8, kmh: 50, turn: 4 },
  { s: 10, kmh: 24, turn: 18 },
  { s: 5, kmh: 40, turn: 0 },
];

const STEP_S = 0.1;
const ACCEL = 9; // km/h za sekundu
const M_PER_DEG = 111195;

export class Demo {
  constructor(onFix) {
    this.onFix = onFix;
    this.lat = 49;
    this.lon = 20;
    this.heading = 340;
    this.kmh = 0;
    this.index = 0;
    this.left = ROUTE[0].s;
  }

  start() {
    this.tick();
    this.timer = setInterval(() => this.tick(), 1000);
  }

  stop() { clearInterval(this.timer); }

  tick() {
    for (let t = 0; t < 1 - 1e-9; t += STEP_S) this.step(STEP_S);
    const leg = ROUTE[this.index];
    if (leg.noSignal) return;
    const jitter = () => (Math.random() - 0.5) * 2 / M_PER_DEG;
    this.onFix({
      time: Date.now(),
      lat: this.lat + jitter(),
      lon: this.lon + jitter(),
      accuracy: 6,
      speed: this.kmh / 3.6,
      heading: leg.noHeading || this.kmh < 1 ? null : (this.heading + 360) % 360,
    });
  }

  step(dt) {
    this.left -= dt;
    if (this.left <= 0) {
      this.index = (this.index + 1) % ROUTE.length;
      this.left += ROUTE[this.index].s;
    }
    const leg = ROUTE[this.index];
    const diff = leg.kmh - this.kmh;
    this.kmh += Math.sign(diff) * Math.min(Math.abs(diff), ACCEL * dt);
    this.heading = (this.heading + leg.turn * dt + 360) % 360;

    const m = (this.kmh / 3.6) * dt;
    const rad = (this.heading * Math.PI) / 180;
    this.lat += (m * Math.cos(rad)) / M_PER_DEG;
    this.lon += (m * Math.sin(rad)) / (M_PER_DEG * Math.cos((this.lat * Math.PI) / 180));
  }
}
