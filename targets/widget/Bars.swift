import SwiftUI
import WidgetKit

// The Today screen's bars, small enough for the Home Screen. Colours are
// passed in so the views render outside the widget too.

struct Palette {
  let energy: Color
  let protein: Color
  let planned: Color
}

/// How one kind stands, worded the way the Today screen words it.
struct Standing {
  let figure: String
  let words: String
  let good: Bool
}

extension Glance {
  var energyStanding: Standing {
    switch energy {
    case .left(let value):
      return Standing(figure: plain(value), words: "\(unitLabel) left", good: false)
    case .onTarget:
      return Standing(figure: "On target", words: "", good: true)
    case .over(let value):
      return Standing(figure: plain(value), words: "\(unitLabel) above", good: false)
    case nil:
      return Standing(figure: plain(amount(eatenKj)), words: "\(unitLabel) eaten", good: false)
    }
  }

  /// Nil when there is no protein target.
  var proteinStanding: Standing? {
    guard let left = proteinLeft else { return nil }
    return left == 0
      ? Standing(figure: "Target met", words: "", good: true)
      : Standing(figure: plain(left), words: "g to go", good: false)
  }

  var plannedEnergy: Double { planned?.energyKj ?? 0 }
  var plannedProtein: Double { planned?.proteinG ?? 0 }
}

/// Eaten in the kind's colour, planned after it in violet, and a line at
/// the target. Anything past the line reads as above it.
struct TargetBar: View {
  @Environment(\.widgetRenderingMode) private var mode
  let eaten: Double
  let planned: Double
  let target: Double
  let color: Color
  let sweep: Sweep
  let plannedColor: Color
  // The range that counts as on target, shaded so a fill just past the
  // line still reads as fine. Energy only.
  var band: ClosedRange<Double>? = nil
  var height: CGFloat = 8

  var body: some View {
    GeometryReader { space in
      let scale = max(target, band?.upperBound ?? 0, eaten + planned) * 1.04
      let width = space.size.width
      let eatenWidth = scale > 0 ? width * eaten / scale : 0
      let reachWidth = scale > 0 ? width * (eaten + planned) / scale : 0
      let mark = scale > 0 ? width * target / scale : width
      ZStack(alignment: .leading) {
        Capsule().fill(color.opacity(0.2))
        if let band, scale > 0 {
          RoundedRectangle(cornerRadius: 2)
            .fill(color.opacity(0.4))
            .frame(width: width * (band.upperBound - band.lowerBound) / scale)
            .offset(x: width * band.lowerBound / scale)
        }
        if planned > 0 {
          // A tinted Home Screen draws every colour in one tint, so what is
          // planned shows at half strength there instead of in violet.
          Capsule()
            .fill(mode == .fullColor ? plannedColor : color.opacity(0.55))
            .frame(width: max(reachWidth, height))
        }
        if eaten > 0 {
          Capsule()
            .fill(
              LinearGradient(
                colors: [sweep.from, sweep.to], startPoint: .leading, endPoint: .trailing)
            )
            .frame(width: max(eatenWidth, height))
        }
        RoundedRectangle(cornerRadius: 1)
          .fill(.primary)
          .frame(width: 2, height: height * 2)
          .offset(x: min(mark, width - 2))
      }
      .frame(height: height)
      .frame(maxHeight: .infinity)
    }
    .frame(height: height * 2)
  }
}

/// The figure for one kind: big and in its colour, with quiet words after.
struct StandingFigure: View {
  let standing: Standing
  let color: Color
  var size: CGFloat = 34

  var body: some View {
    // An unseen figure at full size, so "On target" takes the same height
    // and baseline as a number and the bars beside it line up.
    HStack(alignment: .firstTextBaseline, spacing: 0) {
      Text("0")
        .font(.system(size: size, weight: .bold, design: .rounded))
        .hidden()
        .frame(width: 0)
      HStack(alignment: .firstTextBaseline, spacing: 4) {
        if standing.good {
          Image(systemName: "checkmark")
            .font(.system(size: size * 0.5, weight: .bold))
            .foregroundStyle(color)
        }
        Text(standing.figure)
          .font(.system(size: standing.good ? size * 0.6 : size, weight: .bold, design: .rounded))
          .monospacedDigit()
          .foregroundStyle(color)
          .minimumScaleFactor(0.6)
          .lineLimit(1)
        if !standing.words.isEmpty {
          Text(standing.words)
            .font(.system(size: 13, weight: .medium))
            .foregroundStyle(.secondary)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
        }
      }
    }
  }
}

