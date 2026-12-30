# Auto panel

Palubný panel do auta pre starší iPhone. Čisté HTML, CSS a JavaScript, bez servera a bez cudzích knižníc. Funguje aj offline.

- **Fáza 1:** 3D kompas podľa GPS a rýchlosť.
- **Fáza 2:** náklon auta do strán, stúpanie a klesanie.
- Stĺpec rýchlosti, hodiny, kilometre, čas od Štartu a nadmorská výška.

## Súkromie

Poloha ostáva v telefóne. Appka ju nikam neposiela ani neukladá, v telefóne si pamätá len kalibráciu náklonu. Spojenie s cudzími adresami blokuje pravidlo v `index.html`.

## Úpravy

- Hodnoty na doladenie sú v `js/config.js`.
- **Po každej zmene zvýš číslo vo `version.js`**, inak si telefón nestiahne novú verziu.
- Nový súbor treba pridať aj do zoznamu v `sw.js`.
