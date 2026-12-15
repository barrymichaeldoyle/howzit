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

struct Ring: View {
  let progress: Double
  let color: Color
  var width: CGFloat = 8

  var body: some View {
    ZStack {
      Circle().stroke(Color("track"), lineWidth: width)
      Circle()
        .trim(from: 0, to: progress)
        .stroke(color, style: StrokeStyle(lineWidth: width, lineCap: .round))
        .rotationEffect(.degrees(-90))
    }
  }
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

struct EnergyRing: View {
  let glance: Glance
  var width: CGFloat = 10

  var body: some View {
    ZStack {
      Ring(progress: glance.energyProgress, color: Color("energy"), width: width)
      VStack(spacing: 0) {
        Text(glance.energyFigure)
          .font(.system(.title2, design: .rounded, weight: .bold))
          .monospacedDigit()
          .minimumScaleFactor(0.5)
          .lineLimit(1)
        Text(glance.energyCaption)
          .font(.caption2)
          .foregroundStyle(.secondary)
      }
      .padding(width + 4)
    }
  }
}

struct SmallView: View {
  let entry: GlanceEntry

  var body: some View {
    if !entry.signedIn {
      Message(text: "Open Howzit to sign in")
    } else if let glance = entry.glance {
      VStack(spacing: 8) {
        EnergyRing(glance: glance)
        if let protein = glance.proteinLeft {
          Text(protein == 0 ? "Protein reached" : "\(protein) g protein left")
            .font(.caption.weight(.semibold))
            .foregroundStyle(Color("protein"))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
        }
      }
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
      HStack(spacing: 16) {
        EnergyRing(glance: glance)
        VStack(alignment: .leading, spacing: 6) {
          if let protein = glance.proteinLeft {
            HStack(spacing: 8) {
              Ring(progress: glance.proteinProgress, color: Color("protein"), width: 5)
                .frame(width: 22, height: 22)
              Text(protein == 0 ? "Protein reached" : "\(protein) g protein left")
                .font(.subheadline.weight(.semibold))
            }
          }
          if let food = glance.lastFood {
            Text("Last: \(food.description)")
              .font(.caption)
              .foregroundStyle(.secondary)
              .lineLimit(2)
          }
          Spacer(minLength: 0)
          Link(destination: URL(string: "howzit://coach")!) {
            Label("Tell the coach", systemImage: "mic.fill")
              .font(.caption.weight(.semibold))
              .foregroundStyle(Color.accentColor)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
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
      Gauge(value: glance.energyProgress) {
        Text(glance.unitLabel)
      } currentValueLabel: {
        Text(glance.energyFigure)
          .minimumScaleFactor(0.5)
      }
      .gaugeStyle(.accessoryCircularCapacity)
    } else {
      Image(systemName: "fork.knife")
    }
  }
}

struct RectangularView: View {
  let entry: GlanceEntry

  var body: some View {
    if let glance = entry.glance {
      VStack(alignment: .leading, spacing: 2) {
        Text(glance.energyLine)
          .font(.headline)
          .widgetAccentable()
        if let protein = glance.proteinLeft {
          Text(protein == 0 ? "Protein reached" : "\(protein) g protein left")
            .font(.caption)
        }
        Gauge(value: glance.energyProgress) { EmptyView() }
          .gaugeStyle(.accessoryLinearCapacity)
      }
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

@main
struct HowzitWidgets: WidgetBundle {
  var body: some Widget {
    TodayWidget()
  }
}
