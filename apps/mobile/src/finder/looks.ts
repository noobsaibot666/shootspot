import {
  BUILT_IN_LOOKS,
  LookError,
  makeLook,
  parseCube,
  lookLayout,
  type LookTable,
} from '@shootspot/shared/gear';
import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { getFinder, setFinder, type SavedLook } from './store';

/**
 * Looks on this phone. An imported .cube is stored as its ready colour table, so choosing it
 * again does not parse hundreds of thousands of lines.
 */
const folder = () => new Directory(Paths.document, 'finder-looks');
const tableFile = (id: string) => new File(folder(), `${id}.rgba`);

export function lookName(id: string): string {
  return (
    BUILT_IN_LOOKS.find((l) => l.id === id)?.name ??
    getFinder().looks.find((l) => l.id === id)?.name ??
    'Look'
  );
}

let cached: { id: string; table: LookTable } | null = null;

export function loadLook(id: string): LookTable | null {
  if (cached?.id === id) return cached.table;
  let table: LookTable | null = null;
  const own = BUILT_IN_LOOKS.find((l) => l.id === id);
  if (own) table = makeLook(33, own.fn);
  else {
    const saved = getFinder().looks.find((l) => l.id === id);
    try {
      const layout = saved && lookLayout(saved.size);
      const rgba = layout && tableFile(id).bytesSync();
      if (layout && rgba?.length === layout.width * layout.height * 4) table = { ...layout, rgba };
    } catch {}
  }
  if (table) cached = { id, table };
  return table;
}

const MAX_FILE = 20 * 1024 * 1024;

/** Lets the member choose a .cube file. Null when cancelled; throws LookError to show. */
export async function importLook(): Promise<SavedLook | null> {
  // Phones know no file type for .cube, so every file can be picked and the content decides.
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  const asset = res.assets?.[0];
  if (!asset) return null;
  const picked = new File(asset.uri);
  try {
    if ((asset.size ?? 0) > MAX_FILE) throw new LookError('This file is too large for a look.');
    const table = parseCube(await picked.text());
    const look = {
      id: Crypto.randomUUID(),
      name: asset.name.replace(/\.cube$/i, '').slice(0, 60) || 'Imported look',
      size: table.size,
    };
    if (!folder().exists) folder().create({ intermediates: true });
    const f = tableFile(look.id);
    f.create({ overwrite: true });
    await f.write(table.rgba);
    setFinder({ looks: [...getFinder().looks, look] });
    return look;
  } finally {
    // The picker's copy in the cache is ours to remove; the member's own file is untouched.
    try {
      picked.delete();
    } catch {}
  }
}

export function deleteLook(id: string) {
  const s = getFinder();
  setFinder({
    looks: s.looks.filter((l) => l.id !== id),
    look: s.look?.id === id ? null : s.look,
  });
  try {
    if (tableFile(id).exists) tableFile(id).delete();
  } catch {}
}
