import { useEffect, useSyncExternalStore } from 'react';
import type { CameraOrientation } from 'react-native-vision-camera';

/**
 * How the phone is held while the viewfinder is open. Screens opened from it (kit, shot list)
 * turn to the same side, so nobody has to turn the phone back to read them. Opened from
 * elsewhere they stay upright, like the rest of the app.
 */
let held: CameraOrientation = 'up';
const listeners = new Set<() => void>();

function set(next: CameraOrientation) {
  if (next === held) return;
  held = next;
  listeners.forEach((fn) => fn());
}

/** Called by the viewfinder, which stays mounted underneath the screens it opens. */
export function useReportTurn(orientation: CameraOrientation | undefined) {
  useEffect(() => set(orientation ?? 'up'), [orientation]);
  useEffect(() => () => set('up'), []);
}

/** The screen orientation for a screen that may be opened from the viewfinder. */
export function useTurn(): 'portrait_up' | 'landscape_left' | 'landscape_right' {
  const now = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => held,
  );
  // The camera names the side the top of the phone points to, the system the other one.
  return now === 'left' ? 'landscape_right' : now === 'right' ? 'landscape_left' : 'portrait_up';
}
