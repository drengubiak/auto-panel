// Kilometre so zákazníkmi: jedno tlačidlo na začiatok a koniec zákazky, súčet za zmenu.
// Pamätá si len metre. Žiadne trasy, časy ani zoznam jázd.
const SAVE_EVERY_M = 50;
const ASK_MS = 8000; // otázka na vynulovanie sa bez odpovede sama zruší

const km = (m) => `${(m / 1000).toFixed(1).replace('.', ',')} km`;
const metres = (v) => (Number.isFinite(v) && v >= 0 ? v : 0);

export class Rides {
  constructor(nodes) {
    this.nodes = nodes; // { title, value, note, main, side }
    this.asking = false;
    this.timer = 0;
    // Tlačidlá samy neprepínajú doplnok.
    nodes.main.addEventListener('click', (e) => { e.stopPropagation(); this.tapMain(); });
    nodes.side.addEventListener('click', (e) => { e.stopPropagation(); this.tapSide(); });
    this.open(null);
  }

  // store: { load(), save(údaje) } alebo null (demo nič neukladá)
  open(store) {
    this.store = store;
    const saved = store?.load() ?? {};
    this.totalM = metres(saved.totalM);                                  // dokončené zákazky
    this.rideM = Number.isFinite(saved.rideM) ? metres(saved.rideM) : null; // bežiaca, inak null
    // Appka bola počas zákazky zavretá, prejdené kilometre nepozná.
    this.partial = Boolean(saved.partial) || this.rideM !== null;
    this.unsavedM = 0;
    this.setAsking(false);
    this.save();
  }

  get running() { return this.rideM !== null; }

  // estimated: po výpadku GPS poznáme len priamu vzdialenosť, nie skutočnú cestu
  add(m, estimated) {
    if (!this.running || !(m > 0)) return;
    this.rideM += m;
    this.unsavedM += m;
    if (estimated) this.partial = true;
    if (estimated || this.unsavedM >= SAVE_EVERY_M) this.save();
    this.show();
  }

  save() {
    this.unsavedM = 0;
    this.store?.save({ totalM: this.totalM, rideM: this.rideM, partial: this.partial });
  }

  tapMain() {
    if (this.asking) {
      this.totalM = 0;
      this.partial = false;
    } else if (this.running) {
      this.totalM += this.rideM;
      this.rideM = null;
    } else {
      this.rideM = 0;
    }
    this.save();
    this.setAsking(false);
  }

  // „Koniec zmeny“ sa najprv opýta. Dvojité ťuknutie na to isté miesto nič nevymaže.
  tapSide() { this.setAsking(!this.asking); }

  setAsking(asking) {
    clearTimeout(this.timer);
    this.asking = asking;
    if (asking) this.timer = setTimeout(() => this.setAsking(false), ASK_MS);
    this.show();
  }

  show() {
    const { title, value, note, main, side } = this.nodes;
    const { running, asking } = this;
    const sum = this.totalM + (this.rideM ?? 0);
    title.textContent = asking ? 'Máš to zapísané?' : running ? 'Táto zákazka' : 'So zákazníkmi za zmenu';
    value.textContent = km(running ? this.rideM : sum);
    value.dataset.state = running ? 'run' : sum > 0 ? 'done' : 'idle';
    note.textContent = [running ? `za zmenu ${km(sum)}` : '', this.partial ? 'časť km môže chýbať' : ''].filter(Boolean).join(' · ');
    main.textContent = asking ? 'Vynulovať' : running ? 'Koniec zákazky' : 'Štart zákazky';
    main.dataset.state = running || asking ? 'run' : 'idle';
    side.textContent = asking ? 'Späť' : 'Koniec zmeny';
    side.hidden = running || sum === 0;
  }
}
