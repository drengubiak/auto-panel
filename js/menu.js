// Ponuka Zobrazenie: veľké dlaždice na prepínanie priamo v paneli, aj počas jazdy.
import { CONFIG } from './config.js';

export const EXTRAS = { forces: 'Sily', wait: 'Čakanie', rides: 'Zákazky', sprint: 'Zrýchlenie', sun: 'Slnko', speeds: 'Rýchlosti', none: 'Nič' };
const PARTS = { compass: 'Kompas', tilt: 'Náklon', facts: 'Kilometre a čas' };
export const NIGHTS = { off: 'Noc: vypnutá', on: 'Noc: zapnutá', auto: 'Noc: sama' };

export class Menu {
  // change(kľúč, hodnota) uloží voľbu, onHud zapne čelné sklo
  constructor(host, { view, change, onCalibrate, onHud }) {
    this.host = host;
    this.view = view;
    this.timer = 0;
    this.tiles = [];

    const first = this.row('Doplnok vpravo');
    for (const [name, label] of Object.entries(EXTRAS)) {
      this.tile(first, label, () => { change('extra', name); this.close(); }, () => view.extra === name);
    }
    const second = this.row('Čo má panel ukazovať');
    for (const [name, label] of Object.entries(PARTS)) {
      this.tile(second, label, () => change(name, !view[name]), () => view[name]);
    }
    const third = this.row('Režim');
    const order = Object.keys(NIGHTS);
    this.night = this.tile(third, '', () => change('night', order[(order.indexOf(view.night) + 1) % order.length]), () => view.night !== 'off');
    this.tile(third, 'Čelné sklo', () => { this.close(); onHud(); });
    this.tile(third, 'Kalibrovať', () => { this.close(); onCalibrate(); });
    this.tile(third, 'Hotovo', () => this.close()).classList.add('menu-done');

    host.addEventListener('pointerdown', () => this.keepOpen());
  }

  row(title) {
    const label = document.createElement('p');
    label.textContent = title;
    const row = document.createElement('div');
    row.className = 'menu-row';
    this.host.append(label, row);
    return row;
  }

  tile(row, text, onTap, isOn = null) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', onTap);
    row.append(button);
    if (isOn) this.tiles.push({ button, isOn });
    return button;
  }

  refresh() {
    this.night.textContent = NIGHTS[this.view.night];
    for (const { button, isOn } of this.tiles) button.setAttribute('aria-pressed', String(isOn()));
  }

  open() {
    this.host.hidden = false;
    this.keepOpen();
  }

  close() {
    clearTimeout(this.timer);
    this.host.hidden = true;
  }

  // Keď sa ponuky nikto nedotkne, zavrie sa sama.
  keepOpen() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.close(), CONFIG.menuCloseMs);
  }
}
