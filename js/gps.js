// Skutočné GPS z iPhonu.
import { CONFIG } from './config.js';

const OPTIONS = { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 };

export class Gps {
  constructor({ onFix, onDenied, onAllowed }) {
    this.onFix = onFix;
    this.onDenied = onDenied;
    this.onAllowed = onAllowed;
    this.watchId = null;
    this.answered = false; // či už používateľ odpovedal na otázku o polohe
    this.lastAt = 0;
    this.restartedAt = 0;
  }

  start() {
    this.watch();
    setInterval(() => this.check(), 1000);
  }

  watch() {
    if (this.watchId !== null) navigator.geolocation.clearWatch(this.watchId);
    this.restartedAt = Date.now();
    this.watchId = navigator.geolocation.watchPosition(
      (p) => this.receive(p), (e) => this.fail(e), OPTIONS);
  }

  // Kým svieti otázka na povolenie, sledovanie nereštartuj, zrušilo by ju to.
  restart() {
    if (this.answered) this.watch();
  }

  // Safari v stoji niekedy prestane polohu hlásiť a novú dá až po reštarte
  // sledovania. Bez toho by appka na semafore hlásila stratu signálu.
  check() {
    if (document.hidden) return;
    const now = Date.now();
    const helped = this.lastAt >= this.restartedAt;
    const wait = helped ? CONFIG.gpsSilenceMs : CONFIG.gpsRetryMs;
    if (now - Math.max(this.lastAt, this.restartedAt) > wait) this.restart();
  }

  receive(pos) {
    this.answered = true;
    if (Date.now() - pos.timestamp > CONFIG.lostMs) return; // stará, zapamätaná poloha
    this.lastAt = Date.now();
    this.onAllowed();
    const c = pos.coords;
    this.onFix({
      time: pos.timestamp,
      lat: c.latitude,
      lon: c.longitude,
      accuracy: c.accuracy,
      speed: c.speed,
      heading: c.heading,
      altitude: c.altitude,
      altitudeAccuracy: c.altitudeAccuracy,
    });
  }

  fail(err) {
    // Ostatné chyby (bez signálu, vypršaný čas) rieši kontrola veku polohy.
    if (err.code === err.PERMISSION_DENIED) {
      this.answered = false;
      this.onDenied();
    } else {
      this.answered = true;
    }
  }
}
