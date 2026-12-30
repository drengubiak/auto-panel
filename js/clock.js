// Digitálne hodiny so sekundami. Prekreslia sa raz za sekundu, presne na jej začiatku.
const two = (n) => String(n).padStart(2, '0');

export function startClock(node) {
  const tick = () => {
    const now = new Date();
    node.textContent = `${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`;
    setTimeout(tick, 1005 - now.getMilliseconds());
  };
  tick();
}
