import SwiftUI
import WidgetKit

struct GlanceEntry: TimelineEntry {
  let date: Date
  let glance: Glance?
  let signedIn: Bool
}

struct GlanceProvider: TimelineProvider {
  func placeholder(in context: Context) -> GlanceEntry {
    GlanceEntry(date: .now, glance: .sample, signedIn: true)
  }

  func getSnapshot(in context: Context, completion: @escaping (GlanceEntry) -> Void) {
    if context.isPreview {
      completion(placeholder(in: context))
      return
    }
    Task { completion(await entry()) }
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<GlanceEntry>) -> Void) {
    Task {
      let now = Date.now
      let entry = await entry()
      // The phone asks for a reload whenever the log changes. This covers
      // a meal logged from the watch, and midnight, when the day starts
      // again from nothing.
      let soon = now.addingTimeInterval(30 * 60)
      let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(24 * 60 * 60))
      completion(Timeline(entries: [entry], policy: .after(min(soon, midnight.addingTimeInterval(60)))))
    }
  }

  private func entry() async -> GlanceEntry {
    do {
      return GlanceEntry(date: .now, glance: try await GlanceClient.today(), signedIn: true)
    } catch GlanceError.signedOut {
      return GlanceEntry(date: .now, glance: nil, signedIn: false)
    } catch {
      // Yesterday's figures are worse than none.
      let cached = GlanceClient.cached
      return GlanceEntry(
        date: .now,
        glance: cached?.day == GlanceClient.day() ? cached : nil,
        signedIn: true
      )
    }
  }
}

extension Glance {
  static let sample = Glance(
    day: "",
    unit: "kcal",
    target: .init(energyKj: 9200, minKj: 8800, maxKj: 9600),
    eatenKj: 4100,
    proteinG: 62,
    targetProteinG: 140,
    lastFood: .init(description: "Chicken wrap", energyKj: 2100),
    latest: nil
  )
}

struct Message: View {
  let text: String

  var body: some View {
    Text(text)
      .font(.footnote)
      .foregroundStyle(.secondary)
      .multilineTextAlignment(.center)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}

struct SmallView: View {
  let entry: GlanceEntry

  var body: some View {
    if !entry.signedIn {
      Message(text: "Open Howzit to sign in")
    } else if let glance = entry.glance {
      NestedRings(glance: glance, energy: Color("energy"), protein: Color("protein"))
    } else {
      Message(text: "Open Howzit to see today")
    }
  }
}

/// One kind's ring with its symbol, and its figure beside it.
struct Figure: View {
  let progress: Double
  let color: Color
  let symbol: String
  let figure: String
  let caption: String

  var body: some View {
    HStack(spacing: 10) {
      SymbolRing(progress: progress, color: color, symbol: symbol, width: 7)
        .frame(width: 60, height: 60)
      VStack(alignment: .leading, spacing: 0) {
        Text(figure)
          .font(.system(.title, design: .rounded, weight: .bold))
          .monospacedDigit()
          .minimumScaleFactor(0.6)
          .lineLimit(1)
        Text(caption)
          .font(.caption.weight(.medium))
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct MediumView: View {
  let entry: GlanceEntry

  var body: some View {
    if !entry.signedIn {
      Message(text: "Open Howzit to sign in")
    } else if let glance = entry.glance {
      VStack(alignment: .leading, spacing: 0) {
        HStack(spacing: 12) {
          Figure(
            progress: glance.energyProgress, color: Color("energy"), symbol: "flame.fill",
            figure: glance.energyFigure, caption: glance.energyCaption)
          if let protein = glance.proteinFigure {
            Figure(
              progress: glance.proteinProgress, color: Color("protein"), symbol: "fish.fill",
              figure: protein, caption: glance.proteinCaption)
          }
        }
        .frame(maxHeight: .infinity)
        HStack(alignment: .center, spacing: 8) {
          Text(glance.lastFood.map { "Last: \($0.description)" } ?? "")
          .font(.caption)
          .foregroundStyle(.secondary)
          .lineLimit(1)
          .frame(maxWidth: .infinity, alignment: .leading)
          Link(destination: URL(string: "howzit://coach")!) {
            Label("Tell the coach", systemImage: "mic.fill")
              .font(.caption.weight(.semibold))
              .padding(.horizontal, 10)
              .padding(.vertical, 6)
              .foregroundStyle(Color.accentColor)
              .background(Color.accentColor.opacity(0.16), in: Capsule())
          }
        }
      }
    } else {
      Message(text: "Open Howzit to see today")
    }
  }
}

struct CircularView: View {
  let entry: GlanceEntry

  var body: some View {
    if let glance = entry.glance {
      AccessoryRings(glance: glance, energy: Color("energy"), protein: Color("protein"))
    } else {
      ZStack {
        AccessoryWidgetBackground()
        Image(systemName: "fork.knife")
      }
    }
  }
}

struct RectangularView: View {
  let entry: GlanceEntry

  var body: some View {
    if let glance = entry.glance {
      AccessoryLines(glance: glance, energy: Color("energy"), protein: Color("protein"))
    } else {
      Text(entry.signedIn ? "Open Howzit" : "Sign in to Howzit")
    }
  }
}

struct GlanceView: View {
  @Environment(\.widgetFamily) private var family
  let entry: GlanceEntry

  var body: some View {
    Group {
      switch family {
      case .systemMedium: MediumView(entry: entry)
      case .accessoryCircular: CircularView(entry: entry)
      case .accessoryRectangular: RectangularView(entry: entry)
      case .accessoryInline: Text(entry.glance?.energyLine ?? "Howzit")
      default: SmallView(entry: entry)
      }
    }
    .containerBackground(for: .widget) { Color("$widgetBackground") }
    .widgetURL(URL(string: "howzit://"))
  }
}

struct TodayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "today", provider: GlanceProvider()) { entry in
      GlanceView(entry: entry)
    }
    .configurationDisplayName("Today")
    .description("What is left of today's energy and protein.")
    .supportedFamilies([
      .systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline,
    ])
  }
}

@available(iOS 18.0, *)
struct CoachControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "coach") {
      ControlWidgetButton(action: OpenCoachIntent()) {
        Label("Tell the coach", systemImage: "mic.fill")
      }
    }
    .displayName("Tell the coach")
    .description("Opens the coach, ready for what you ate.")
  }
}

@main
struct HowzitWidgets: WidgetBundle {
  var body: some Widget {
    TodayWidget()
    if #available(iOS 18.0, *) {
      CoachControl()
    }
  }
}
