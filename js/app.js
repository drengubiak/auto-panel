import { Tracker } from './tracker.js';
import { Gps } from './gps.js';
import { Compass } from './compass.js';
import { Demo } from './demo.js';
import { WakeLock } from './wake.js';

const $ = (id) => document.getElementById(id);
const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };

const VERSION = self.APP_VERSION;
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent);
const isInstalled = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

const LOCATION_PATH = 'Nastavenia → Súkromie a bezpečnosť → Lokalizačné služby → Webové stránky Safari';

const MESSAGES = {
  asking: ['Povoľ prístup', 'iPhone sa opýta na pohybové senzory a polohu. Pri oboch ťukni na povolenie.'],
  waiting: ['Hľadám GPS signál…', 'Vonku to trvá pár sekúnd. V garáži alebo pod strechou signál nemusí byť.'],
  denied: ['Chýba povolenie na polohu', `Otvor ${LOCATION_PATH} a vyber „Pri používaní aplikácie“. Potom ťukni na Skúsiť znova.`],
  unsupported: ['GPS nie je dostupné', 'Tento prehliadač nevie zistiť polohu. Otvor appku v Safari na iPhone.'],
};

const tracker = new Tracker();
const compass = new Compass($('compass'), (dir) => {
  setText($('dir'), dir.short);
  setText($('dirName'), dir.name);
});
const wake = new WakeLock((held) => setNote('wake', held || !isIos ? '' :
  'Displej môže zhasnúť: Nastavenia → Displej a jas → Uzamykanie → Nikdy'));

let gps = null;
let demo = null;
let blocked = null; // kľúč z MESSAGES, keď niet čo ukázať
let uiTimer = 0;

// ---------- Poznámky malým písmom dole ----------
const notes = {};
function setNote(key, text) {
  notes[key] = text;
  setText($('notes'), Object.values(notes).filter(Boolean).join('  ·  '));
}

// ---------- Vykreslenie ----------
function statusText(s) {
  if (s.signal === 'lost') return 'Bez GPS signálu';
  if (s.signal === 'weak') return `Slabý GPS signál (±${Math.round(s.accuracy)} m)`;
  return '';
}

function update() {
  const s = tracker.snapshot(Date.now());
  const message = blocked || (s.signal === 'waiting' ? 'waiting' : null);
  const panel = $('panel');

  panel.dataset.view = message ? 'message' : 'values';
  panel.dataset.heading = s.heading === null ? 'none' : s.headingLive && !message ? 'live' : 'held';
  panel.dataset.speed = s.signal === 'ok' ? 'live' : 'held';

  if (message) {
    setText($('msgTitle'), MESSAGES[message][0]);
    setText($('msgText'), MESSAGES[message][1]);
    $('retry').hidden = message !== 'denied';
    return;
  }

  compass.setHeading(s.heading);
  if (s.heading === null) {
    setText($('dir'), '–');
    setText($('dirName'), 'smer po rozjazde');
  }
  setText($('speed'), s.speedKmh === null ? '–' : String(s.speedKmh));
  setText($('status'), statusText(s));
}

function onFix(fix) {
  tracker.addFix(fix, Date.now());
  update();
}

// ---------- Spustenie ----------
function showPanel(screen) {
  document.body.dataset.screen = screen;
  clearInterval(uiTimer);
  uiTimer = setInterval(update, 500);
  wake.start();
  update();
}

// iOS povolí túto otázku len priamo pri ťuknutí, preto ide ako prvá.
async function askMotion() {
  if (typeof DeviceMotionEvent === 'undefined') return false;
  if (typeof DeviceMotionEvent.requestPermission !== 'function') return true;
  try {
    return (await DeviceMotionEvent.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

async function startReal() {
  const motion = askMotion();
  blocked = 'asking';
  showPanel('real');

  // Keby iOS na senzory neodpovedal, GPS sa aj tak spustí.
  const granted = await Promise.race([motion, new Promise((r) => setTimeout(r, 30000, false))]);
  setNote('motion', granted ? '' : 'Pohybové senzory nie sú povolené (kompas ich nepotrebuje)');

  if (!navigator.geolocation) {
    blocked = 'unsupported';
    return update();
  }
  blocked = null;
  gps = new Gps({
    onFix,
    onAllowed: () => { blocked = null; },
    onDenied: () => { blocked = 'denied'; update(); },
  });
  gps.start();
  update();
}

function startDemo() {
  tracker.reset();
  compass.reset();
  blocked = null;
  demo = new Demo(onFix);
  demo.start();
  showPanel('demo');
}

function stopDemo() {
  demo.stop();
  demo = null;
  clearInterval(uiTimer);
  tracker.reset();
  compass.reset();
  document.body.dataset.screen = 'start';
  useNewVersion();
}

$('btnStart').addEventListener('click', startReal);
$('btnDemo').addEventListener('click', startDemo);
$('btnExitDemo').addEventListener('click', stopDemo);
$('retry').addEventListener('click', () => location.reload());

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (gps) gps.restart();
  checkForUpdate();
});

setText($('version'), `v${VERSION}`);
setText($('startHint'), isIos && !isInstalled
  ? 'Na celú obrazovku: Zdieľať → Pridať na plochu, potom otvor ikonu z plochy.'
  : 'Otoč iPhone na šírku. Ak sa obraz neotočí, vypni zámok otočenia.');

// ---------- Offline a nové verzie ----------
let swRegistration = null;

function checkForUpdate() {
  if (swRegistration) swRegistration.update().catch(() => {}); // bez internetu nič
}

function announceUpdate() {
  setText($('version'), `v${VERSION} · nová verzia po ďalšom otvorení`);
}

// Na úvodnej obrazovke prejdi na stiahnutú verziu hneď, počas jazdy neruš.
function useNewVersion() {
  if (!swRegistration?.waiting || !navigator.serviceWorker.controller) return;
  if (document.body.dataset.screen === 'start') swRegistration.waiting.postMessage('activate');
  else announceUpdate();
}

function watchInstall() {
  const worker = swRegistration.installing;
  if (worker) worker.addEventListener('statechange', () => {
    if (worker.state === 'installed') useNewVersion();
  });
}

async function setupOffline() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  let hadController = Boolean(sw.controller);

  sw.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; } // úplne prvé načítanie
    if (document.body.dataset.screen === 'start') location.reload();
    else announceUpdate();
  });

  try {
    swRegistration = await sw.register('sw.js', { updateViaCache: 'none' });
    // Safari samo novú verziu pri otvorení nehľadá, treba si o ňu povedať.
    swRegistration.addEventListener('updatefound', watchInstall);
    watchInstall();
    useNewVersion();
    checkForUpdate();
    setInterval(checkForUpdate, 30 * 60 * 1000);
    await sw.ready;
    setText($('offline'), 'Pripravené aj bez internetu');
  } catch {
    setText($('offline'), 'Offline režim sa nepodarilo zapnúť, otvor appku znova s internetom');
  }
}
setupOffline();
