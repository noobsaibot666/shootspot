import SwiftUI
import WidgetKit

// Quick-action widgets. They show no data: each tap opens the app on a quick-action route
// (QuickRoute in _shared/QuickIntents.swift), so they need no sign-in or location of their own.
//   Scout   — small + Lock Screen circle: straight to the camera.
//   Viewfinder — small + Lock Screen circle: the director's viewfinder with your kit.
//   Nearby  — small + Lock Screen circle: the Feed around where you are.
//   ShootSpot — medium: all three buttons.
// Controls (iOS 18+) put the same three actions in Control Center, on the Lock Screen and on the
// Action button.

@main
struct ShootSpotWidgets: WidgetBundle {
  var body: some Widget {
    ScoutWidget()
    ViewfinderWidget()
    NearbyWidget()
    QuickActionsWidget()
    PublishLiveActivity()
    ViewfinderLiveActivity()
    if #available(iOS 18.0, *) {
      ScoutControl()
      ViewfinderControl()
      NearbyControl()
    }
  }
}

// MARK: - Timeline (static: the widgets never change)

struct QuickEntry: TimelineEntry {
  let date: Date
}

struct QuickProvider: TimelineProvider {
  func placeholder(in context: Context) -> QuickEntry { QuickEntry(date: .now) }

  func getSnapshot(in context: Context, completion: @escaping (QuickEntry) -> Void) {
    completion(QuickEntry(date: .now))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<QuickEntry>) -> Void) {
    completion(Timeline(entries: [QuickEntry(date: .now)], policy: .never))
  }
}

// MARK: - Actions

enum QuickAction {
  case scout, viewfinder, nearby

  var url: URL {
    switch self {
    case .scout: QuickRoute.scout
    case .viewfinder: QuickRoute.viewfinder
    case .nearby: QuickRoute.nearby
    }
  }
  var title: String {
    switch self {
    case .scout: "Scout"
    case .viewfinder: "Viewfinder"
    case .nearby: "Nearby"
    }
  }
  var subtitle: String {
    switch self {
    case .scout: "Photograph a spot"
    case .viewfinder: "Frame a shot"
    case .nearby: "Locations around you"
    }
  }
  /// For the three narrow tiles of the medium widget.
  var short: String {
    switch self {
    case .scout: "New spot"
    case .viewfinder: "Frame a shot"
    case .nearby: "Around you"
    }
  }
  var symbol: String {
    switch self {
    case .scout: "camera.fill"
    case .viewfinder: "viewfinder"
    case .nearby: "mappin.and.ellipse"
    }
  }
  var accessibility: String {
    switch self {
    case .scout: "Scout a location with the camera"
    case .viewfinder: "Open the viewfinder with your camera and lenses"
    case .nearby: "Show locations nearby"
    }
  }
}

// MARK: - Widgets

struct ScoutWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "ShootSpotScout", provider: QuickProvider()) { _ in
      SingleActionView(action: .scout)
    }
    .configurationDisplayName("Scout")
    .description("Open the camera to photograph a new location.")
    .supportedFamilies([.systemSmall, .accessoryCircular])
  }
}

struct ViewfinderWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "ShootSpotViewfinder", provider: QuickProvider()) { _ in
      SingleActionView(action: .viewfinder)
    }
    .configurationDisplayName("Viewfinder")
    .description("Frame a shot with your camera and lenses.")
    .supportedFamilies([.systemSmall, .accessoryCircular])
  }
}

struct NearbyWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "ShootSpotNearby", provider: QuickProvider()) { _ in
      SingleActionView(action: .nearby)
    }
    .configurationDisplayName("Nearby")
    .description("See the locations around where you are.")
    .supportedFamilies([.systemSmall, .accessoryCircular])
  }
}

struct QuickActionsWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "ShootSpotQuickActions", provider: QuickProvider()) { _ in
      QuickActionsView()
    }
    .configurationDisplayName("ShootSpot")
    .description("Scout a location, frame a shot or see what's nearby.")
    .supportedFamilies([.systemMedium])
  }
}

// MARK: - Views

/// The app icon and name, top left of the Home Screen widgets.
struct BrandHeader: View {
  var body: some View {
    HStack(spacing: 6) {
      Image("brand")
        .resizable()
        .keepsColours()
        .frame(width: 20, height: 20)
        .clipShape(RoundedRectangle(cornerRadius: 5, style: .continuous))
        .accessibilityHidden(true)
      Text("ShootSpot")
        .font(.system(size: 13, weight: .semibold))
        .foregroundStyle(Color("ink"))
    }
  }
}

