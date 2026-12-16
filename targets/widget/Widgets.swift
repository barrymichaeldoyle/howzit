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
      await GlanceClient.syncWidgetPush()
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
    latest: nil,
    planned: .init(energyKj: 2929, proteinG: 30, title: "Dinner")
  )
}

let palette = Palette(energy: Color("energy"), protein: Color("protein"), planned: Color("planned"))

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
      SmallBars(glance: glance, palette: palette)
    } else {
      Message(text: "Open Howzit to see today")
    }
  }
}

struct MediumView: View {
  let entry: GlanceEntry

  var body: some View {
    if !entry.signedIn {
      Message(text: "Open Howzit to sign in")
    } else if let glance = entry.glance {
      MediumBars(glance: glance, palette: palette)
    } else {
      Message(text: "Open Howzit to see today")
    }
  }
}

struct CircularView: View {
  let entry: GlanceEntry

  var body: some View {
    if let glance = entry.glance {
      AccessoryRings(
        glance: glance, energy: Color("energy"), protein: Color("protein"),
        planned: Color("planned"))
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
      AccessoryLines(
        glance: glance, energy: Color("energy"), protein: Color("protein"),
        planned: Color("planned"))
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

private let todayFamilies: [WidgetFamily] = [
  .systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline,
]

private func today(kind: String, families: [WidgetFamily]) -> some WidgetConfiguration {
  StaticConfiguration(kind: kind, provider: GlanceProvider()) { entry in
    GlanceView(entry: entry)
  }
  .configurationDisplayName("Today")
  .description("What is left of today's energy and protein.")
  .supportedFamilies(families)
}

// A widget bundle cannot choose between two widgets by OS version, only
// add one. So before iOS 26 this is the widget, and from 26 it steps
// aside, hidden under another kind, for the one that takes pushes.
struct TodayWidget: Widget {
  var body: some WidgetConfiguration {
    today(
      kind: WidgetPushes.available ? "today.unpushed" : "today",
      families: WidgetPushes.available ? [] : todayFamilies
    )
  }
}

@available(iOS 26.0, *)
struct PushedTodayWidget: Widget {
  var body: some WidgetConfiguration {
    today(kind: "today", families: todayFamilies)
      .pushHandler(GlancePushHandler.self)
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
    if #available(iOS 26.0, *) {
      PushedTodayWidget()
    }
    if #available(iOS 18.0, *) {
      CoachControl()
    }
  }
}
