import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { readJson, writeJson } from './json';

/**
 * Viewfinder shots. They stay on this phone and are never sent anywhere (D-46): one JSON
 * document plus a folder of photos. A shot list owns its shots and their order.
 */
export interface Shot {
  id: string;
  takenAt: string;
  title: string;
  note: string;
  camera: string;
  format: string;
  lens: string;
  focal: number;
  squeeze: number;
  /** Shape of the frame, width ÷ height. */
  aspect: number;
  /** The part of the frame the phone could see; under 1 when the lens is wider than the phone. */
  cover: { x: number; y: number };
  /** Horizontal and vertical angle of view of the frame, in degrees. */
  hDeg: number;
  vDeg: number;
  bearingDeg: number | null;
  /** Name of the look the photo was saved with. */
  look?: string;
  /** Imitated lens character, when not clean. */
  character?: string;
}

export interface ShotList {
  id: string;
  name: string;
  shotIds: string[];
}

interface ShotsState {
  lists: ShotList[];
  shots: Record<string, Shot>;
  /** New shots go here. */
  currentListId: string;
}

const FILE = 'finder-shots.json';
const photos = () => new Directory(Paths.document, 'finder-shots');
export const shotPhoto = (id: string) => new File(photos(), `${id}.jpg`);

const listeners = new Set<() => void>();
let state: ShotsState | null = null;

function initial(): ShotsState {
  const first = { id: Crypto.randomUUID(), name: 'Scout', shotIds: [] };
  return { lists: [first], shots: {}, currentListId: first.id };
}

export const getShots = (): ShotsState => (state ??= readJson<ShotsState>(FILE) ?? initial());

function commit(next: ShotsState) {
  if (!next.lists.length) next = { ...initial(), shots: next.shots };
  if (!next.lists.some((l) => l.id === next.currentListId)) {
    next = { ...next, currentListId: next.lists[0]!.id };
  }
  writeJson(FILE, next);
  state = next;
  listeners.forEach((fn) => fn());
}

export function useShots(): ShotsState {
  return useSyncExternalStore((fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, getShots);
}

export const currentList = (s: ShotsState): ShotList =>
  s.lists.find((l) => l.id === s.currentListId) ?? s.lists[0]!;

/** Adds a shot to the current list; the photo is copied out of the temporary folder first. */
export async function addShot(shot: Omit<Shot, 'id'>, photoUri: string): Promise<Shot> {
  const id = Crypto.randomUUID();
  if (!photos().exists) photos().create({ intermediates: true });
  await new File(photoUri).copy(shotPhoto(id));
  const s = getShots();
  const list = currentList(s);
  commit({
    ...s,
    shots: { ...s.shots, [id]: { ...shot, id } },
    lists: s.lists.map((l) => (l.id === list.id ? { ...l, shotIds: [...l.shotIds, id] } : l)),
  });
  return { ...shot, id };
}

export function updateShot(id: string, patch: Partial<Pick<Shot, 'title' | 'note'>>) {
  const s = getShots();
  const shot = s.shots[id];
  if (shot) commit({ ...s, shots: { ...s.shots, [id]: { ...shot, ...patch } } });
}

function removePhotos(ids: string[]) {
  for (const id of ids) {
    try {
      if (shotPhoto(id).exists) shotPhoto(id).delete();
    } catch {}
  }
}

export function deleteShot(id: string) {
  const s = getShots();
  const shots = { ...s.shots };
  delete shots[id];
  commit({
    ...s,
    shots,
    lists: s.lists.map((l) => ({ ...l, shotIds: l.shotIds.filter((x) => x !== id) })),
  });
  removePhotos([id]);
}

export function addList(name: string): string {
  const s = getShots();
  const id = Crypto.randomUUID();
  commit({ ...s, lists: [{ id, name, shotIds: [] }, ...s.lists], currentListId: id });
  return id;
}

export function updateList(id: string, patch: Partial<Pick<ShotList, 'name' | 'shotIds'>>) {
  const s = getShots();
  commit({ ...s, lists: s.lists.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
}

export const setCurrentList = (id: string) => commit({ ...getShots(), currentListId: id });

/** Deletes the list together with its shots. */
export function deleteList(id: string) {
  const s = getShots();
  const gone = s.lists.find((l) => l.id === id)?.shotIds ?? [];
  const shots = { ...s.shots };
  for (const x of gone) delete shots[x];
  commit({ ...s, shots, lists: s.lists.filter((l) => l.id !== id) });
  removePhotos(gone);
}

export function moveShot(id: string, toListId: string) {
  const s = getShots();
  commit({
    ...s,
    lists: s.lists.map((l) => {
      const without = l.shotIds.filter((x) => x !== id);
      return { ...l, shotIds: l.id === toListId ? [...without, id] : without };
    }),
  });
}
