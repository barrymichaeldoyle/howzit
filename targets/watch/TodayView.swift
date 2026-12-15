import SwiftUI
import WidgetKit

struct Ring: View {
  let progress: Double
  let color: Color
  var width: CGFloat = 10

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

/// Today at a glance, and a way to tell the coach what you ate.
struct TodayView: View {
  @Environment(\.scenePhase) private var scenePhase
  @State private var glance = GlanceClient.cached
  @State private var problem: String?
  @State private var sending = false
  // When a message went from here, so the reply to it can be shown.
  @State private var sentAt: Date?

  var body: some View {
    ScrollView {
      VStack(spacing: 12) {
        if let glance, glance.day == GlanceClient.day() {
          figures(glance)
        } else if problem == nil {
          ProgressView()
        }

        TextFieldLink(prompt: Text("What did you eat?")) {
          Label("Tell the coach", systemImage: "mic.fill")
            .frame(maxWidth: .infinity)
        } onSubmit: { text in
          Task { await send(text) }
        }
        .buttonStyle(.borderedProminent)
        .disabled(sending)

        if let problem {
          Text(problem)
            .font(.footnote)
            .foregroundStyle(.secondary)
            .multilineTextAlignment(.center)
        }

        reply
      }
      .padding(.horizontal, 4)
    }
    .navigationTitle("Today")
    .task { await refresh() }
    .onChange(of: scenePhase) { _, phase in
      if phase == .active {
        Task { await refresh() }
      }
    }
  }

  private func figures(_ glance: Glance) -> some View {
    VStack(spacing: 8) {
      ZStack {
        Ring(progress: glance.energyProgress, color: Color("energy"))
        VStack(spacing: 0) {
          Text(glance.energyFigure)
            .font(.system(.title, design: .rounded, weight: .bold))
            .monospacedDigit()
            .minimumScaleFactor(0.5)
            .lineLimit(1)
          Text(glance.energyCaption)
            .font(.footnote)
            .foregroundStyle(.secondary)
        }
        .padding(16)
      }
      .frame(width: 120, height: 120)

      if let protein = glance.proteinLeft {
        Text(protein == 0 ? "Protein reached" : "\(protein) g protein left")
          .font(.headline)
          .foregroundStyle(Color("protein"))
      }
      if let food = glance.lastFood {
        Text("Last: \(food.description)")
          .font(.footnote)
          .foregroundStyle(.secondary)
          .multilineTextAlignment(.center)
          .lineLimit(2)
      }
    }
  }

  @ViewBuilder private var reply: some View {
    if let sentAt, let latest = glance?.latest,
      latest.at / 1000 >= sentAt.timeIntervalSince1970 - 5
    {
      if latest.role == "assistant", latest.status == "done" {
        Text(latest.text)
          .font(.body)
          .frame(maxWidth: .infinity, alignment: .leading)
      } else if latest.status == "error" {
        Text("The coach could not reply. Try again from your phone.")
          .font(.footnote)
          .foregroundStyle(.secondary)
      } else {
        HStack(spacing: 6) {
          ProgressView().frame(width: 20)
          Text("The coach is replying")
            .font(.footnote)
            .foregroundStyle(.secondary)
        }
      }
    }
  }

  private func refresh() async {
    do {
      glance = try await GlanceClient.today()
      problem = nil
    } catch GlanceError.signedOut {
      problem = "Open Howzit on your iPhone to sign in again."
    } catch {
      problem = glance == nil ? "Could not reach Howzit. Check your connection." : nil
    }
  }

  private func send(_ text: String) async {
    let words = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !words.isEmpty else { return }
    sending = true
    defer { sending = false }
    do {
      let now = Date.now
      try await GlanceClient.say(words, at: now)
      sentAt = now
      problem = nil
      await follow()
    } catch GlanceError.refused(let reason) {
      problem = reason
    } catch GlanceError.signedOut {
      problem = "Open Howzit on your iPhone to sign in again."
    } catch {
      problem = "That did not send. Check your connection and try again."
    }
  }

  /// Reads today again until the coach's reply lands, for up to two minutes.
  private func follow() async {
    for _ in 0..<40 {
      try? await Task.sleep(for: .seconds(3))
      await refresh()
      if let latest = glance?.latest, latest.role == "assistant", latest.status != "pending" {
        break
      }
    }
    WidgetCenter.shared.reloadAllTimelines()
  }
}
