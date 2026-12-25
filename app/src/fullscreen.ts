// Vollbild-Ansicht: große Untertitel über den ganzen Bildschirm.
import type { Turn } from './subtitles';

/** So viele Farben gibt es in style.css (.speaker-0 …); danach geht es von vorn los. */
const COLORS = 4;

const el = (id: string) => document.getElementById(id)!;

export class FullscreenView {
  private root = el('fullscreen');
  private textEl = el('fs-text');
  private hintEl = el('fs-hint');
  private turnsEl = el('fs-turns');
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

  update(status: string, turns: Turn[]) {
    // Nur mitlaufen, wenn man nicht gerade nach oben geblättert hat.
    const t = this.textEl;
    const follow = t.scrollHeight - t.scrollTop - t.clientHeight < 80;
    this.statusEl.textContent = status;
    this.turnsEl.replaceChildren(...turns.map(renderTurn));
    this.hintEl.hidden = turns.length > 0;
    if (follow) this.toEnd();
  }

  private toEnd() {
    this.textEl.scrollTop = this.textEl.scrollHeight;
  }
}

function renderTurn(turn: Turn): HTMLElement {
  const div = document.createElement('div');
  if (turn.speaker !== null) div.className = `speaker-${turn.speaker % COLORS}`;
  div.append(turn.done ? `${turn.done} ` : '');
  const partial = document.createElement('span');
  partial.className = 'partial';
  partial.textContent = turn.partial;
  div.append(partial);
  return div;
}
