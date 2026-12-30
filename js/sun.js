// Východ a západ slnka z dátumu a polohy. Počíta sa v telefóne, bez internetu.
const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440587.5;
const J2000 = 2451545;

// Vráti { rise, set } v milisekundách pre deň, v ktorom je now. Za polárnym kruhom null.
export function sunTimes(now, lat, lon) {
  const noon = new Date(now).setHours(12, 0, 0, 0);
  const west = -lon / 360;
  const n = Math.round(noon / DAY_MS + J1970 - J2000 - 0.0009 - west);
  const day = 0.0009 + west + n;
  const anomaly = (357.5291 + 0.98560028 * day) * RAD;
  const center = 1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly) + 0.0003 * Math.sin(3 * anomaly);
  const longitude = anomaly + (center + 102.9372 + 0.0000471 * day + 180) * RAD;
  const declination = Math.asin(Math.sin(23.4397 * RAD) * Math.sin(longitude));
  const transit = J2000 + day + 0.0053 * Math.sin(anomaly) - 0.0069 * Math.sin(2 * longitude);
  const cos = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(declination)) /
    (Math.cos(lat * RAD) * Math.cos(declination));
  if (Math.abs(cos) > 1) return null;
  const half = Math.acos(cos) / (2 * Math.PI);
  const toMs = (julian) => (julian - J1970) * DAY_MS;
  return { rise: toMs(transit - half), set: toMs(transit + half) };
}
