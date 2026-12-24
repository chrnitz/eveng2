// Hält den Bildschirm an, solange Untertitel laufen.

export class ScreenWakeLock {
  private wanted = false;
  private lock: WakeLockSentinel | null = null;

  constructor(private log: (msg: string) => void) {
    // Das System gibt die Sperre frei, sobald die Seite im Hintergrund ist.
    document.addEventListener('visibilitychange', () => {
      if (this.wanted && document.visibilityState === 'visible') void this.request();
    });
  }

  enable() {
    this.wanted = true;
    void this.request();
  }

  disable() {
    this.wanted = false;
    void this.lock?.release().catch(() => {});
    this.lock = null;
  }

  private async request() {
    if (this.lock && !this.lock.released) return;
    if (!('wakeLock' in navigator)) {
      this.log('Bildschirm-Wachhalten wird hier nicht unterstützt');
      return;
    }
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!this.wanted || (this.lock && !this.lock.released)) {
        await lock.release(); // inzwischen gestoppt oder doppelt angefordert
        return;
      }
      this.lock = lock;
    } catch (e) {
      this.log(`Bildschirm bleibt nicht an: ${e}`);
    }
  }
}
