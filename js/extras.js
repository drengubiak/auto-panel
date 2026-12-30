// Doplnky vpravo, ktoré ukazujú len čísla: Zrýchlenie, Slnko a Rýchlosti.
import { GOALS } from './sprint.js';

const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const seconds = (s) => (s === null ? '–' : `${s.toFixed(1).replace('.', ',')} s`);

function block(host, tag, className) {
  const node = document.createElement(tag);
  node.className = className;
  host.append(node);
  return node;
}

// Dva stĺpce: nadpis, číslo a drobný text. Pod nimi jeden spoločný riadok.
class Pair {
  constructor(host, titles) {
    this.cells = titles.map((title) => {
      const cell = block(host, 'div', 'pair');
      block(cell, 'small', '').textContent = title;
      return { value: block(cell, 'b', ''), note: block(cell, 'small', '') };
    });
    this.footer = block(host, 'div', 'pair-footer');
  }

  show(values, notes, footer) {
    this.cells.forEach((cell, i) => {
      setText(cell.value, values[i]);
      setText(cell.note, notes[i]);
    });
    setText(this.footer, footer);
  }
}

export function duration(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

const clock = (ms) => {
  const d = new Date(ms);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export class ExtrasView {
  constructor(sprintHost, sunHost, speedsHost) {
    this.sprint = new Pair(sprintHost, GOALS.map((g) => `0 – ${g} km/h`));
    this.sun = new Pair(sunHost, ['východ', 'západ']);
    this.speeds = new Pair(speedsHost, ['priemer v jazde', 'najvyššia']);
  }

  showSprint(sprint) {
    const results = GOALS.map((g) => sprint.results[g]);
    this.sprint.show(
      results.map((r) => seconds(r.last)),
      results.map((r) => (r.best === null ? '' : `naj ${seconds(r.best)}`)),
      sprint.measuring ? 'meriam…' : 'orientačne, začni zo státia',
    );
  }

  // times: { rise, set } alebo null, keď ešte nepoznáme polohu
  showSun(times, now) {
    if (!times) return this.sun.show(['–', '–'], ['', ''], 'čaká na polohu');
    const { rise, set } = times;
    let text;
    if (now < rise) text = `slnko vyjde o ${duration(rise - now)}`;
    else if (now < set) text = `do západu ${duration(set - now)}`;
    else text = 'slnko už zapadlo';
    this.sun.show([clock(rise), clock(set)], ['', ''], text);
  }

  showSpeeds({ avgKmh, maxKmh, standMs }) {
    const kmh = (v) => (v === null ? '–' : String(Math.round(v)));
    this.speeds.show([kmh(avgKmh), kmh(maxKmh)], ['km/h', 'km/h'], `stál si ${duration(standMs)}`);
  }
}
