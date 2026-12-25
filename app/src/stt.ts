// Verbindung zu ElevenLabs Realtime Speech-to-Text (Scribe v3 Live).
// Ablauf: Einmal-Token vom eigenen Backend holen -> WebSocket öffnen ->
// PCM-Blöcke als Base64 senden -> partial/committed Transkripte empfangen.

export interface SttWord {
  text?: string;
  type?: string; // "word", "spacing" …
  speaker_id?: string | null;
}

export interface SttCallbacks {
  onPartial(text: string, words: SttWord[]): void;
  onCommitted(id: string, text: string): void;
  /** Endgültige Sprecher zu einem bereits gemeldeten Satz */
  onSpeakers(id: string, text: string, words: SttWord[]): void;
  /** Zwei Sprecher waren doch dieselbe Person */
  onSpeakersMerged(from: string, to: string): void;
  onStatus(status: 'connecting' | 'live' | 'reconnecting' | 'stopped' | 'error', detail?: string): void;
}

export interface SttOptions {
  backendUrl: string;
  appKey: string;
  language?: string; // z. B. "de"; leer = automatische Erkennung
  model?: string;
  /** Sprecher unterscheiden (nur scribe_v3_live) */
  diarize?: boolean;
}

const WS_BASE = 'wss://api.elevenlabs.io/v1/speech-to-text/realtime';

export class SttClient {
  private ws: WebSocket | null = null;
  private running = false;
  private queue: string[] = [];
  private retry = 0;
  /** Zählt Verbindungen, damit veraltete Rückmeldungen ignoriert werden. */
  private gen = 0;

  constructor(private opts: SttOptions, private cb: SttCallbacks) {}

  async start() {
    this.running = true;
    this.retry = 0;
    await this.connect();
  }

  /** Neue Optionen; eine laufende Verbindung wird dafür neu aufgebaut. */
  setOptions(changes: Partial<Pick<SttOptions, 'language' | 'diarize'>>) {
    Object.assign(this.opts, changes);
    if (!this.running) return;
    this.gen++;
    this.ws?.close();
    this.ws = null;
    this.retry = 0;
    void this.connect();
  }

  stop() {
    this.running = false;
    this.gen++;
    this.queue = [];
    this.ws?.close();
    this.ws = null;
    this.cb.onStatus('stopped');
  }

  /** PCM 16 kHz, 16-bit LE, mono */
  sendPcm(pcm: Uint8Array) {
    if (!this.running) return;
    const msg = JSON.stringify({
      message_type: 'input_audio_chunk',
      audio_base_64: toBase64(pcm),
      sample_rate: 16000,
    });
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(msg);
    } else if (this.queue.length < 50) {
      // max. ~5 s puffern, während die Verbindung aufgebaut wird
      this.queue.push(msg);
    }
  }

  private async connect() {
    const gen = ++this.gen;
    this.cb.onStatus(this.retry ? 'reconnecting' : 'connecting');
    let token: string;
    try {
      token = await this.fetchToken();
    } catch (e) {
      if (gen !== this.gen) return;
      this.cb.onStatus('error', `Token: ${(e as Error).message}`);
      return this.scheduleReconnect();
    }

    if (gen !== this.gen) return; // inzwischen gestoppt oder neu gestartet

    const params = new URLSearchParams({
      model_id: this.opts.model ?? 'scribe_v3_live',
      token,
      audio_format: 'pcm_16000',
      commit_strategy: 'vad',
    });
    if (this.opts.diarize) params.set('diarize', 'true');
    if (this.opts.language) params.set('language_code', this.opts.language);

    // Kennungen gelten nur innerhalb einer Verbindung.
    const local = (id: unknown) => `${gen}/${id}`;
    const words = (list: unknown): SttWord[] =>
      Array.isArray(list)
        ? list.map((w) => ({ ...w, speaker_id: w.speaker_id ? local(w.speaker_id) : null }))
        : [];
    let count = 0;

    const ws = new WebSocket(`${WS_BASE}?${params}`);
    this.ws = ws;

    ws.onopen = () => {
      if (gen !== this.gen) return;
      this.retry = 0;
      this.cb.onStatus('live');
      for (const m of this.queue) ws.send(m);
      this.queue = [];
    };

    ws.onmessage = (ev) => {
      if (gen !== this.gen) return;
      let data: any;
      try {
        data = JSON.parse(ev.data as string);
      } catch {
        return;
      }
      const type = data.message_type ?? data.type;
      if (type === 'partial_transcript') this.cb.onPartial(data.text ?? '', words(data.words));
      else if (type === 'committed_transcript' || type === 'committed_transcript_with_timestamps') {
        const id = local(data.segment_index ?? count);
        count++;
        if (data.text) this.cb.onCommitted(id, data.text);
      } else if (type === 'diarized_transcript') {
        const id = local(data.segment_index ?? count - 1);
        this.cb.onSpeakers(id, data.text ?? '', words(data.words));
      } else if (type === 'speakers_merged') {
        this.cb.onSpeakersMerged(local(data.from_speaker_id), local(data.to_speaker_id));
      } else if (typeof type === 'string' && (type.includes('error') || type === 'chunk_size_exceeded')) {
        const message = `${type}: ${data.message ?? data.error ?? ''}`;
        // Lieber Untertitel ohne Sprecher als gar keine: Neuaufbau ohne diese Option.
        if (this.opts.diarize && /diari[sz]/i.test(message)) this.opts.diarize = false;
        this.cb.onStatus('error', message);
      }
    };

    ws.onerror = () => {
      if (gen === this.gen) this.cb.onStatus('error', 'WebSocket-Fehler');
    };

    ws.onclose = () => {
      if (gen !== this.gen) return;
      this.ws = null;
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect() {
    if (!this.running) return;
    this.retry++;
    const delay = Math.min(10000, 500 * 2 ** Math.min(this.retry, 5));
    const gen = this.gen;
    setTimeout(() => {
      if (this.running && gen === this.gen) void this.connect();
    }, delay);
  }

  private async fetchToken(): Promise<string> {
    const res = await fetch(`${this.opts.backendUrl}/api/stt-token`, {
      method: 'POST',
      headers: { 'x-app-key': this.opts.appKey },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.token) throw new Error('kein Token in der Antwort');
    return json.token as string;
  }
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(bin);
}
