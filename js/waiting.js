// Mini stopky na čakanie na zákazníka. Bežia ďalej, aj keď appku medzitým zavrieš.
const MAX_MS = 12 * 3600 * 1000; // staršie čakanie je zabudnuté, nepokračuj v ňom
const two = (n) => String(n).padStart(2, '0');

export function formatWait(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

export class Waiting {
  constructor(title, time, button) {
    Object.assign(this, { title, time, button, store: null, since: 0, lastMs: null, timer: 0 });
    button.addEventListener('click', (e) => {
      e.stopPropagation(); // ťuknutie na tlačidlo neprepína doplnok
      this.toggle();
    });
    this.show();
  }

  // store: { load(), save(číslo) } alebo null (demo nič neukladá)
  open(store) {
    this.store = store;
    this.lastMs = null;
    const since = store ? Number(store.load()) || 0 : 0;
    const age = Date.now() - since;
    this.since = since && age >= 0 && age < MAX_MS ? since : 0;
    this.show();
  }

  toggle() {
    const now = Date.now();
    if (this.since) {
      this.lastMs = now - this.since;
      this.since = 0;
    } else {
      this.since = now;
    }
    if (this.store) this.store.save(this.since);
    this.show();
  }

  show() {
    clearTimeout(this.timer);
    const running = this.since > 0;
    const ms = running ? Date.now() - this.since : this.lastMs;
    this.title.textContent = running ? 'Čakám na zákazníka' : ms === null ? 'Čakanie na zákazníka' : 'Čakal si';
    this.time.textContent = formatWait(ms || 0);
    this.time.dataset.state = running ? 'run' : ms === null ? 'idle' : 'done';
    this.button.textContent = running ? 'Nastúpil' : 'Čakám';
    this.button.dataset.state = running ? 'run' : 'idle';
    if (running) this.timer = setTimeout(() => this.show(), 1005 - (ms % 1000));
  }
}
