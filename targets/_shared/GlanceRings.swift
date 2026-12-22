import SwiftUI

// The rings from the Today screen, for the widgets and the watch. Colours
// are passed in because each target keeps its own asset catalogue.

/// The two ends a ring or bar sweeps between, from its start to its tip.
/// Tracks and symbols keep the flat colour: a wash of the paler tip turns
/// brown and olive on black.
struct Sweep {
  let flat: Color
  let from: Color
  let to: Color

  static var energy: Sweep { Sweep(flat: Color("energy"), from: Color("energyFrom"), to: Color("energyTo")) }
  static var protein: Sweep { Sweep(flat: Color("protein"), from: Color("proteinFrom"), to: Color("proteinTo")) }
}

/// One ring. The track is a dim wash of the ring's own colour, as in the
/// app, so a ring reads as its kind even when nothing is filled.
/// A planned stretch can run on past the filled part, in its own colour
/// or, on faces drawn in one tint, a half-strength wash of the ring's.
struct ProgressRing: View {
  let progress: Double
  let sweep: Sweep
  var width: CGFloat = 8
  var reach: Double = 0
  var reachColor: Color? = nil

  var body: some View {
    ZStack {
      Circle().stroke(sweep.flat.opacity(0.3), lineWidth: width)
      if reach > progress {
        Circle()
          .trim(from: 0, to: reach)
          .stroke(
            reachColor ?? sweep.flat.opacity(0.5),
            style: StrokeStyle(lineWidth: width, lineCap: .round)
          )
          .rotationEffect(.degrees(-90))
      }
      arc(sweep.from)
      // The bright end comes in over the first quarter, so a ring that has
      // barely started is not already the colour of a full one.
      ZStack {
        arc(gradient)
        tip
      }
      .compositingGroup()
      .opacity(min(filled * 4, 1))
    }
    .padding(width / 2)
  }

  private func arc(_ style: some ShapeStyle) -> some View {
    Circle()
      .trim(from: 0, to: filled)
      .stroke(style, style: StrokeStyle(lineWidth: width, lineCap: .round))
      .rotationEffect(.degrees(-90))
  }

  private var filled: Double { min(max(progress, 0.001), 1) }

  // The stops go all the way round. Past the tip, the first half of what is
  // left keeps the tip's colour and the second half the start's, so each
  // round cap matches the end it sits on.
  private var gradient: AngularGradient {
    let turn = (filled + 1) / 2
    return AngularGradient(
      stops: [
        .init(color: sweep.from, location: 0),
        .init(color: sweep.to, location: filled),
        .init(color: sweep.to, location: turn),
        .init(color: sweep.from, location: turn),
        .init(color: sweep.from, location: 1),
      ],
      center: .center, startAngle: .zero, endAngle: .degrees(360))
  }

  // Drawn again over the end of the arc, so that on a full ring the tip
  // sits on top of the start and does not take its colour.
  private var tip: some View {
    GeometryReader { space in
      Circle()
        .fill(sweep.to)
        .frame(width: width, height: width)
        .position(x: space.size.width / 2, y: 0)
        .rotationEffect(.degrees(filled * 360))
    }
  }
}

/// Energy outside and protein inside, with one figure in the middle.
/// Meals planned for later today run on past each ring's fill.
struct NestedRings: View {
  let glance: Glance
  var planned: Color? = nil
  var width: CGFloat = 10
  var figure: Font = .system(.title2, design: .rounded, weight: .bold)

  var body: some View {
    ZStack {
      ProgressRing(
        progress: glance.energyProgress, sweep: .energy, width: width,
        reach: glance.energyReach, reachColor: planned
      )
      if glance.targetProteinG != nil {
        ProgressRing(
          progress: glance.proteinProgress, sweep: .protein, width: width,
          reach: glance.proteinReach, reachColor: planned
        )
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
