// Z polôh GPS počíta rýchlosť, smer a stav signálu.
// Polohy drží len v pamäti a len niekoľko sekúnd. Nič neukladá ani neposiela.
import { CONFIG } from './config.js';

const RAD = Math.PI / 180;
const MS_TO_KMH = 3.6;

export const norm360 = (deg) => ((deg % 360) + 360) % 360;

// Rozdiel uhlov kratšou stranou, v rozsahu -180 až 180.
export const shortestDelta = (from, to) => norm360(to - from + 180) - 180;

export function distanceM(a, b) {
  const x = (b.lon - a.lon) * RAD * Math.cos(((a.lat + b.lat) / 2) * RAD);
  const y = (b.lat - a.lat) * RAD;
  return Math.hypot(x, y) * 6371000;
}

export function bearingDeg(a, b) {
  const x = (b.lon - a.lon) * Math.cos(((a.lat + b.lat) / 2) * RAD);
  const y = b.lat - a.lat;
  return norm360(Math.atan2(x, y) / RAD);
}

const valid = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

export class Tracker {
  constructor() { this.reset(); }

  reset() {
    this.history = [];
    this.lastTime = 0;       // čas poslednej polohy podľa GPS
    this.anyAt = null;       // kedy prišla akákoľvek poloha
    this.goodAt = null;      // kedy prišla dostatočne presná poloha
    this.accuracy = null;
    this.speedKmh = null;
    this.heading = null;
    this.moving = false;
    this.headingFresh = false;
    this.altitude = null;
    this.startTrip(null);
  }

  // Kilometre a čas od ťuknutia na Štart. Je to len súčet, žiadna trasa.
  startTrip(now) {
    this.tripStart = now;
    this.tripM = 0;
    this.driveMs = 0;
    this.standMs = 0;
    this.maxKmh = null;
    this.tripPoint = null; // posledná už započítaná poloha
  }

  // fix: { time, lat, lon, accuracy, speed (m/s | null), heading (° | null) }
  // Vráti true, keď sa poloha dala použiť.
  addFix(fix, now) {
    if (fix.time <= this.lastTime) return false;
    this.lastTime = fix.time;
    this.anyAt = now;
    this.accuracy = fix.accuracy;
    if (!(fix.accuracy <= CONFIG.maxAccuracyM)) return false;

    if (this.goodAt !== null && now - this.goodAt > CONFIG.lostMs) {
      this.history = [];
      this.moving = false;
    }
    this.goodAt = now;
    this.history = this.history.filter((p) => fix.time - p.time <= CONFIG.trackMaxAgeMs);

    let from = this.trackStart(fix);
    if (from && this.derivedKmh(from, fix) > CONFIG.maxDerivedKmh) {
      this.history = [];
      from = null;
    }
    this.speedKmh = this.speedOf(fix, from);
    this.moving = this.speedKmh !== null &&
      this.speedKmh >= (this.moving ? CONFIG.moveOffKmh : CONFIG.moveOnKmh);

    this.headingFresh = false;
    if (this.moving) {
      const h = valid(fix.heading) ? norm360(fix.heading) : from && bearingDeg(from, fix);
      if (h !== null) {
        this.heading = h;
        this.headingFresh = true;
      }
    }
    this.addAltitude(fix);
    this.addDistance(fix);
    this.history.push(fix);
    return true;
  }

  addAltitude({ altitude, altitudeAccuracy: error }) {
    if (typeof altitude !== 'number' || !valid(error) || error > CONFIG.maxAltitudeErrorM) return;
    this.altitude = this.altitude === null ? altitude : this.altitude + (altitude - this.altitude) * 0.15;
  }

  addDistance(fix) {
    const last = this.tripPoint;
    const point = { ...fix, kmh: this.speedKmh };
    if (!last) { this.tripPoint = point; return; }
    const ms = fix.time - last.time;
    if (ms <= 3000 && last.kmh !== null && point.kmh !== null) {
      const kmh = (last.kmh + point.kmh) / 2;
      if (kmh >= CONFIG.zeroBelowKmh) {
        this.tripM += (kmh / MS_TO_KMH) * (ms / 1000);
        this.driveMs += ms;
        // Najvyššia až z dvoch meraní po sebe, aby neplatil jeden výstrelok GPS.
        this.maxKmh = Math.max(this.maxKmh ?? 0, Math.min(last.kmh, point.kmh));
      } else {
        this.standMs += ms;
      }
    } else {
      // Po výpadku signálu (tunel) započítaj aspoň priamu vzdialenosť.
      const m = distanceM(last, fix);
      if (m < Math.max(CONFIG.trackMinM, fix.accuracy)) {
        // V stoji sa GPS ozýva zriedka. Keď obe merania hovoria nula, auto stálo celý čas.
        const still = (p) => p.kmh !== null && p.kmh < CONFIG.zeroBelowKmh;
        if (!still(last) || !still(point)) return;
        this.standMs += ms;
      } else if (this.derivedKmh(last, fix) <= CONFIG.maxDerivedKmh) {
        this.tripM += m;
        this.driveMs += ms;
      }
    }
    this.tripPoint = point;
  }

  // Najnovšia staršia poloha, ktorá je dosť ďaleko na spoľahlivý výpočet.
  trackStart(fix) {
    const min = Math.max(CONFIG.trackMinM, fix.accuracy);
    for (let i = this.history.length - 1; i >= 0; i--) {
      if (distanceM(this.history[i], fix) >= min) return this.history[i];
    }
    return null;
  }

  speedOf(fix, from) {
    if (valid(fix.speed)) return fix.speed * MS_TO_KMH;
    const old = this.history.find((p) => fix.time - p.time >= CONFIG.standMs);
    if (old && distanceM(old, fix) < CONFIG.standM) return 0;
    return from ? this.derivedKmh(from, fix) : null; // keď nevieme, nič netvrdíme
  }

  derivedKmh(from, fix) {
    return (distanceM(from, fix) / ((fix.time - from.time) / 1000)) * MS_TO_KMH;
  }

  // signal: waiting | ok | stale | weak | lost
  snapshot(now) {
    const goodAge = this.goodAt === null ? Infinity : now - this.goodAt;
    const anyAge = this.anyAt === null ? Infinity : now - this.anyAt;

    let signal;
    if (goodAge <= CONFIG.staleMs) signal = 'ok';
    else if (goodAge <= CONFIG.lostMs) signal = 'stale';
    else if (anyAge <= CONFIG.lostMs) signal = 'weak';
    else signal = this.anyAt === null ? 'waiting' : 'lost';

    const usable = signal === 'ok' || signal === 'stale';
    const kmh = usable ? this.speedKmh : null;
    return {
      signal,
      accuracy: this.accuracy,
      speedKmh: kmh === null ? null : (kmh < CONFIG.zeroBelowKmh ? 0 : Math.round(kmh)),
      altitude: usable ? this.altitude : null,
      tripKm: this.tripM / 1000,
      avgKmh: this.driveMs > 10000 ? (this.tripM / this.driveMs) * 1000 * MS_TO_KMH : null,
      maxKmh: this.maxKmh,
      standMs: this.standMs,
      tripMs: this.tripStart === null ? 0 : now - this.tripStart,
      heading: this.heading,
      headingLive: signal === 'ok' && this.moving && this.headingFresh,
    };
  }
}
