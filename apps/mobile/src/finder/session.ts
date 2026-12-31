import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * Viewfinder session outside the app (iOS): a Live Activity in the Dynamic Island and on the Lock
 * Screen with the shot list, its count, the camera and the lens. It starts with the first shot
 * and ends when the viewfinder is closed. Native side: modules/publish-activity/ios and
 * targets/widget/ViewfinderActivity.swift. Older builds and Android: every call is a no-op.
 */
interface Session {
  list: string;
  shots: number;
  camera: string;
  lens: string;
  focal: string;
}

interface Native {
  syncViewfinder?(
    list: string,
    shots: number,
    camera: string,
    lens: string,
    focal: string,
  ): Promise<void>;
  endViewfinder?(): Promise<void>;
}

const native =
  Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('PublishActivity') : null;

let running = false;
let shown = '';
// One call after the other, so an update never arrives after the end.
let queue: Promise<unknown> = Promise.resolve();

/** Starts the session, or updates it when something changed. */
export function syncSession(s: Session) {
  const next = JSON.stringify(s);
  if (running && next === shown) return;
  running = true;
  shown = next;
  queue = queue
    .then(() => native?.syncViewfinder?.(s.list, s.shots, s.camera, s.lens, s.focal))
    .catch(() => {});
}

export const sessionRunning = () => running;

export function endSession() {
  if (!running) return;
  running = false;
  queue = queue.then(() => native?.endViewfinder?.()).catch(() => {});
}
