import { Tracker } from './tracker.js';
import { Gps } from './gps.js';
import { Compass } from './compass.js';
import { Demo } from './demo.js';
import { WakeLock } from './wake.js';
import { Tilt } from './tilt.js';
import { SpeedMeter } from './speedmeter.js';
import { startClock } from './clock.js';
import { TiltView } from './tiltview.js';
import { Forces } from './forces.js';
import { ForceView } from './forceview.js';
import { Waiting } from './waiting.js';
import { startMotion } from './motion.js';
import { CONFIG } from './config.js';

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
const compass = new Compass($('compass'), (dir) => setText($('dirName'), dir.name));
const meter = new SpeedMeter($('meter'), $('speed'));
const wake = new WakeLock((held) => setNote('wake', held || !isIos ? '' :
  'Displej môže zhasnúť: Nastavenia → Displej a jas → Uzamykanie → Nikdy'));

// V telefóne ostáva len toto: kalibrácia držiaka, zvolený doplnok a začiatok čakania. Poloha nie.
const memory = (key) => ({
  load() {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  },
  save(data) {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* bez pamäte platí do zavretia */ }
  },
});
const tiltStore = memory('auto-panel-tilt-1');
const extraStore = memory('auto-panel-extra-1');
const waitStore = memory('auto-panel-wait-1');

const forceView = new ForceView($('forces'));
const waiting = new Waiting($('waitTitle'), $('waitTime'), $('btnWait'));
let forces = null;
const tiltView = new TiltView($('roll'), $('pitch'));
let tilt = null;
let tiltProblem = '';  // prečo senzory nejdú
let tiltNotice = '';   // krátka správa po ťuknutí na Kalibrovať
let noticeTimer = 0;
let calibrating = false;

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