struct SingleActionView: View {
  let action: QuickAction
  @Environment(\.widgetFamily) private var family

  var body: some View {
    Group {
      if family == .accessoryCircular {
        ZStack {
          AccessoryWidgetBackground()
          Image(systemName: action.symbol)
            .font(.system(size: 22, weight: .semibold))
            .widgetAccentable()
        }
        .widgetBackground(.clear)
      } else {
        VStack(alignment: .leading, spacing: 2) {
          BrandHeader()
          Spacer(minLength: 0)
          Image(systemName: action.symbol)
            .font(.system(size: 30, weight: .semibold))
            .foregroundStyle(Color("ink"))
            .padding(.bottom, 6)
          Text(action.title)
            .font(.system(size: 20, weight: .bold))
            .foregroundStyle(Color("ink"))
          Text(action.subtitle)
            .font(.system(size: 12))
            .foregroundStyle(Color("muted"))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .widgetBackground(Color("canvas"))
      }
    }
    .widgetURL(action.url)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(action.accessibility)
    .accessibilityAddTraits(.isButton)
  }
}

struct QuickActionsView: View {
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      BrandHeader()
      HStack(spacing: 8) {
        ActionTile(action: .scout, filled: true)
        ActionTile(action: .viewfinder, filled: false)
        ActionTile(action: .nearby, filled: false)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .widgetBackground(Color("canvas"))
  }
}

struct ActionTile: View {
  let action: QuickAction
  let filled: Bool
  @Environment(\.widgetRenderingMode) private var mode

  /// Tinted and clear Home Screens paint every colour the same, so there only the strength of
  /// the background may differ: a solid tile would swallow its own text.
  private var tinted: Bool { mode != .fullColor }
  private var ink: Color { filled && !tinted ? Color("onInk") : Color("ink") }
  private var background: Color {
    if tinted { return Color.primary.opacity(filled ? 0.28 : 0.12) }
    return filled ? Color("ink") : Color("surface")
  }

  var body: some View {
    Link(destination: action.url) {
      VStack(alignment: .leading, spacing: 2) {
        Image(systemName: action.symbol)
          .font(.system(size: 22, weight: .semibold))
        Spacer(minLength: 0)
        Text(action.title)
          .font(.system(size: 14, weight: .bold))
          .lineLimit(1)
          .minimumScaleFactor(0.7)
        Text(action.short)
          .font(.system(size: 11))
          .opacity(0.7)
          .lineLimit(1)
          .minimumScaleFactor(0.8)
      }
      .foregroundStyle(ink)
      .padding(10)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .background(
        RoundedRectangle(cornerRadius: 16, style: .continuous)
          .fill(background)
      )
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(action.accessibility)
    .accessibilityAddTraits(.isButton)
  }
}

extension Image {
  /// Without this the app icon becomes a blank square on a tinted Home Screen.
  @ViewBuilder
  func keepsColours() -> some View {
    if #available(iOS 18.0, *) {
      widgetAccentedRenderingMode(.fullColor)
    } else {
      self
    }
  }
}

extension View {
  /// containerBackground on iOS 17+ (required there); a plain background before.
  @ViewBuilder
  func widgetBackground(_ color: Color) -> some View {
    if #available(iOS 17.0, *) {
      containerBackground(color, for: .widget)
    } else {
      background(color)
    }
  }
}

// MARK: - Controls (Control Center, Lock Screen, Action button)

@available(iOS 18.0, *)
struct ScoutControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.exposeu.shootspot.control.scout") {
      ControlWidgetButton(action: ScoutIntent()) {
        Label("Scout", systemImage: "camera.fill")
      }
    }
    .displayName("Scout a location")
    .description("Open the ShootSpot camera.")
  }
}

@available(iOS 18.0, *)
struct ViewfinderControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.exposeu.shootspot.control.viewfinder") {
      ControlWidgetButton(action: ViewfinderIntent()) {
        Label("Viewfinder", systemImage: "viewfinder")
      }
    }
    .displayName("Viewfinder")
    .description("Frame a shot with your camera and lenses.")
  }
}

@available(iOS 18.0, *)
struct NearbyControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.exposeu.shootspot.control.nearby") {
      ControlWidgetButton(action: NearbyIntent()) {
        Label("Nearby", systemImage: "mappin.and.ellipse")
      }
    }
    .displayName("Locations nearby")
    .description("Open ShootSpot on the locations around you.")
  }
}
