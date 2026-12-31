import AVFoundation
import ExpoModulesCore

/// The phone camera's horizontal angle of view at zoom 1, which VisionCamera does not expose.
/// `id` is VisionCamera's device id (AVCaptureDevice.uniqueID). Read it while the camera runs:
/// the value belongs to the active format.
public class CameraOpticsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CameraOptics")

    Function("read") { (id: String) -> [String: Double]? in
      guard let device = AVCaptureDevice(uniqueID: id) else { return nil }
      let format = device.activeFormat
      let size = CMVideoFormatDescriptionGetDimensions(format.formatDescription)
      let degrees =
        device.isGeometricDistortionCorrectionEnabled
        ? format.geometricDistortionCorrectedVideoFieldOfView
        : format.videoFieldOfView
      guard degrees > 0, degrees < 180, size.width > 0, size.height > 0 else { return nil }
      let x = tan(Double(degrees) * .pi / 360)
      return ["x": x, "y": x * Double(size.height) / Double(size.width)]
    }
  }
}
