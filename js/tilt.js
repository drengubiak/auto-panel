// Náklon auta z gyroskopu, akcelerometra a rýchlosti z GPS.
//
// Gyroskop sleduje rýchle zmeny náklonu. Akcelerometer ho pomaly opravuje, ale
// najprv sa z neho odpočíta zrýchľovanie, brzdenie a odstredivá sila v zákrute.
//
// Všetky vektory sú v osiach telefónu. Dôležité smery:
//   up      = kde je práve hore (odhad)
//   level   = kde je hore, keď auto stojí na rovine (z kalibrácie)
//   forward = predok auta, left = ľavý bok auta
import { CONFIG } from './config.js';

const RAD = Math.PI / 180;
const G = 9.81;

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => mul(a, 1 / (len(a) || 1));
const flatten = (a, normal) => add(a, normal, -dot(a, normal)); // priemet do roviny
const angleDeg = (a, b) => Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) / RAD;

function mean(samples, pick) {
  let sum = [0, 0, 0];
  for (const s of samples) sum = add(sum, pick(s));
  return mul(sum, 1 / samples.length);
}

// Pre každé možné oneskorenie GPS jeden súčet porovnaní senzorov s rýchlosťou.
const emptyLearn = () => CONFIG.gpsLagChoicesMs.map((lag) => ({ lag, sum: [0, 0, 0], weight: 0, energy: 0 }));
const agreement = (l) => dot(l.sum, l.sum) / (l.weight * l.energy || 1); // 1 = všetko sedí

export class Tilt {
  // store: { load(), save(data) } alebo null (demo nič neukladá)
  constructor(store = null) {
    this.store = store;
    this.level = null;
    this.learn = emptyLearn();
    this.bias = [0, 0, 0];
    this.restart();
    const saved = store && store.load();
    if (saved) {
      this.level = saved.level;
      this.learn = saved.learn;
    }
    this.updateForward();
  }

  // Po prerušení (appka na pozadí) začni odhad odznova. Kalibrácia ostáva.
  restart() {
    this.up = null;
    this.samples = [];
    this.lastT = 0;
    this.speeds = [];
    this.batchEnd = 0;
    this.gpsAt = 0;
    this.shown = null;
    this.movedSince = 0;
  }

  // ---------- Senzory (asi 60-krát za sekundu) ----------
  // force: čo cíti akcelerometer v m/s² (v pokoji smeruje hore), gyro: °/s
  addMotion(t, force, gyroDeg) {
    const gap = t - this.lastT;
    if (gap <= 0) return;
    if (this.lastT && gap > 500) this.restart();
    const dt = this.lastT ? gap / 1000 : 0;
    this.lastT = t;

    const raw = mul(gyroDeg, RAD);
    const gyro = add(raw, this.bias, -1);
    if (this.up) this.up = unit(add(this.up, cross(this.up, gyro), dt));
    this.samples.push({ t, force, raw, gyro, up: this.up });
    while (t - this.samples[0].t > 5000) this.samples.shift();

    if (!this.up) {
      if (t - this.samples[0].t >= 800) {
        this.up = unit(mean(this.samples, (s) => s.force));
        this.samples = [];
        this.batchEnd = t;
      }
      return;
    }
    // Bez GPS opravuj náklon opatrne a len podľa samotných senzorov.
    if (t - this.batchEnd > 2500) this.correct(t - 2000, t - 1000, null);
    this.smooth(dt);
  }

  // ---------- Rýchlosť z GPS (asi raz za sekundu) ----------
  addSpeed(t, mps) {
    const prev = this.speeds[0];
    this.speeds = [{ t, mps }];
    this.gpsAt = this.lastT;
    if (!prev || t - prev.t < 300 || t - prev.t > 3000) return;
    const speed = { from: prev.mps, to: mps };
    this.learnForward(prev.t, t, speed);
    this.correct(prev.t - this.lag, t - this.lag, speed);
  }

  between(t1, t2) {
    const part = this.samples.filter((s) => s.t > t1 && s.t <= t2 && s.up);
    return part.length < 10 ? null : part;
  }

  // Oprava náklonu priemerom z jedného úseku. Otrasy sa v priemere vyrušia.
  correct(t1, t2, speed) {
    const part = this.between(t1, t2);
    this.batchEnd = Math.max(this.batchEnd, t2);
    if (!part) return;

    const dt = (t2 - t1) / 1000;
    const force = mean(part, (s) => s.force);
    const up = unit(mean(part, (s) => s.up));
    const turn = dot(mean(part, (s) => s.gyro), up); // rad/s, kladné = doľava
    const accel = speed ? (speed.to - speed.from) / dt : 0;
    const v = speed ? (speed.from + speed.to) / 2 : 0;
    const standing = Boolean(speed) && Math.max(speed.from, speed.to) < 0.3;

    if (standing) this.learnBias(part);

    // Bez GPS nepoznáme rýchlosť, preto v zákrute radšej neopravuj vôbec.
    if (!speed && Math.abs(turn) > 3 * RAD) return;

    let gravity = force;
    if (this.forward) {
      gravity = add(gravity, this.forward, -accel);
      gravity = add(gravity, this.left, -v * turn);
    }
    const tau = standing ? CONFIG.tiltStandS : speed ? CONFIG.tiltDriveS : CONFIG.tiltNoGpsS;
    const calm = 1 / (1 + (accel / 1.5) ** 2 + ((v * turn) / 2) ** 2);
    const gain = (1 - Math.exp(-dt / tau)) * (standing ? 1 : calm);
    this.up = unit(add(this.up, add(unit(gravity), up, -1), gain));
  }

