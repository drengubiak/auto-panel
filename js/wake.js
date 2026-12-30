// Drží displej zapnutý. iOS zámok pustí vždy, keď appka odíde na pozadie,
// preto si ho pri návrate pýtame znova.
export class WakeLock {
  constructor(onChange) {
    this.onChange = onChange;
    this.lock = null;
    this.wanted = false;
    this.pending = false;
  }

  start() {
    if (!this.wanted) {
      this.wanted = true;
      document.addEventListener('visibilitychange', () => this.acquire());
      document.addEventListener('touchend', () => this.acquire());
      setInterval(() => this.acquire(), 15000);
    }
    this.acquire();
  }

  async acquire() {
    if (this.lock || this.pending || document.hidden) return;
    if (!navigator.wakeLock) return this.onChange(false);
    this.pending = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      this.lock = lock;
      lock.addEventListener('release', () => {
        this.lock = null;
        this.acquire();
      });
      this.onChange(true);
    } catch {
      this.onChange(false);
    } finally {
      this.pending = false;
    }
  }
}
