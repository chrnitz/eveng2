// Zugangscode: wird einmal eingegeben, vom Backend geprüft und auf dem Gerät gemerkt.
// Er steht bewusst nicht im Code der Webseite, denn dort könnte ihn jeder auslesen.

const KEY = 'hoerbruecke-g2-zugangscode';
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Das Backend hat den Zugangscode abgelehnt. */
export class WrongCodeError extends Error {
  constructor() {
    super('Zugangscode falsch');
  }
}

/** Holt ein Einmal-Token für ElevenLabs vom eigenen Backend. */
export async function fetchToken(backendUrl: string, code: string): Promise<string> {
  const res = await fetch(`${backendUrl}/api/stt-token`, {
    method: 'POST',
    headers: { 'x-app-key': code },
  });
  if (res.status === 401) throw new WrongCodeError();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!json.token) throw new Error('kein Token in der Antwort');
  return json.token as string;
}

export class AccessGate {
  code = '';
  private root = el('access');
  private input = el<HTMLInputElement>('access-code');
  private message = el('access-message');
  private submit = el<HTMLButtonElement>('access-submit');
  private cancel = el<HTMLButtonElement>('access-cancel');

  constructor(private backendUrl: string, private onChange: () => void) {
    try {
      this.code = localStorage.getItem(KEY) ?? '';
    } catch {
      // Speicher gesperrt: Code muss nach jedem Öffnen neu eingegeben werden
    }
    el<HTMLFormElement>('access-form').onsubmit = (e) => {
      e.preventDefault();
      void this.check();
    };
    this.cancel.onclick = () => (this.root.hidden = true);
    if (!this.code) this.ask();
  }

  ask(message = '') {
    this.message.textContent = message;
    this.input.value = '';
    this.cancel.hidden = !this.code; // ohne gültigen Code gibt es nichts zum Zurückkehren
    this.root.hidden = false;
    this.input.focus();
  }

  /** Der gespeicherte Code gilt nicht mehr. */
  reject() {
    this.store('');
    this.ask('Der Zugangscode stimmt nicht mehr. Bitte neu eingeben.');
  }

  private async check() {
    const code = this.input.value.trim();
    if (!code || this.submit.disabled) return;
    if (!/^[\x21-\x7e]+$/.test(code)) {
      this.message.textContent = 'Bitte ohne Umlaute und Leerzeichen eingeben.';
      return;
    }
    this.submit.disabled = this.cancel.disabled = true;
    this.message.textContent = 'Prüfe … Das kann bis zu einer Minute dauern.';
    try {
      await fetchToken(this.backendUrl, code);
      this.store(code);
      this.root.hidden = true;
      this.input.value = '';
    } catch (e) {
      this.message.textContent =
        e instanceof WrongCodeError
          ? 'Dieser Zugangscode ist falsch.'
          : `Server nicht erreichbar, bitte noch einmal versuchen. (${(e as Error).message})`;
    } finally {
      this.submit.disabled = this.cancel.disabled = false;
    }
  }

  private store(code: string) {
    this.code = code;
    try {
      if (code) localStorage.setItem(KEY, code);
      else localStorage.removeItem(KEY);
    } catch {
      // siehe oben
    }
    this.onChange();
  }
}