  // Gyroskop v stoji má ukazovať nulu. Čo ukazuje navyše, to odpočítavaj.
  learnBias(part) {
    const raw = mean(part, (s) => s.raw);
    if (len(raw) < 1 * RAD) this.bias = add(this.bias, add(raw, this.bias, -1), 0.2);
  }

  // ---------- Kde je predok auta ----------
  // Pri rozbiehaní a brzdení porovná smer sily so zmenou rýchlosti z GPS.
  learnForward(t1, t2, speed) {
    const accel = (speed.to - speed.from) / ((t2 - t1) / 1000);
    if (!this.level || Math.abs(accel) < 0.5 || speed.from + speed.to < 2) return;
    const windows = this.learn.map((l) => this.between(t1 - l.lag, t2 - l.lag));
    if (windows.some((part) => !part)) return;

    const pushes = [];
    for (const part of windows) {
      const up = unit(mean(part, (s) => s.up));
      if (Math.abs(dot(mean(part, (s) => s.gyro), up)) > 4 * RAD) return; // v zákrute nie
      pushes.push(flatten(flatten(mean(part, (s) => s.force), up), this.level));
    }
    const keep = 0.99; // staršie merania pomaly zabúdaj
    this.learn.forEach((l, i) => {
      l.sum = add(mul(l.sum, keep), pushes[i], accel);
      l.weight = l.weight * keep + accel * accel;
      l.energy = l.energy * keep + dot(pushes[i], pushes[i]);
    });
    this.updateForward();
    this.save();
  }

  updateForward() {
    this.learned = false;
    this.lag = CONFIG.gpsLagMs;
    this.forward = this.left = null;
    if (!this.level) return;

    // Prvý odhad: displej je otočený k vodičovi, teda dozadu.
    const guess = flatten([0, 0, -1], this.level);
    if (len(guess) > 0.3) this.forward = unit(guess);

    const best = this.learn.reduce((a, b) => (agreement(b) > agreement(a) ? b : a));
    if (best.weight >= CONFIG.forwardWeight) {
      const scale = len(best.sum) / best.weight; // 1 = sila presne sedí s GPS
      const sensible = !this.forward || dot(best.sum, this.forward) > 0;
      if (agreement(best) > 0.6 && scale > 0.5 && scale < 1.6 && sensible) {
        this.forward = unit(best.sum);
        this.lag = best.lag;
        this.learned = true;
      }
    }
    if (this.forward) this.left = cross(this.level, this.forward);
  }

  // ---------- Kalibrácia ----------
  // Vráti null, keď sa podarila, inak dôvod: 'nodata' alebo 'shaking'.
  calibrate(windowMs = 1500) {
    const part = this.samples.filter((s) => this.lastT - s.t <= windowMs);
    if (part.length < 20) return 'nodata';
    const force = mean(part, (s) => s.force);
    const spread = Math.sqrt(part.reduce((sum, s) => sum + len(add(s.force, force, -1)) ** 2, 0) / part.length);
    const spin = Math.max(...part.map((s) => len(s.gyro))) / RAD;
    if (spread > 0.6 || spin > 6 || Math.abs(len(force) - G) > 0.6) return 'shaking';

    const old = this.level;
    this.level = this.up = unit(force);
    if (old && angleDeg(old, this.level) < 8) {
      // Držiak je skoro rovnako: predok si nechaj, ale over ho novými rozjazdmi.
      this.learn = this.learn.map((l) => {
        const k = Math.min(1, CONFIG.forwardWeight / (l.weight || 1));
        return { lag: l.lag, sum: mul(flatten(l.sum, this.level), k), weight: l.weight * k, energy: l.energy * k };
      });
    } else {
      this.learn = emptyLearn();
    }
    this.shown = null;
    this.updateForward();
    this.save();
    return null;
  }

  save() {
    if (this.store) this.store.save({ level: this.level, learn: this.learn });
  }

  // ---------- Výsledok ----------
  // roll: + doprava, pitch: + stúpanie, v stupňoch
  current() {
    if (!this.up || !this.forward) return null;
    return {
      pitch: Math.asin(Math.min(1, Math.max(-1, dot(this.up, this.forward)))) / RAD,
      roll: Math.atan2(dot(this.up, this.left), dot(this.up, this.level)) / RAD,
    };
  }

  // Jemné vyhladenie, aby auto na displeji neposkakovalo na výtlkoch.
  smooth(dt) {
    const now = this.current();
    if (!now) { this.shown = null; return; }
    if (!this.shown) this.shown = { ...now };
    const k = 1 - Math.exp(-dt / CONFIG.tiltSmoothS);
    this.shown.pitch += (now.pitch - this.shown.pitch) * k;
    this.shown.roll += (now.roll - this.shown.roll) * k;

    const off = angleDeg(this.up, this.level);
    if (off < CONFIG.holderMovedDeg) this.movedSince = 0;
    else if (!this.movedSince) this.movedSince = this.lastT;
  }

  // state: waiting | uncalibrated | moved | learning | ok
  snapshot(t) {
    let state = 'ok';
    if (!this.up || t - this.lastT > 1500) state = 'waiting';
    else if (!this.level || !this.shown) state = 'uncalibrated';
    else if (this.movedSince && this.lastT - this.movedSince > 3000) state = 'moved';
    else if (!this.learned) state = 'learning';
    const usable = state === 'ok' || state === 'learning';
    return {
      state,
      pitch: usable ? this.shown.pitch : null,
      roll: usable ? this.shown.roll : null,
      gps: Boolean(this.gpsAt) && this.lastT - this.gpsAt < CONFIG.lostMs,
    };
  }
}
