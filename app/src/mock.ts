// Browser-Modus: tut so, als wäre eine Brille da.
// Mikrofon = PC- oder iPhone-Mikrofon, Anzeige = grünes Feld auf der Seite,
// Gesten = Tasten oder Buttons.
import type { AudioSource, Device, Gesture } from './device';

/** Verbindet Buttons und Tasten der Seite mit den Gesten. */
export function wireControls(fire: (g: Gesture) => void) {
  document.getElementById('controls')!.hidden = false;
  window.addEventListener('keydown', (e) => {
    // Beim Bedienen der Einstellungen keine Tastenkürzel auslösen.
    if ((e.target as HTMLElement).closest?.('select, input, #access')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      fire('tap');
    } else if (e.key === 'd' || e.key === 'D') fire('double');
    else if (e.key === 'l' || e.key === 'L') fire('long');
    else if (e.key === 'ArrowUp') fire('up');
    else if (e.key === 'ArrowDown') fire('down');
  });
  document.getElementById('btn-toggle')!.onclick = () => fire('tap');
  document.getElementById('fs-toggle')!.onclick = () => fire('tap');
  document.getElementById('btn-clear')!.onclick = () => fire('double');
  document.getElementById('btn-source')!.onclick = () => fire('long');
}

export function createMockDevice(): Device {
  const screen = document.getElementById('glasses')!;
  screen.hidden = false;
  screen.textContent = 'HörBrücke bereit\nTippen = Start';

  let ctx: AudioContext | null = null;
  let stream: MediaStream | null = null;
  let gestureHandler: ((g: Gesture) => void) | null = null;

  const fire = (g: Gesture) => gestureHandler?.(g);

  wireControls(fire);
  screen.onclick = () => fire('tap');

  return {
    name: 'Browser-Modus',
    canSwitchSource: false,
    async startAudio(_source: AudioSource, onPcm) {
      // Im Browser gibt es nur ein Mikrofon – die Quelle wird ignoriert.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      ctx = new AudioContext();
      await ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}pcm-worklet.js`);
      const src = ctx.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(ctx, 'pcm-worklet');
      node.port.onmessage = (e) => onPcm(new Uint8Array(e.data as ArrayBuffer));
      src.connect(node);
      // Nicht mit ctx.destination verbinden, sonst hört man sich selbst.
    },
    async stopAudio() {
      stream?.getTracks().forEach((t) => t.stop());
      await ctx?.close();
      stream = null;
      ctx = null;
    },
    async render(text: string) {
      screen.textContent = text;
    },
    onGesture(cb) {
      gestureHandler = cb;
    },
  };
}
