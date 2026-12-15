import SwiftUI
import WidgetKit

// The same figures as the phone's lock screen widgets, for the watch face.
// The watch app keeps the key in the watch's own app group.

struct GlanceEntry: TimelineEntry {
  let date: Date
  let glance: Glance?
}

struct GlanceProvider: TimelineProvider {
  func placeholder(in context: Context) -> GlanceEntry {
    GlanceEntry(
      date: .now,
      glance: Glance(
        day: "", unit: "kcal",
        target: .init(energyKj: 9200, minKj: 8800, maxKj: 9600),
        eatenKj: 4100, proteinG: 62, targetProteinG: 140, lastFood: nil, latest: nil
      )
    )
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
      let soon = now.addingTimeInterval(30 * 60)
      let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(24 * 60 * 60))
      completion(Timeline(entries: [entry], policy: .after(min(soon, midnight.addingTimeInterval(60)))))
    }
  }

  private func entry() async -> GlanceEntry {
    if let glance = try? await GlanceClient.today() {
      return GlanceEntry(date: .now, glance: glance)
    }
    let cached = GlanceClient.cached
    return GlanceEntry(date: .now, glance: cached?.day == GlanceClient.day() ? cached : nil)
  }
}

struct ComplicationView: View {
  @Environment(\.widgetFamily) private var family
  let entry: GlanceEntry

  var body: some View {
    Group {
      if let glance = entry.glance {
        switch family {
        case .accessoryRectangular:
          AccessoryLines(glance: glance, energy: Color("energy"), protein: Color("protein"))
        case .accessoryInline:
          Text(glance.energyLine)
        case .accessoryCorner:
          Image(systemName: "flame.fill")
            .font(.title3)
            .widgetAccentable()
            .widgetLabel {
              Gauge(value: glance.energyProgress) {
                EmptyView()
              } currentValueLabel: {
                EmptyView()
              } minimumValueLabel: {
                Text("")
              } maximumValueLabel: {
                Text(glance.energyFigure)
              }
              .tint(Color("energy"))
            }
        default:
          AccessoryRings(glance: glance, energy: Color("energy"), protein: Color("protein"))
        }
      } else {
        Image(systemName: "fork.knife")
      }
    }
    .containerBackground(for: .widget) { Color.clear }
  }
}

@main
struct HowzitComplication: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "today", provider: GlanceProvider()) { entry in
      ComplicationView(entry: entry)
    }
    .configurationDisplayName("Today")
    .description("What is left of today's energy.")
    .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline, .accessoryCorner])
  }
}
