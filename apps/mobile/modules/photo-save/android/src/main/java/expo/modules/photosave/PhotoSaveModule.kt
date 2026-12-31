package expo.modules.photosave

import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Adds a photo file to the phone's gallery (Pictures/ShootSpot). Since Android 10 an app may add
 * its own pictures without any permission; older versions would need storage access, which the
 * app does not ask for, so there it reports "failed". JS side: src/finder/camera-roll.ts.
 */
class PhotoSaveModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PhotoSave")

    AsyncFunction("save") { uri: String -> save(uri) }
  }

  private fun save(uri: String): String {
    val resolver = appContext.reactContext?.contentResolver ?: return "failed"
    val path = Uri.parse(uri).path
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || path == null) return "failed"
    val values = ContentValues().apply {
      put(MediaStore.Images.Media.DISPLAY_NAME, "ShootSpot-${System.currentTimeMillis()}.jpg")
      put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
      put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/ShootSpot")
      put(MediaStore.Images.Media.IS_PENDING, 1)
    }
    val target = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
      ?: return "failed"
    return try {
      resolver.openOutputStream(target)!!.use { out -> File(path).inputStream().use { it.copyTo(out) } }
      resolver.update(
        target,
        ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) },
        null,
        null,
      )
      "saved"
    } catch (_: Exception) {
      resolver.delete(target, null, null)
      "failed"
    }
  }
}
