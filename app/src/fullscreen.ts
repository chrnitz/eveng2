// Vollbild-Ansicht: große Untertitel über den ganzen Bildschirm.

const el = (id: string) => document.getElementById(id)!;

export class FullscreenView {
  private root = el('fullscreen');
  private textEl = el('fs-text');
  private hintEl = el('fs-hint');
  private doneEl = el('fs-done');
  private partialEl = el('fs-partial');
  private statusEl = el('fs-status');

  constructor() {
    el('btn-fullscreen').onclick = () => this.show(true);
    el('fs-close').onclick = () => this.show(false);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.show(false);
    });
    window.addEventListener('resize', () => this.toEnd());
  }

  show(visible: boolean) {
    this.root.hidden = !visible;
    document.body.classList.toggle('no-scroll', visible);
    this.toEnd();
  }

  setFontSize(px: number) {
    this.textEl.style.fontSize = `${px}px`;
    this.toEnd();
  }

  update(status: string, done: string, partial: string) {
    // Nur mitlaufen, wenn man nicht gerade nach oben geblättert hat.
    const t = this.textEl;
    const follow = t.scrollHeight - t.scrollTop - t.clientHeight < 80;
    this.statusEl.textContent = status;
    this.doneEl.textContent = done ? `${done} ` : '';
    this.partialEl.textContent = partial;
    this.hintEl.hidden = !!(done || partial);
    if (follow) this.toEnd();
  }

  private toEnd() {
    this.textEl.scrollTop = this.textEl.scrollHeight;
  }
}
