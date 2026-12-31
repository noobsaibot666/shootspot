import ActivityKit
import Foundation

// KEEP IN SYNC with apps/mobile/targets/widget/ViewfinderActivityAttributes.swift. The app and the
// widget extension each compile their own copy; ActivityKit matches them by type name and encoded
// fields, so names and fields must be identical.

public struct ViewfinderActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var list: String
    public var shots: Int
    public var camera: String
    public var lens: String
    /// Ready to show, such as "35 mm".
    public var focal: String
  }
}
