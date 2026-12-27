import { AccessGate } from './access';
import type { AudioSource, Device, Gesture } from './device';
import { tryConnectGlasses } from './glasses';
import { createMockDevice } from './mock';
import { FullscreenView } from './fullscreen';
import {
  FONT_MAX,
  FONT_MIN,
  FONT_STEP,
  loadSettings,
  saveSettings,
  withoutUmlauts,
  type Language,
} from './settings';
import { SttClient } from './stt';
import { Subtitles } from './subtitles';
import { ScreenWakeLock } from './wakelock';

const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL as string) || 'http://localhost:8787';
const DEFAULT_LANGUAGE = (import.meta.env.VITE_LANGUAGE as string) ?? 'de';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const logEl = el('log');
const modeEl = el('mode');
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

  el('btn-source').hidden = !device.canSwitchSource;

  const settings = loadSettings(DEFAULT_LANGUAGE);
  const subs = new Subtitles({ charsPerLine: 38, visibleLines: settings.lines });
  const view = new FullscreenView();
  const wakeLock = new ScreenWakeLock(log);
  let running = false;
  let source: AudioSource = 'glasses';
  let state: 'connecting' | 'live' | 'reconnecting' | 'stopped' | 'error' = 'stopped';

  function statusText(): string {
    switch (state) {
      case 'connecting':
        return 'Verbinde …';
      case 'live': {
        const parts = ['● Live', settings.language || 'auto'];
        if (device.canSwitchSource) parts.push(source === 'glasses' ? 'Brille' : 'Handy');
        return parts.join(' · ');
      }
      case 'reconnecting':
        return 'Verbindung weg – neu …';
      case 'error':
        return 'Fehler – siehe Log';
      case 'stopped':
        return access.code ? 'Pausiert – Tippen = Start' : 'Zugangscode am Handy eingeben';
    }
  }

  function setRunning(value: boolean) {
    running = value;
    el('btn-toggle').textContent = el('fs-toggle').textContent = value ? 'Stopp' : 'Start';
    if (value) wakeLock.enable();
    else wakeLock.disable();
  }

  // Anzeige gedrosselt aktualisieren (max. alle 200 ms)
  let dirty = true;
  setInterval(() => {
    if (!dirty) return;
    dirty = false;
    view.update(state === 'stopped' ? 'Pausiert' : statusText(), subs.turns);
    device.render(subs.render(statusText())).catch((e) => log(`Anzeige-Fehler: ${e}`));
  }, 200);
  const redraw = () => (dirty = true);
  const access = new AccessGate(BACKEND_URL, redraw);
  el('btn-access').onclick = () => access.ask();

  const stt = new SttClient(
    {
      backendUrl: BACKEND_URL,
      code: () => access.code,
      language: settings.language || undefined,
      diarize: settings.speakers,
    },
    {
      onPartial: (text, words) => {
        subs.setPartial(text, words);
        redraw();
      },
      onCommitted: (id, text) => {
        subs.commit(id, text);
        redraw();
      },
      onSpeakers: (id, text, words) => {
        subs.setSpeakers(id, text, words);
        redraw();
      },
      onSpeakersMerged: (from, to) => {
        subs.mergeSpeakers(from, to);
        redraw();
      },
      onWrongCode: () => {
        log('Zugangscode abgelehnt');
        void stop();
        access.reject();
      },
      onStatus: (s, detail) => {
        state = s;
        if (detail) log(`${s}: ${detail}`);
        redraw();
      },
    },
  );

  async function start() {
    if (!access.code) return access.ask();
    setRunning(true);
    await stt.start();
    if (!running) return; // während des Verbindens gestoppt
    try {
      await device.startAudio(source, (pcm) => stt.sendPcm(pcm));
      log('Audio läuft');
    } catch (e) {
      log(`Mikrofon-Fehler: ${e}`);
      stt.stop();
      setRunning(false);
    }
  }

  async function stop() {
    setRunning(false);
    await device.stopAudio().catch(() => {});
    stt.stop();
    log('Gestoppt');
  }

  function applySettings() {
    subs.setOptions({
      visibleLines: settings.lines,
      transform: settings.replaceUmlauts ? withoutUmlauts : undefined,
    });
    view.setFontSize(settings.fontSize);
    el('set-font').textContent = String(settings.fontSize);
    el('font-preview').style.fontSize = `${settings.fontSize}px`;
    redraw();
  }
  function changed() {
    saveSettings(settings);
    applySettings();
  }

  const languageInput = el<HTMLSelectElement>('set-language');
  const linesInput = el<HTMLSelectElement>('set-lines');
  const umlautInput = el<HTMLInputElement>('set-umlauts');
  const speakersInput = el<HTMLInputElement>('set-speakers');
  languageInput.value = settings.language;
  linesInput.value = String(settings.lines);
  umlautInput.checked = settings.replaceUmlauts;
  speakersInput.checked = settings.speakers;

  languageInput.onchange = () => {
    settings.language = languageInput.value as Language;
    changed();
    stt.setOptions({ language: settings.language || undefined });
  };
  linesInput.onchange = () => {
    settings.lines = Number(linesInput.value);
    changed();
  };
  umlautInput.onchange = () => {
    settings.replaceUmlauts = umlautInput.checked;
    changed();
  };
  speakersInput.onchange = () => {
    settings.speakers = speakersInput.checked;
    changed();
    stt.setOptions({ diarize: settings.speakers });
  };
  const stepFont = (step: number) => {
    settings.fontSize = Math.min(FONT_MAX, Math.max(FONT_MIN, settings.fontSize + step));
    changed();
  };
  el('fs-smaller').onclick = el('set-smaller').onclick = () => stepFont(-FONT_STEP);
  el('fs-bigger').onclick = el('set-bigger').onclick = () => stepFont(FONT_STEP);
  el('btn-settings').onclick = () => {
    const panel = el('settings');
    panel.hidden = !panel.hidden;
    el('btn-settings').setAttribute('aria-expanded', String(!panel.hidden));
  };
  applySettings();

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
