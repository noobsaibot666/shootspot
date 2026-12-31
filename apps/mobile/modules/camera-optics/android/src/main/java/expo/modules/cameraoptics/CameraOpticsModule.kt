package expo.modules.cameraoptics

import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The phone camera's angle of view at zoom ratio 1, which VisionCamera does not expose. `id` is
 * VisionCamera's device id (the Camera2 camera id). Computed from the sensor's active area and
 * the default lens; photos and preview are the centred 4:3 part of it.
 */
class CameraOpticsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CameraOptics")

    Function("read") { id: String -> read(id) }
  }

  private fun read(id: String): Map<String, Double>? = try {
    val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    val manager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
    val info = manager.getCameraCharacteristics(id)
    val size = info.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)
    val pixels = info.get(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE)
    val active = info.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE)
    val focal = info.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull()
    if (size == null || pixels == null || active == null || focal == null || focal <= 0f) {
      null
    } else {
      var w = size.width.toDouble() * active.width() / pixels.width
      var h = size.height.toDouble() * active.height() / pixels.height
      if (w / h > 4.0 / 3) w = h * 4 / 3 else h = w * 3 / 4
      if (w > 0 && h > 0) mapOf("x" to w / (2 * focal), "y" to h / (2 * focal)) else null
    }
  } catch (_: Exception) {
    null
  }
}