/// One kind: a label, its figure and its bar.
struct KindRow: View {
  let label: String
  let symbol: String
  let standing: Standing
  let eaten: Double
  let planned: Double
  let target: Double?
  var band: ClosedRange<Double>? = nil
  let color: Color
  let sweep: Sweep
  let plannedColor: Color
  var size: CGFloat = 34

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(spacing: 4) {
        Image(systemName: symbol).foregroundStyle(color)
        Text(label)
      }
      .font(.system(size: 13, weight: .semibold))
      // The fish is taller than the flame, so a fixed height keeps the two
      // columns level.
      .frame(height: 16)
      StandingFigure(standing: standing, color: color, size: size)
      if let target {
        TargetBar(
          eaten: eaten, planned: planned, target: target, color: color,
          sweep: sweep, plannedColor: plannedColor, band: band, height: size > 28 ? 8 : 6)
      }
    }
  }
}

extension Glance {
  func energyRow(_ palette: Palette, size: CGFloat) -> KindRow {
    KindRow(
      label: "Energy", symbol: "flame.fill", standing: energyStanding,
      eaten: eatenKj, planned: plannedEnergy, target: target?.energyKj,
      band: target.map { $0.minKj...$0.maxKj },
      color: palette.energy, sweep: .energy, plannedColor: palette.planned, size: size)
  }

  func proteinRow(_ palette: Palette, size: CGFloat) -> KindRow? {
    guard let standing = proteinStanding, let targetProteinG else { return nil }
    return KindRow(
      label: "Protein", symbol: "fish.fill", standing: standing,
      eaten: proteinG, planned: plannedProtein, target: targetProteinG,
      color: palette.protein, sweep: .protein, plannedColor: palette.planned, size: size)
  }
}

struct SmallBars: View {
  let glance: Glance
  let palette: Palette

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      glance.energyRow(palette, size: 34).widgetAccentable()
      Spacer(minLength: 6)
      glance.proteinRow(palette, size: 22)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }
}

struct MediumBars: View {
  let glance: Glance
  let palette: Palette
  // Off only for rendering outside a widget, where a link draws as a blank.
  var linked = true

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .top, spacing: 18) {
        glance.energyRow(palette, size: 38).widgetAccentable()
        glance.proteinRow(palette, size: 38)
      }
      Spacer(minLength: 6)
      HStack(alignment: .center, spacing: 8) {
        Group {
          // The amount on one line and what it is for on the next, so a
          // long meal name never pushes the number out of sight.
          if let line = glance.plannedAmount, let title = glance.planned?.title {
            VStack(alignment: .leading, spacing: 1) {
              Text(line).foregroundStyle(palette.planned)
              Text("for \(title)").foregroundStyle(.secondary)
            }
            .lineLimit(1)
          } else if let food = glance.lastFood {
            // Laid out like the plan: the name on top, cut short if it must,
            // and the figure under it where it is always seen.
            VStack(alignment: .leading, spacing: 1) {
              Text(food.description)
              Text("Last eaten, \(glance.plain(glance.amount(food.energyKj))) \(glance.unitLabel)")
                .foregroundStyle(.secondary)
            }
            .lineLimit(1)
          } else {
            Text("Nothing logged yet").foregroundStyle(.secondary)
          }
        }
        .font(.system(size: 13, weight: .medium))
        .frame(maxWidth: .infinity, alignment: .leading)
        if linked {
          Link(destination: URL(string: "howzit://coach")!) { coach }
        } else {
          coach
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  @Environment(\.widgetRenderingMode) private var mode

  // On a tinted or clear Home Screen the fill and the words would take the
  // same tint and the words would vanish, so the button turns to a wash.
  private var coach: some View {
    Label("Tell the coach", systemImage: "mic.fill")
      .font(.system(size: 13, weight: .semibold))
      .padding(.horizontal, 12)
      .padding(.vertical, 7)
      .foregroundStyle(mode == .fullColor ? Color.white : Color.primary)
      .background(
        mode == .fullColor ? AnyShapeStyle(palette.energy) : AnyShapeStyle(.primary.opacity(0.18)),
        in: Capsule())
  }

}
