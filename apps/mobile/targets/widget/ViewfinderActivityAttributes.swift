import ActivityKit
import Foundation

// KEEP IN SYNC with apps/mobile/modules/publish-activity/ios/ViewfinderActivityAttributes.swift. The app and the
// widget extension each compile their own copy; ActivityKit matches them by type name and encoded
// fields, so names and fields must be identical.

struct ViewfinderActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var list: String
    var shots: Int
    var camera: String
    var lens: String
    /// Ready to show, such as "35 mm".
    var focal: String
  }
}
