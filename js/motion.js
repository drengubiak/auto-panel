// Pohybové senzory telefónu prevedené na jednotné osi a znamienka:
// force = čo cíti akcelerometer v m/s² (v pokoji smeruje hore), gyro v °/s okolo x, y, z.
//
// Safari na iPhone sa od štandardu líši v dvoch veciach:
// gravitáciu hlási opačne a gyroskop dáva v poradí x, y, z (štandard má z, x, y).
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent);

export function startMotion(onMotion) {
  window.addEventListener('devicemotion', (e) => {
    const a = e.accelerationIncludingGravity;
    const r = e.rotationRate;
    if (!a || a.x === null || !r || r.alpha === null) return;
    if (isIos) onMotion(Date.now(), [-a.x, -a.y, -a.z], [r.alpha, r.beta, r.gamma]);
    else onMotion(Date.now(), [a.x, a.y, a.z], [r.beta, r.gamma, r.alpha]);
  });
}
