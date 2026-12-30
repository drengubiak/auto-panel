# Auto panel

Palubný panel do auta pre starší iPhone. Čisté HTML, CSS a JavaScript, bez servera a bez cudzích knižníc. Funguje aj offline.

- **Fáza 1:** 3D kompas podľa GPS a rýchlosť.
- **Fáza 2:** náklon auta do strán, stúpanie a klesanie.
- **Fáza 3:** sily v aute a skóre plynulosti, stopky na čakanie. Doplnok vpravo je vždy len jeden.
- **Verzia 1.4:** Zrýchlenie, Slnko, Rýchlosti, nočný režim, čelné sklo a ponuka Zobrazenie na prepínanie priamo v paneli.
- **Verzia 1.5:** kilometre so zákazníkmi, súčet za zmenu.
- Stĺpec rýchlosti, hodiny, kilometre, čas od Štartu a nadmorská výška.

## Súkromie

Poloha ostáva v telefóne. Appka ju nikam neposiela ani neukladá, v telefóne si pamätá len kalibráciu náklonu, nastavené zobrazenie, začiatok bežiaceho čakania a súčet kilometrov so zákazníkmi (len číslo, žiadne trasy ani zoznam jázd). Spojenie s cudzími adresami blokuje pravidlo v `index.html`.

## Úpravy

- Hodnoty na doladenie sú v `js/config.js`.
- **Po každej zmene zvýš číslo vo `version.js`**, inak si telefón nestiahne novú verziu.
- Nový súbor treba pridať aj do zoznamu v `sw.js`.
