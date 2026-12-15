import SwiftUI

// The rings from the Today screen, for the widgets and the watch. Colours
// are passed in because each target keeps its own asset catalogue.

/// One ring. The track is a dim wash of the ring's own colour, as in the
/// app, so a ring reads as its kind even when nothing is filled.
struct ProgressRing: View {
  let progress: Double
  let color: Color
  var width: CGFloat = 8

  var body: some View {
    ZStack {
      Circle().stroke(color.opacity(0.22), lineWidth: width)
      Circle()
        .trim(from: 0, to: max(progress, 0.001))
        .stroke(color, style: StrokeStyle(lineWidth: width, lineCap: .round))
        .rotationEffect(.degrees(-90))
    }
    .padding(width / 2)
  }
}

/// Energy outside and protein inside, with one figure in the middle.
struct NestedRings: View {
  let glance: Glance
  let energy: Color
  let protein: Color
  var width: CGFloat = 10
  var figure: Font = .system(.title2, design: .rounded, weight: .bold)

  var body: some View {
    ZStack {
      ProgressRing(progress: glance.energyProgress, color: energy, width: width)
      if glance.targetProteinG != nil {
        ProgressRing(progress: glance.proteinProgress, color: protein, width: width)
          .padding(width + 3)
      }
      VStack(spacing: 0) {
        Text(glance.energyFigure)
          .font(figure)
          .monospacedDigit()
          .minimumScaleFactor(0.5)
          .lineLimit(1)
        Text(glance.energyCaption)
          .font(.caption2.weight(.medium))
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
      .padding(width * 2 + 8)
    }
  }
}

/// A ring with its symbol inside, the way Today draws energy and protein.
struct SymbolRing: View {
  let progress: Double
  let color: Color
  let symbol: String
  var width: CGFloat = 7

  var body: some View {
    GeometryReader { space in
      ZStack {
        ProgressRing(progress: progress, color: color, width: width)
        Image(systemName: symbol)
          .font(.system(size: min(space.size.width, space.size.height) * 0.34, weight: .semibold))
          .foregroundStyle(color)
      }
    }
  }
}

extension Glance {
  /// Grams of protein left, or a tick once the target is met.
  var proteinFigure: String? {
    guard let left = proteinLeft else { return nil }
    return left == 0 ? "✓" : left.formatted(.number.grouping(.never))
  }

  var proteinCaption: String {
    proteinLeft == 0 ? "protein met" : "g protein left"
  }

  /// One line for small spaces: "84 g protein left".
  var proteinLine: String? {
    guard let left = proteinLeft else { return nil }
    return left == 0 ? "Protein reached" : "\(left) g protein left"
  }

  /// What the energy ring counts towards, in the person's unit.
  var targetLine: String? {
    guard let target else { return nil }
    return "of \(amount(target.energyKj).formatted(.number.grouping(.never))) \(unitLabel)"
  }
}
