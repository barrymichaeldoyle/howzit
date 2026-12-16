import SwiftUI
import WidgetKit

// The lock screen and watch face versions of the rings. Those faces draw
// in one tint, so each kind is told apart by its symbol and by position,
// and the energy ring carries the accent when the face is tinted.

/// Energy outside, protein inside, the energy figure in the middle.
struct AccessoryRings: View {
  let glance: Glance
  let energy: Color
  let protein: Color

  var body: some View {
    GeometryReader { space in
      let side = min(space.size.width, space.size.height)
      let width = max(3, side * 0.065)
      ZStack {
        AccessoryWidgetBackground()
        ProgressRing(
          progress: glance.energyProgress, color: energy, width: width,
          reach: glance.energyReach
        )
        .widgetAccentable()
          .padding(side * 0.03)
        if glance.targetProteinG != nil {
          ProgressRing(
            progress: glance.proteinProgress, color: protein, width: width,
            reach: glance.proteinReach
          )
          .padding(side * 0.03 + width + 2)
        }
        Text(glance.energyFigure)
          .font(.system(size: side * 0.2, weight: .bold, design: .rounded))
          .monospacedDigit()
          .minimumScaleFactor(0.5)
          .lineLimit(1)
          .padding(.horizontal, side * 0.03 + width * 2 + 4)
      }
      .frame(width: side, height: side)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }
}

/// A line per kind: its symbol, what is left, and a bar.
struct AccessoryLines: View {
  let glance: Glance
  let energy: Color
  let protein: Color

  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      line(
        symbol: "flame.fill", text: glance.energyLine, progress: glance.energyProgress,
        reach: glance.energyReach, color: energy
      )
      .widgetAccentable()
      if let left = glance.proteinLine {
        line(
          symbol: "fish.fill", text: left, progress: glance.proteinProgress,
          reach: glance.proteinReach, color: protein
        )
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func line(
    symbol: String, text: String, progress: Double, reach: Double, color: Color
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
      Bar(progress: progress, reach: reach, color: color)
    }
  }
}

/// A thin bar, tracked in a wash of its own colour like the rings, with
/// what is planned at half strength past what is eaten.
struct Bar: View {
  let progress: Double
  var reach: Double = 0
  let color: Color

  var body: some View {
    GeometryReader { space in
      ZStack(alignment: .leading) {
        Capsule().fill(color.opacity(0.25))
        if reach > progress {
          Capsule()
            .fill(color.opacity(0.55))
            .frame(width: max(space.size.height, space.size.width * min(reach, 1)))
        }
        Capsule()
          .fill(color)
          .frame(width: max(space.size.height, space.size.width * min(max(progress, 0), 1)))
      }
    }
    .frame(height: 5)
  }
}
