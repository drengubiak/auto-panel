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
};