function showFacts(s) {
  const minutes = Math.floor(s.tripMs / 60000);
  const hours = Math.floor(minutes / 60);
  const km = s.tripKm < 100 ? s.tripKm.toFixed(1).replace('.', ',') : String(Math.round(s.tripKm));
  setText($('tripKm'), `${km} km`);
  setText($('tripTime'), hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`);
  setText($('altitude'), s.altitude === null ? '–' : `${Math.round(s.altitude)} m`);
}

function update() {
  updateTilt();
  const s = tracker.snapshot(Date.now());
  const message = blocked || (s.signal === 'waiting' ? 'waiting' : null);
  const panel = $('panel');

  panel.dataset.view = message ? 'message' : 'values';
  panel.dataset.heading = s.heading === null ? 'none' : s.headingLive && !message ? 'live' : 'held';
  panel.dataset.speed = s.signal === 'ok' ? 'live' : 'held';

  showFacts(s);
  if (message) {
    meter.set(null);
    setText($('msgTitle'), MESSAGES[message][0]);
    setText($('msgText'), MESSAGES[message][1]);
    $('retry').hidden = message !== 'denied';
    return;
  }

  compass.setHeading(s.heading);
  if (s.heading === null) {
    setText($('dirName'), 'smer po rozjazde');
  }
  setText($('speed'), s.speedKmh === null ? '–' : String(s.speedKmh));
  meter.set(s.speedKmh);
  setText($('status'), statusText(s));
}

function onFix(fix) {
  const used = tracker.addFix(fix, Date.now());
  if (used && tracker.speedKmh >= CONFIG.moveOnKmh) drivingUntil = Date.now() + 3000;
  if (used && tilt && tracker.speedKmh !== null) tilt.addSpeed(fix.time, tracker.speedKmh / 3.6);
  update();
}

// ---------- Náklon ----------
const TILT_TEXT = {
  waiting: 'Čakám na senzory…',
  uncalibrated: 'Zastav na rovine a ťukni na Kalibrovať',
  moved: 'Držiak sa pohol, nakalibruj znova',
  learning: 'Náklon je zatiaľ približný, učím sa, kde je predok auta',
  ok: '',
};

function onMotion(t, force, gyro) {
  if (!tilt) return;
  tilt.addMotion(t, force, gyro);
  forces.add(t, force, tilt, scoring());
  if (!tiltFrame) tiltFrame = requestAnimationFrame(drawTilt);
}

let tiltFrame = 0;
function drawTilt() {
  tiltFrame = 0;
  if (!tilt) return;
  const s = tilt.snapshot(Date.now());
  tiltView.show(s.roll, s.pitch);
  if (extra === 'forces') forceView.showDot(forceState(s));
}

// Keď náklon nesedí (nekalibrované, pohnutý držiak), sily by boli vymyslené.
function forceState(tiltState) {
  const s = forces.snapshot(Date.now());
  return tiltState.roll === null ? { ...s, forward: null, right: null } : s;
}

// Hodnoť len jazdu: podľa GPS, so správnym náklonom. Brzdenie do zastavenia ešte dobehne.
let drivingUntil = 0;
function scoring() {
  return Date.now() < drivingUntil && Boolean(tilt.shown) && !tilt.movedSince;
}

function updateTilt() {
  if (!tilt) return;
  const s = tilt.snapshot(Date.now());
  $('panel').dataset.tilt = tiltProblem ? 'off' : s.state;
  if (s.roll === null) tiltView.show(null, null);
  const state = forceState(s);
  forceView.showDot(state);
  forceView.showScore(state);

  // Dôležité hlásenie ide namiesto čísel, menej dôležité len drobným písmom dole.
  const main = tiltNotice || tiltProblem || (s.roll === null ? TILT_TEXT[s.state] : '');
  setText($('tiltStatus'), main);
  $('panel').dataset.tiltText = main ? 'status' : 'numbers';
  setNote('tilt', main ? '' : s.state === 'learning' ? TILT_TEXT.learning : s.gps ? '' : 'Náklon je bez GPS menej presný');
}

function notice(text, ms) {
  clearTimeout(noticeTimer);
  tiltNotice = text;
  if (ms) noticeTimer = setTimeout(() => { tiltNotice = ''; updateTilt(); }, ms);
  updateTilt();
}

const isDriving = () => {
  const { speedKmh } = tracker.snapshot(Date.now());
  return speedKmh !== null && speedKmh >= CONFIG.zeroBelowKmh;
};

async function calibrate() {
  if (calibrating || !tilt || tiltProblem) return;
  if (isDriving()) return notice('Najprv zastav na rovine', 4000);
  calibrating = true;
  const target = tilt;
  notice('Nehýb telefónom…');
  await new Promise((r) => setTimeout(r, 2500)); // nech sa po ťuknutí ustáli
  calibrating = false;
  if (target !== tilt) return notice('');
  if (isDriving()) return notice('Najprv zastav na rovine', 4000);
  const failed = target.calibrate();
  if (failed) notice(failed === 'nodata' ? 'Senzory neposielajú údaje' : 'Telefón sa hýbal, skús to znova', 5000);
  else notice('Hotovo, toto je nula', 3000);
}

// ---------- Doplnok vpravo, vždy len jeden ----------
const EXTRAS = ['forces', 'wait', 'none'];
let extra = '';

function chooseExtra(name) {
  extra = EXTRAS.includes(name) ? name : EXTRAS[0];
  $('panel').dataset.extra = extra;
  for (const button of document.querySelectorAll('[data-extra][type="button"]')) {
    button.setAttribute('aria-pressed', String(button.dataset.extra === extra));
  }
}

// Ťuknutie na doplnok ho prepne na ďalší, za jazdy nie.
function nextExtra() {
  if (isDriving() && !demo) return;
  chooseExtra(EXTRAS[(EXTRAS.indexOf(extra) + 1) % EXTRAS.length]);
  extraStore.save(extra);
}

// ---------- Spustenie ----------
function showPanel(screen) {
  document.body.dataset.screen = screen;
  tracker.startTrip(Date.now());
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

  tilt = new Tilt(tiltStore);
  forces = new Forces();
  waiting.open(waitStore);
  startMotion(onMotion);

  // Keby iOS na senzory neodpovedal, GPS sa aj tak spustí.
  const granted = await Promise.race([motion, new Promise((r) => setTimeout(r, 30000, false))]);
  if (!granted) tiltProblem = 'Senzory nie sú povolené. Zavri appku, otvor ju a povoľ ich.';
  else setTimeout(() => { if (!tilt.lastT) tiltProblem = 'Senzory neposielajú údaje'; }, 4000);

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
  tilt = new Tilt(); // demo skutočnú kalibráciu nečíta ani neprepíše
  forces = new Forces();
  waiting.open(null);
  drivingUntil = 0;
  tiltProblem = '';
  demo = new Demo({ onFix, onMotion });
  demo.start();
  showPanel('demo');
  setTimeout(calibrate, 1000);
}

function stopDemo() {
  demo.stop();
  demo = null;
  tilt = null;
  waiting.open(null);
  setNote('tilt', '');
  meter.reset();
  notice('');
  clearInterval(uiTimer);
  tracker.reset();
  compass.reset();
  document.body.dataset.screen = 'start';
  useNewVersion();
}

$('btnStart').addEventListener('click', startReal);
$('btnDemo').addEventListener('click', startDemo);
$('btnCalibrate').addEventListener('click', calibrate);
$('btnExitDemo').addEventListener('click', stopDemo);
$('extra').addEventListener('click', nextExtra);
for (const button of document.querySelectorAll('.choice button')) {
  button.addEventListener('click', () => { chooseExtra(button.dataset.extra); extraStore.save(extra); });
}
chooseExtra(extraStore.load());
$('retry').addEventListener('click', () => location.reload());

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (gps) gps.restart();
  checkForUpdate();
});

startClock($('clock'));

// Keď iPhone hlási nižšiu obrazovku, než naozaj je, ukáž obe čísla vedľa verzie.
function showVersion() {
  const real = Math.min(screen.width, screen.height);
  const short = isInstalled && isIos && innerWidth > innerHeight && real - innerHeight > 2;
  setText($('version'), `v${VERSION}${short ? ` · výška ${innerHeight} z ${real}` : ''}`);
}
showVersion();
addEventListener('resize', showVersion);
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
