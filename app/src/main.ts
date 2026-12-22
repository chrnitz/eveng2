import type { AudioSource, Device, Gesture } from './device';
import { tryConnectGlasses } from './glasses';
import { createMockDevice } from './mock';
import { SttClient } from './stt';
import { Subtitles } from './subtitles';

const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL as string) || 'http://localhost:8787';
const APP_KEY = (import.meta.env.VITE_APP_KEY as string) || '';
const LANGUAGE = (import.meta.env.VITE_LANGUAGE as string) ?? 'de';

const logEl = document.getElementById('log')!;
const modeEl = document.getElementById('mode')!;
function log(msg: string) {
  console.log(msg);
  logEl.textContent = `${new Date().toLocaleTimeString()}  ${msg}\n` + logEl.textContent;
}

async function main() {
  // ?mock=1 erzwingt den Browser-Modus, sonst kurz auf Brille/Simulator warten.
  const forceMock = new URLSearchParams(location.search).has('mock');
  const device: Device = (!forceMock && (await tryConnectGlasses())) || createMockDevice();
  modeEl.textContent = `Modus: ${device.name}`;
  log(`Gestartet im ${device.name}`);

  const subs = new Subtitles({ charsPerLine: 38, visibleLines: 4 });
  let running = false;
  let source: AudioSource = 'glasses';
  let status = 'Pausiert – Tippen = Start';

  // Anzeige gedrosselt aktualisieren (max. alle 200 ms)
  let dirty = true;
  setInterval(() => {
    if (!dirty) return;
    dirty = false;
    device.render(subs.render(status)).catch((e) => log(`Anzeige-Fehler: ${e}`));
  }, 200);
  const redraw = () => (dirty = true);

  const stt = new SttClient(
    { backendUrl: BACKEND_URL, appKey: APP_KEY, language: LANGUAGE || undefined },
    {
      onPartial: (t) => {
        subs.setPartial(t);
        redraw();
      },
      onCommitted: (t) => {
        subs.commit(t);
        redraw();
      },
      onStatus: (s, detail) => {
        const label = {
          connecting: 'Verbinde …',
          live: `● Live · ${LANGUAGE || 'auto'} · ${source === 'glasses' ? 'Brille' : 'Handy'}`,
          reconnecting: 'Verbindung weg – neu …',
          stopped: 'Pausiert – Tippen = Start',
          error: 'Fehler – siehe Log',
        }[s];
        status = label;
        if (detail) log(`${s}: ${detail}`);
        redraw();
      },
    },
  );

  async function start() {
    running = true;
    await stt.start();
    try {
      await device.startAudio(source, (pcm) => stt.sendPcm(pcm));
      log('Audio läuft');
    } catch (e) {
      log(`Mikrofon-Fehler: ${e}`);
      stt.stop();
      running = false;
    }
  }

  async function stop() {
    running = false;
    await device.stopAudio().catch(() => {});
    stt.stop();
    log('Gestoppt');
  }

  device.onGesture(async (g: Gesture) => {
    switch (g) {
      case 'tap':
        running ? await stop() : await start();
        break;
      case 'double':
        subs.clear();
        break;
      case 'up':
        subs.scrollUp();
        break;
      case 'down':
        subs.scrollDown();
        break;
      case 'long':
        source = source === 'glasses' ? 'phone' : 'glasses';
        log(`Quelle: ${source}`);
        if (running) {
          await device.stopAudio();
          await device.startAudio(source, (pcm) => stt.sendPcm(pcm));
        }
        break;
    }
    redraw();
  });
}

main().catch((e) => log(`Startfehler: ${e}`));
