import { requireOptionalNativeModule } from 'expo';

/** modules/photo-save; null in a build made before it existed. */
const native = requireOptionalNativeModule<{
  save(uri: string): Promise<'saved' | 'denied' | 'failed'>;
}>('PhotoSave');

/** Copies a shot into the phone's photo library. The first call asks for permission to add. */
export async function saveToCameraRoll(uri: string): Promise<'saved' | 'denied' | 'failed'> {
  try {
    return (await native?.save(uri)) ?? 'failed';
  } catch {
    return 'failed';
  }
}
