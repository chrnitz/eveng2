// Gemeinsame Schnittstelle für "echte Brille / Simulator" und "Browser-Modus".
// So bleibt die restliche App gleich, egal wo sie läuft.

export type Gesture = 'tap' | 'double' | 'up' | 'down' | 'long';
export type AudioSource = 'glasses' | 'phone';

export interface Device {
  /** Kurzer Name für die Statusanzeige */
  readonly name: string;
  /** true, wenn zwischen Brillen- und Handy-Mikrofon gewechselt werden kann */
  readonly canSwitchSource: boolean;
  /** Startet die Audioaufnahme. onPcm bekommt PCM 16 kHz, 16-bit LE, mono. */
  startAudio(source: AudioSource, onPcm: (pcm: Uint8Array) => void): Promise<void>;
  stopAudio(): Promise<void>;
  /** Zeigt Text auf der (simulierten) Brille an. */
  render(text: string): Promise<void>;
  /** Meldet Tipp, Doppel-Tipp, Wischen, langes Drücken. */
  onGesture(cb: (g: Gesture) => void): void;
}
