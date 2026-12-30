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
import { Rides } from './rides.js';
import { Sprint } from './sprint.js';
import { sunTimes } from './sun.js';
import { ExtrasView, duration } from './extras.js';
import { Menu, EXTRAS, NIGHTS } from './menu.js';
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
const compass = new Compass($('compass'), () => {});
const meter = new SpeedMeter($('meter'), $('speed'));
const wake = new WakeLock((held) => setNote('wake', held || !isIos ? '' :
  'Displej môže zhasnúť: Nastavenia → Displej a jas → Uzamykanie → Nikdy'));

// V telefóne ostáva len toto: kalibrácia držiaka, nastavené zobrazenie, začiatok čakania
// a súčet kilometrov so zákazníkmi. Poloha nie.
const memory = (key) => ({
  load() {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  },
  save(data) {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* bez pamäte platí do zavretia */ }
  },
});
const tiltStore = memory('auto-panel-tilt-1');
const viewStore = memory('auto-panel-view-1');
const waitStore = memory('auto-panel-wait-1');
const ridesStore = memory('auto-panel-rides-1');

const forceView = new ForceView($('forces'));
const waiting = new Waiting($('waitTitle'), $('waitTime'), $('btnWait'));
const rides = new Rides({ title: $('rideTitle'), value: $('rideKm'), note: $('rideNote'), main: $('btnRide'), side: $('btnShift') });
const extrasView = new ExtrasView($('sprint'), $('sun'), $('speeds'));
let forces = null;
let sprint = new Sprint();
let sun = null; // { rise, set } podľa polohy, len v pamäti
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

function showExtra(s) {
  const now = Date.now();
  const place = tracker.tripPoint;
  sun = place ? sunTimes(now, place.lat, place.lon) : null;
  if (view.extra === 'sprint') extrasView.showSprint(sprint);
  if (view.extra === 'sun') extrasView.showSun(sun, now);
  if (view.extra === 'speeds') extrasView.showSpeeds(s);
  // Pripomeň bežiacu zákazku, keď je vpravo iný doplnok.
  setNote('ride', rides.running && view.extra !== 'rides' ? 'Zákazka beží' : '');
}

function applyNight() {
  const now = Date.now();
  const dark = view.night === 'on' || (view.night === 'auto' && sun !== null && (now < sun.rise || now >= sun.set));
  const value = dark ? 'on' : 'off';
  if (document.body.dataset.night !== value) document.body.dataset.night = value;
}

// ---------- Čelné sklo ----------
function showHud(s, message) {
  if ($('hud').hidden) return;
  const known = !message && s.speedKmh !== null;
  setText($('hudSpeed'), known ? String(s.speedKmh) : '–');
  $('hudSpeed').dataset.zone = known ? $('speed').dataset.zone : 'none';
  const status = message ? MESSAGES[message][0] : statusText(s);
  setText($('hudStatus'), [demo ? 'DEMO' : '', status].filter(Boolean).join(' · '));
}

function openHud() {
  $('hud').hidden = false;
  update();
}

function showFacts(s) {
  const km = s.tripKm < 100 ? s.tripKm.toFixed(1).replace('.', ',') : String(Math.round(s.tripKm));
  setText($('tripKm'), `${km} km`);
  setText($('tripTime'), duration(s.tripMs));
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
  showExtra(s);
  applyNight();
  showHud(s, message);
  if (message) {
    meter.set(null);
    setText($('msgTitle'), MESSAGES[message][0]);
    setText($('msgText'), MESSAGES[message][1]);
    $('retry').hidden = message !== 'denied';
    return;
  }

  compass.setHeading(s.heading);
  setText($('speed'), s.speedKmh === null ? '–' : String(s.speedKmh));
  meter.set(s.speedKmh);
  setText($('status'), statusText(s));
}

function onFix(fix) {
  const beforeM = tracker.tripM;
  const beforeTime = tracker.tripPoint?.time;
  const used = tracker.addFix(fix, Date.now());
  if (used) rides.add(tracker.tripM - beforeM, fix.time - beforeTime > CONFIG.rideGapMs);
  if (used && fix.speed !== null && tracker.speedKmh !== null) sprint.add(fix.time, tracker.speedKmh);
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
  if (view.extra === 'forces') forceView.showDot(forceState(s));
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
  // Keď je náklon vypnutý, hlásenie nesmie zmiznúť spolu s ním.
  setNote('tilt', main ? (view.tilt ? '' : main) : s.state === 'learning' ? TILT_TEXT.learning : s.gps ? '' : 'Náklon je bez GPS menej presný');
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

// ---------- Zobrazenie ----------
const view = { extra: 'forces', compass: true, tilt: true, facts: true, night: 'off', ...viewStore.load() };
if (!(view.extra in EXTRAS)) view.extra = 'forces';
if (!(view.night in NIGHTS)) view.night = 'off';

function applyView() {
  const { dataset } = $('panel');
  dataset.extra = view.extra;
  for (const part of ['compass', 'tilt', 'facts']) dataset[`${part}Show`] = view[part] ? 'on' : 'off';
  menu.refresh();
  applyNight();
}

function changeView(key, value) {
  view[key] = value;
  viewStore.save(view);
  applyView();
  update();
}

// Ťuknutie na doplnok ukáže ďalší, aj počas jazdy.
function nextExtra() {
  const names = Object.keys(EXTRAS);
  changeView('extra', names[(names.indexOf(view.extra) + 1) % names.length]);
}

const menu = new Menu($('menu'), { view, change: changeView, onCalibrate: calibrate, onHud: openHud });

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
  sprint = new Sprint();
  waiting.open(waitStore);
  rides.open(ridesStore);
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
  sprint = new Sprint();
  waiting.open(null);
  rides.open(null);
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
  sun = null;
  menu.close();
  waiting.open(null);
  rides.open(null);
  setNote('tilt', '');
  setNote('ride', '');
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
$('btnMenu').addEventListener('click', () => menu.open());
$('hud').addEventListener('click', () => { $('hud').hidden = true; });
applyView();
$('retry').addEventListener('click', () => location.reload());

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return rides.save();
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
