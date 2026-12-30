// Všetky hodnoty na doladenie sú tu.
export const CONFIG = {
  // Smer sa začne aktualizovať od prvej rýchlosti a prestane pod druhou.
  // Rozdiel medzi nimi bráni preblikávaniu pri pomalom popojazdení.
  moveOnKmh: 5,
  moveOffKmh: 3.5,

  // GPS v stoji mierne „pláva“. Pod touto rýchlosťou ukáž 0.
  zeroBelowKmh: 2,

  // Poloha s horšou presnosťou sa nepoužije.
  maxAccuracyM: 50,

  // Po tomto čase bez novej polohy údaje stlm, po druhom ohlás stratu signálu.
  staleMs: 4000,
  lostMs: 10000,

  // Po takom tichu sa sledovanie GPS reštartuje. Ak ani to nepomohlo,
  // ďalší pokus príde až po druhom čase, aby malo GPS pokoj na hľadanie signálu.
  gpsSilenceMs: 2000,
  gpsRetryMs: 10000,

  // Výpočet smeru z posledných polôh, keď ho GPS samo nedá.
  trackMinM: 12,
  trackMaxAgeMs: 15000,

  // Ak by z dvoch polôh vyšla vyššia rýchlosť, poloha „skočila“ a výpočet sa zahodí.
  maxDerivedKmh: 200,

  // Keď GPS nedá rýchlosť a za tento čas sa poloha pohla menej ako o toľko metrov, stojíš.
  standMs: 4000,
  standM: 5,

  // Rýchlosť reakcie kompasu: vyššie číslo = svižnejší, nižšie = pokojnejší.
  compassStiffness: 3.5,

  // O koľko stupňov treba prejsť za hranicu, aby sa zmenil nápis (napr. S na SV).
  labelHysteresisDeg: 4,

  // ---------- Stĺpec rýchlosti ----------
  // Zelená do prvej hranice, oranžová do druhej, vyššie červená. Nie sú to obmedzenia na ceste.
  speedOrangeKmh: 50,
  speedRedKmh: 90,
  speedMaxKmh: 140,
  speedStepKmh: 5,       // koľko km/h je jeden dielik
  speedSmoothS: 0.45,    // plynulosť pohybu stĺpca v sekundách
  speedPeakHoldMs: 4000, // ako dlho ostane čiarka na najvyššej rýchlosti

  // Po dlhšom výpadku GPS počas zákazky sú kilometre len odhad priamou čiarou.
  rideGapMs: 10000,

  // Ponuka Zobrazenie sa bez dotyku zavrie po tomto čase.
  menuCloseMs: 8000,

  // Nadmorskú výšku s horšou presnosťou neukazuj.
  maxAltitudeErrorM: 30,

  // ---------- Náklon auta ----------
  // Za koľko sekúnd akcelerometer opraví náklon z gyroskopu: v stoji, počas jazdy, bez GPS.
  tiltStandS: 1.5,
  tiltDriveS: 8,
  tiltNoGpsS: 15,

  // Vyhladenie náklonu na displeji v sekundách.
  tiltSmoothS: 0.35,

  // O koľko môže rýchlosť z GPS meškať za senzormi. Appka si počas rozbiehania
  // sama vyberie to, ktoré najlepšie sedí. Kým nevie, použije gpsLagMs.
  gpsLagMs: 500,
  gpsLagChoicesMs: [0, 250, 500, 750, 1000, 1250, 1500],

  // Koľko rozbiehania a brzdenia treba, kým appka verí, že pozná predok auta.
  forwardWeight: 12,

  // Väčší náklon ako toto trvajúci pár sekúnd znamená, že sa pohol držiak.
  holderMovedDeg: 25,

  // Auto na obrázku sa nakláňa toľkokrát viac než naozaj, aby bolo vidno aj malé uhly.
  // Čísla v stupňoch sú vždy skutočné.
  tiltPictureGain: 2,

  // ---------- Sily v aute ----------
  // Sila v násobkoch gravitácie (g). Bežná pokojná jazda je do 0,2 g.
  forceOrangeG: 0.25,  // nad touto silou je bodka oranžová a skóre klesá
  forceRedG: 0.4,      // nad touto je červená
  forceMaxG: 0.5,      // okraj kruhu
  forceSmoothS: 0.18,  // vyhladenie otrasov, vyššie číslo = pokojnejšia bodka

  // ---------- Skóre plynulosti 0 až 100 ----------
  // Príklad: brzdenie silou 0,45 g dve sekundy uberie asi 8 bodov.
  scoreLossPerG: 25,   // body za sekundu za každé celé g nad oranžovou hranicou
  scoreRecoverS: 120,  // za taký čas pokojnej jazdy sa vrátia asi dve tretiny stratených bodov
  scoreReadyS: 20,     // prvé skóre ukáž po toľkých sekundách jazdy
  scoreGreen: 80,      // od tohto skóre zelená
  scoreOrange: 55,     // od tohto oranžová, nižšie červená
};
