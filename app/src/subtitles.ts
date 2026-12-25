// Baut aus fertigen Sätzen + aktueller Teilzeile den Text für Brille und Vollbild.
import type { SttWord } from './stt';

export interface SubtitleOptions {
  /** Zeichen pro Zeile (grobe Schätzung für 576 px; im Test anpassen) */
  charsPerLine: number;
  /** Sichtbare Untertitel-Zeilen unter der Statuszeile */
  visibleLines: number;
  /** Optionale Ersetzung vor dem Umbruch, z. B. ä -> ae */
  transform?: (text: string) => string;
}

interface Token {
  text: string;
  /** Sprecher-Kennung von ElevenLabs, null = (noch) unbekannt */
  speaker: string | null;
}

interface Segment {
  id: string;
  tokens: Token[];
}

/** Zusammenhängender Redebeitrag einer Person */
export interface Turn {
  /** 0 = erste Person, 1 = zweite …; null = unbekannt */
  speaker: number | null;
  done: string;
  /** Wird gerade noch gesprochen */
  partial: string;
}

export class Subtitles {
  private segments: Segment[] = [];
  private partial: Token[] = [];
  private scroll = 0; // 0 = neueste Zeilen
  /** Sprecher-Kennung -> Nummer (bestimmt die Farbe) */
  private numbers = new Map<string, number>();
  /** Nachträglich zusammengelegte Sprecher: alt -> neu */
  private merged = new Map<string, string>();

  constructor(private opts: SubtitleOptions) {}

  setOptions(changes: Partial<SubtitleOptions>) {
    this.opts = { ...this.opts, ...changes };
  }

  /** Alle Redebeiträge ohne Umbruch, für die Vollbild-Ansicht */
  get turns(): Turn[] {
    const turns: Turn[] = [];
    const add = (tokens: Token[], part: 'done' | 'partial') => {
      for (const t of tokens) {
        const speaker = this.numberOf(t.speaker);
        let turn = turns[turns.length - 1];
        if (!turn || (speaker !== null && turn.speaker !== null && speaker !== turn.speaker)) {
          turn = { speaker, done: '', partial: '' };
          turns.push(turn);
        }
        turn.speaker ??= speaker;
        turn[part] += (turn[part] ? ' ' : '') + t.text;
      }
    };
    for (const s of this.segments) add(s.tokens, 'done');
    add(this.partial, 'partial');
    return turns;
  }

  setPartial(text: string, words: SttWord[] = []) {
    this.partial = tokenize(text, words);
    this.scroll = 0;
  }

  /** Fertiger Satz. Die endgültigen Sprecher kommen kurz danach über setSpeakers(). */
  commit(id: string, text: string) {
    // Bis dahin die vorläufigen Sprecher weiter benutzen, damit nichts flackert.
    const guess = this.partial.map((t) => ({ text: t.text, speaker_id: t.speaker }));
    const tokens = tokenize(text, guess);
    if (tokens.length) this.segments.push({ id, tokens });
    this.partial = [];
    if (this.segments.length > 200) this.segments.splice(0, 100);
    this.scroll = 0;
  }

  setSpeakers(id: string, text: string, words: SttWord[]) {
    const segment = this.segments.find((s) => s.id === id);
    if (segment && words.some((w) => w.speaker_id)) segment.tokens = tokenize(text, words);
  }

  mergeSpeakers(from: string, to: string) {
    const a = this.resolve(from);
    const b = this.resolve(to);
    if (a === b) return;
    this.merged.set(a, b);
    const number = this.numbers.get(a);
    this.numbers.delete(a);
    if (number !== undefined && !this.numbers.has(b)) this.numbers.set(b, number);
  }

  clear() {
    this.segments = [];
    this.partial = [];
    this.scroll = 0;
  }

  scrollUp() {
    this.scroll += 1;
  }

  scrollDown() {
    this.scroll = Math.max(0, this.scroll - 1);
  }

  /** Text inkl. Statuszeile. Die Brille kann keine Farben, daher steht dort "1: ", "2: " … */
  render(status: string): string {
    const turns = this.turns;
    const several = new Set(turns.map((t) => t.speaker).filter((s) => s !== null)).size > 1;
    const lines = turns.flatMap((t) => {
      const text = [t.done, t.partial].filter(Boolean).join(' ');
      const label = several && t.speaker !== null ? `${t.speaker + 1}: ` : '';
      return wrap(label + (this.opts.transform?.(text) ?? text), this.opts.charsPerLine);
    });
    const maxScroll = Math.max(0, lines.length - this.opts.visibleLines);
    this.scroll = Math.min(this.scroll, maxScroll);
    const end = lines.length - this.scroll;
    const visible = lines.slice(Math.max(0, end - this.opts.visibleLines), end);
    const pad = Array(Math.max(0, this.opts.visibleLines - visible.length)).fill('');
    return [status, '', ...pad, ...visible].join('\n');
  }

  private resolve(id: string): string {
    let next: string | undefined;
    while ((next = this.merged.get(id)) !== undefined) id = next;
    return id;
  }

  private numberOf(speaker: string | null): number | null {
    if (speaker === null) return null;
    const id = this.resolve(speaker);
    let number = this.numbers.get(id);
    if (number === undefined) {
      // Kennungen heißen "<Verbindung>/speaker_0". Nach einem Neuaufbau zählt ElevenLabs
      // wieder von vorn, deshalb je Verbindung die kleinste freie Nummer vergeben.
      const connection = id.split('/')[0] + '/';
      const used = new Set(
        [...this.numbers].filter(([k]) => k.startsWith(connection)).map(([, n]) => n),
      );
      number = 0;
      while (used.has(number)) number++;
      this.numbers.set(id, number);
    }
    return number;
  }
}

/** Zerlegt den Text in Wörter und ordnet jedem den Sprecher zu. */
function tokenize(text: string, words: SttWord[]): Token[] {
  const speakers = words
    .filter((w) => w.type !== 'spacing')
    .flatMap((w) => split(w.text ?? '').map(() => w.speaker_id ?? null));
  // Lücken mit dem vorherigen, am Anfang mit dem ersten bekannten Sprecher füllen.
  let last = speakers.find((s) => s !== null) ?? null;
  const filled = speakers.map((s) => (last = s ?? last));
  return split(text).map((t, i) => ({ text: t, speaker: i < filled.length ? filled[i] : last }));
}

function split(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const w of split(text)) {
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
