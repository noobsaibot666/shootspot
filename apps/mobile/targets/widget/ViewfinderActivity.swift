import ActivityKit
import SwiftUI
import WidgetKit

// Viewfinder session (Live Activity): the shot list with its count, and the camera and lens in
// use. It starts with the first shot, and tapping it returns to the viewfinder. It shows no photo:
// shots are private to the member, and the Lock Screen is not (D-46). Started and ended by the
// app (modules/publish-activity, src/finder/session.ts).

struct ViewfinderLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: ViewfinderActivityAttributes.self) { context in
      ViewfinderLockScreenView(state: context.state)
        .activityBackgroundTint(Color("canvas"))
        .activitySystemActionForegroundColor(Color("ink"))
        .widgetURL(QuickRoute.viewfinder)
    } dynamicIsland: { context in
      let state = context.state
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Image(systemName: "viewfinder")
            .font(.system(size: 28, weight: .semibold))
            .padding(.leading, 4)
            .accessibilityHidden(true)
        }
        DynamicIslandExpandedRegion(.trailing) {
          FocalText(focal: state.focal, size: 17).padding(.trailing, 4)
        }
        DynamicIslandExpandedRegion(.center) {
          VStack(alignment: .leading, spacing: 2) {
            Text(state.list)
              .font(.system(size: 15, weight: .semibold))
              .lineLimit(1)
            Text(state.count)
              .font(.system(size: 13))
              .foregroundStyle(.secondary)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        DynamicIslandExpandedRegion(.bottom) {
          Text("\(state.camera)  ·  \(state.lens)")
            .font(.system(size: 12))
            .foregroundStyle(.secondary)
            .lineLimit(1)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 4)
            .padding(.top, 4)
        }
      } compactLeading: {
        Image(systemName: "viewfinder").accessibilityLabel("Viewfinder")
      } compactTrailing: {
        FocalText(focal: state.focal, size: 13)
      } minimal: {
        Image(systemName: "viewfinder").accessibilityLabel("Viewfinder")
      }
      .widgetURL(QuickRoute.viewfinder)
    }
  }
}

extension ViewfinderActivityAttributes.ContentState {
  var count: String { shots == 1 ? "1 shot" : "\(shots) shots" }
}

/// Technical data is monospaced, as in the app.
struct FocalText: View {
  let focal: String
  let size: CGFloat

  var body: some View {
    Text(focal)
      .font(.system(size: size, weight: .semibold, design: .monospaced))
      .lineLimit(1)
      .minimumScaleFactor(0.7)
  }
}

struct ViewfinderLockScreenView: View {
  let state: ViewfinderActivityAttributes.ContentState

  var body: some View {
    HStack(spacing: 12) {
      Image(systemName: "viewfinder")
        .font(.system(size: 26, weight: .semibold))
        .frame(width: 48, height: 48)
        .background(
          RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color("surface")))
      VStack(alignment: .leading, spacing: 3) {
        // A long list name is cut, never the count.
        HStack(spacing: 6) {
          Text(state.list).lineLimit(1)
          Text("· \(state.count)").lineLimit(1).fixedSize()
        }
        .font(.system(size: 15, weight: .semibold))
        Text(state.camera)
          .font(.system(size: 13))
          .lineLimit(1)
        Text(state.lens)
          .font(.system(size: 12))
          .foregroundStyle(Color("muted"))
          .lineLimit(1)
      }
      Spacer(minLength: 0)
      FocalText(focal: state.focal, size: 17).layoutPriority(1)
    }
    .foregroundStyle(Color("ink"))
    .padding(14)
    .accessibilityElement(children: .combine)
    .accessibilityHint("Opens the viewfinder")
  }
}
