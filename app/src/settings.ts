// Einstellungen der App. Werden im Browser gespeichert (localStorage).

export type Language = 'de' | 'en' | ''; // '' = automatisch erkennen

export interface Settings {
  language: Language;
  /** Untertitel-Zeilen auf der Brille */
  lines: number;
  /** Schriftgröße der Vollbild-Ansicht in Pixeln */
  fontSize: number;
  /** ä -> ae usw. auf der Brille, falls deren Schrift keine Umlaute kann */
  replaceUmlauts: boolean;
  /** Sprecher unterscheiden und verschieden einfärben */
  speakers: boolean;
}

export const FONT_MIN = 24;
export const FONT_MAX = 88;
export const FONT_STEP = 8;

const KEY = 'hoerbruecke-g2-einstellungen';
const LANGUAGES: Language[] = ['de', 'en', ''];

export function loadSettings(defaultLanguage: string): Settings {
  const s: Settings = {
    language: toLanguage(defaultLanguage, 'de'),
    lines: 4,
    fontSize: 40,
    replaceUmlauts: false,
    speakers: true,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    s.language = toLanguage(saved.language, s.language);
    s.lines = toNumber(saved.lines, 2, 6, s.lines);
    s.fontSize = toNumber(saved.fontSize, FONT_MIN, FONT_MAX, s.fontSize);
    if (typeof saved.replaceUmlauts === 'boolean') s.replaceUmlauts = saved.replaceUmlauts;
    if (typeof saved.speakers === 'boolean') s.speakers = saved.speakers;
  } catch {
    // Speicher gesperrt oder beschädigt: Standardwerte benutzen
  }
  return s;
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Speicher gesperrt: Einstellungen gelten nur bis zum Neuladen
  }
}

const UMLAUTS: Record<string, string> = {
  ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss',
};

export function withoutUmlauts(text: string): string {
  return text.normalize('NFC').replace(/[äöüÄÖÜß]/g, (c) => UMLAUTS[c]);
}

function toLanguage(value: unknown, fallback: Language): Language {
  return LANGUAGES.includes(value as Language) ? (value as Language) : fallback;
}

function toNumber(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}
