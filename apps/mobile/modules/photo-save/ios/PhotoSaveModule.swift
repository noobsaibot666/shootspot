import ExpoModulesCore
import Photos

/// Adds a photo file to the member's photo library. Asks only for permission to add, so the app
/// can never read the library through this. JS side: src/finder/camera-roll.ts.
public class PhotoSaveModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PhotoSave")

    AsyncFunction("save") { (uri: String) async throws -> String in
      guard let url = URL(string: uri), url.isFileURL else { return "failed" }
      let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
      guard status == .authorized || status == .limited else { return "denied" }
      try await PHPhotoLibrary.shared().performChanges {
        _ = PHAssetChangeRequest.creationRequestForAssetFromImage(atFileURL: url)
      }
      return "saved"
    }
  }
}
