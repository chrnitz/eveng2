// Anbindung an die echte Even G2 bzw. den Even Hub Simulator.
import {
  waitForEvenAppBridge,
  CreateStartUpPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
  AudioInputSource,
  OsEventTypeList,
} from '@evenrealities/even_hub_sdk';
import type { AudioSource, Device, Gesture } from './device';
import { wireControls } from './mock';

const CONTAINER_ID = 1;
const CONTAINER_NAME = 'subs'; // max. 16 Zeichen

type Bridge = Awaited<ReturnType<typeof waitForEvenAppBridge>>;

/** Wartet höchstens `ms` Millisekunden auf die Even-Bridge. null = keine Brille/kein Simulator. */
export async function tryConnectGlasses(ms = 2000): Promise<Device | null> {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));
  const bridge = (await Promise.race([waitForEvenAppBridge(), timeout])) as Bridge | null;
  if (!bridge) return null;
  return createGlassesDevice(bridge);
}

async function createGlassesDevice(bridge: Bridge): Promise<Device> {
  // Startseite: ein Textcontainer über das ganze Display.
  const text = new TextContainerProperty({
    xPosition: 0,
    yPosition: 0,
    width: 576,
    height: 288,
    borderWidth: 0,
    borderColor: 0,
    paddingLength: 6,
    containerID: CONTAINER_ID,
    containerName: CONTAINER_NAME,
    content: 'HörBrücke bereit\nTippen = Start',
    isEventCapture: 1,
  });
  const result = await bridge.createStartUpPageContainer(
    new CreateStartUpPageContainer({ containerTotalNum: 1, textObject: [text] }),
  );
  if (result !== 0) console.warn('createStartUpPageContainer Ergebnis:', result);

  let pcmHandler: ((pcm: Uint8Array) => void) | null = null;
  let gestureHandler: ((g: Gesture) => void) | null = null;

  bridge.onEvenHubEvent((event: any) => {
    // Audio
    const audio = event?.audioEvent;
    if (audio?.audioPcm && pcmHandler) {
      pcmHandler(audio.audioPcm as Uint8Array);
      return;
    }
    // Gesten: der Event-Typ steckt je nach Quelle in einem Unterobjekt.
    const input = event?.textEvent ?? event?.listEvent ?? event?.sysEvent;
    if (!input || !gestureHandler) return;
    // CLICK_EVENT hat den Wert 0 und kommt oft als "undefined" an.
    const g = mapGesture(input.eventType ?? OsEventTypeList.CLICK_EVENT);
    if (g) gestureHandler(g);
  });

  // Buttons und Tasten auf der Seite funktionieren auch mit Brille/Simulator.
  wireControls((g) => gestureHandler?.(g));

  return {
    name: 'Even G2 / Simulator',
    canSwitchSource: true,
    async startAudio(source: AudioSource, onPcm) {
      pcmHandler = onPcm;
      const ok = await bridge.audioControl(
        true,
        source === 'phone' ? AudioInputSource.Phone : AudioInputSource.Glasses,
      );
      if (ok === false) throw new Error(`Mikrofon (${source}) konnte nicht gestartet werden`);
    },
    async stopAudio() {
      await bridge.audioControl(false);
      pcmHandler = null;
    },
    async render(content: string) {
      await bridge.textContainerUpgrade(
        new TextContainerUpgrade({
          containerID: CONTAINER_ID,
          containerName: CONTAINER_NAME,
          content: content.slice(0, 2000),
        }),
      );
    },
    onGesture(cb) {
      gestureHandler = cb;
    },
  };
}

function mapGesture(type: number): Gesture | null {
  const T: any = OsEventTypeList;
  switch (type) {
    case T.CLICK_EVENT:
      return 'tap';
    case T.DOUBLE_CLICK_EVENT:
      return 'double';
    case T.SCROLL_TOP_EVENT:
      return 'up';
    case T.SCROLL_BOTTOM_EVENT:
      return 'down';
    case T.LONG_PRESS_EVENT:
      return 'long';
    default:
      return null;
  }
}
