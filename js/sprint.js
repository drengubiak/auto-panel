// Čas z 0 na 50 a z 0 na 100 km/h. GPS dáva rýchlosť asi raz za sekundu,
// presný začiatok a prejdenie hranice sa dopočítajú medzi meraniami. Je to len orientačné.
export const GOALS = [50, 100];
const STILL_KMH = 1.5;
const MAX_S = 60; // pomalšie rozbiehanie sa neráta

export class Sprint {
  constructor() {
    this.last = null;
    this.run = null;
    this.results = Object.fromEntries(GOALS.map((g) => [g, { last: null, best: null }]));
  }

  get measuring() { return this.run !== null && !this.run.done; }

  add(t, kmh) {
    const prev = this.last;
    this.last = { t, kmh };
    if (!prev || kmh < STILL_KMH) { this.run = null; return; }

    if (prev.kmh < STILL_KMH) {
      this.run = { from: prev.t, start: null, top: kmh, done: false };
      return;
    }
    if (!this.run) return;
    const { run } = this;
    // Výpadok GPS alebo spomalenie meranie ukončí.
    if (t - prev.t > 2500 || kmh < run.top - 5) { this.run = null; return; }
    run.top = Math.max(run.top, kmh);

    if (run.start === null) {
      const rise = (kmh - prev.kmh) / (t - prev.t);
      const back = rise > 0 ? prev.kmh / rise : Infinity;
      run.start = Math.max(run.from, prev.t - back);
    }
    for (const goal of GOALS) {
      if (prev.kmh >= goal || kmh < goal) continue;
      const cross = prev.t + ((goal - prev.kmh) / (kmh - prev.kmh)) * (t - prev.t);
      const s = (cross - run.start) / 1000;
      const result = this.results[goal];
      if (s <= MAX_S) {
        result.last = s;
        result.best = result.best === null ? s : Math.min(result.best, s);
      }
      if (goal === GOALS.at(-1)) run.done = true;
    }
  }
}
