// Baut aus fertigen Sätzen + aktueller Teilzeile den Text für die Brille.

export interface SubtitleOptions {
  /** Zeichen pro Zeile (grobe Schätzung für 576 px; im Test anpassen) */
  charsPerLine: number;
  /** Sichtbare Untertitel-Zeilen unter der Statuszeile */
  visibleLines: number;
  /** Optionale Ersetzung vor dem Umbruch, z. B. ä -> ae */
  transform?: (text: string) => string;
}

export class Subtitles {
  private committed: string[] = [];
  private partial = '';
  private scroll = 0; // 0 = neueste Zeilen

  constructor(private opts: SubtitleOptions) {}

  setOptions(changes: Partial<SubtitleOptions>) {
    this.opts = { ...this.opts, ...changes };
  }

  /** Ganzer Text ohne Umbruch, für die Vollbild-Ansicht */
  get text() {
    return { done: this.committed.join(' '), partial: this.partial };
  }

  setPartial(text: string) {
    this.partial = text.trim();
    this.scroll = 0;
  }

  commit(text: string) {
    const t = text.trim();
    if (t) this.committed.push(t);
    this.partial = '';
    if (this.committed.length > 200) this.committed.splice(0, 100);
    this.scroll = 0;
  }

  clear() {
    this.committed = [];
    this.partial = '';
    this.scroll = 0;
  }

  scrollUp() {
    this.scroll += 1;
  }

  scrollDown() {
    this.scroll = Math.max(0, this.scroll - 1);
  }

  /** Text inkl. Statuszeile */
  render(status: string): string {
    const all = [...this.committed, this.partial].filter(Boolean).join(' ');
    const lines = wrap(this.opts.transform?.(all) ?? all, this.opts.charsPerLine);
    const maxScroll = Math.max(0, lines.length - this.opts.visibleLines);
    this.scroll = Math.min(this.scroll, maxScroll);
    const end = lines.length - this.scroll;
    const visible = lines.slice(Math.max(0, end - this.opts.visibleLines), end);
    const pad = Array(Math.max(0, this.opts.visibleLines - visible.length)).fill('');
    return [status, '', ...pad, ...visible].join('\n');
  }
}

function wrap(text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if (!line) line = w;
    else if (line.length + 1 + w.length <= width) line += ' ' + w;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}
