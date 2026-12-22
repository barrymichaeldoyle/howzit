import SwiftUI
import WidgetKit

// The lock screen and watch face versions of the rings. Tinted faces draw
// in one tint, so each kind is told apart by its symbol and by position,
// the energy ring carries the accent, and what is planned shows at half
// strength. Full-colour watch faces show what is planned in violet.

/// The planned colour on a full-colour face, nil where the face tints.
private func plannedTint(_ mode: WidgetRenderingMode, _ planned: Color) -> Color? {
  mode == .fullColor ? planned : nil
}

/// Energy outside and protein inside, drawn thick and close like the
/// Activity rings, with nothing in the middle. The rings are the figure.
struct AccessoryRings: View {
  @Environment(\.widgetRenderingMode) private var mode
  let glance: Glance
  let planned: Color

  var body: some View {
    GeometryReader { space in
      let side = min(space.size.width, space.size.height)
      let width = side * 0.17
      let gap = side * 0.025
      ZStack {
        ProgressRing(
          progress: glance.energyProgress, sweep: .energy, width: width,
          reach: glance.energyReach, reachColor: plannedTint(mode, planned)
        )
        .widgetAccentable()
        if glance.targetProteinG != nil {
          ProgressRing(
            progress: glance.proteinProgress, sweep: .protein, width: width,
            reach: glance.proteinReach, reachColor: plannedTint(mode, planned)
          )
          .padding(width + gap)
        }
      }
      .frame(width: side, height: side)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
    .accessibilityElement()
    .accessibilityLabel(
      [glance.energyLine, glance.proteinLine].compactMap { $0 }.joined(separator: ", "))
  }
}

/// A line per kind: its symbol, what is left, and a bar.
struct AccessoryLines: View {
  @Environment(\.widgetRenderingMode) private var mode
  let glance: Glance
  let planned: Color

  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      line(
        symbol: "flame.fill", text: glance.energyLine, progress: glance.energyProgress,
        reach: glance.energyReach, sweep: .energy
      )
      .widgetAccentable()
      if let left = glance.proteinLine {
        line(
          symbol: "fish.fill", text: left, progress: glance.proteinProgress,
          reach: glance.proteinReach, sweep: .protein
        )
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func line(
    symbol: String, text: String, progress: Double, reach: Double, sweep: Sweep
  ) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Label {
        Text(text)
          .font(.system(.subheadline, design: .rounded, weight: .semibold))
          .lineLimit(1)
          .minimumScaleFactor(0.8)
      } icon: {
        Image(systemName: symbol)
          .font(.caption2)
          .frame(width: 14)
      }
      Bar(
        progress: progress, reach: reach, sweep: sweep,
        reachColor: plannedTint(mode, planned)
      )
    }
  }
}

/// A thin bar, tracked in a wash of its own colour like the rings, with
/// what is planned at half strength past what is eaten.
struct Bar: View {
  let progress: Double
  var reach: Double = 0
  let sweep: Sweep
  var reachColor: Color? = nil

  var body: some View {
    GeometryReader { space in
      ZStack(alignment: .leading) {
        Capsule().fill(sweep.flat.opacity(0.3))
        if reach > progress {
          Capsule()
            .fill(reachColor ?? sweep.flat.opacity(0.55))
            .frame(width: max(space.size.height, space.size.width * min(reach, 1)))
        }
        Capsule()
          .fill(LinearGradient(colors: [sweep.from, sweep.to], startPoint: .leading, endPoint: .trailing))
          .frame(width: max(space.size.height, space.size.width * min(max(progress, 0), 1)))
      }
    }
    .frame(height: 5)
  }
}
