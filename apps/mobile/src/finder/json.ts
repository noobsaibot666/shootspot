import { File, Paths } from 'expo-file-system';

/**
 * Small JSON documents on the phone. Written to a side file and moved into place, so an app that
 * is killed mid-write never leaves half a file behind.
 */
export function readJson<T>(name: string): T | null {
  const f = new File(Paths.document, name);
  if (!f.exists) return null;
  try {
    return JSON.parse(f.textSync()) as T;
  } catch {
    // Unreadable: keep it aside instead of letting the next write replace it.
    try {
      f.copySync(new File(Paths.document, `${name}.broken`), { overwrite: true });
    } catch {}
    return null;
  }
}

export function writeJson(name: string, value: unknown) {
  const tmp = new File(Paths.document, `${name}.tmp`);
  tmp.create({ overwrite: true });
  tmp.writeSync(JSON.stringify(value));
  tmp.moveSync(new File(Paths.document, name), { overwrite: true });
}
