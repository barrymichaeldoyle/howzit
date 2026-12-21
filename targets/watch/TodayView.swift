import SwiftUI
import WidgetKit

/// Today at a glance, a way to tell the coach what you ate, and the way
/// into today's gym session when there is one.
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
        GymLink()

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
        .tint(Color.accentColor)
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
    VStack(spacing: 6) {
      NestedRings(
        glance: glance, energy: Color("energy"), protein: Color("protein"),
        planned: Color("planned"), width: 11,
        figure: .system(.title2, design: .rounded, weight: .bold)
      )
      .frame(width: 132, height: 132)

      if let protein = glance.proteinLine {
        Label(protein, systemImage: "fish.fill")
          .font(.footnote.weight(.semibold))
          .foregroundStyle(Color("protein"))
      }
      if let amount = glance.plannedAmount, let title = glance.planned?.title {
        Text("\(title) · \(amount)")
          .font(.footnote.weight(.semibold))
          .foregroundStyle(Color("planned"))
          .multilineTextAlignment(.center)
          .lineLimit(2)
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
          Text(latest.activity ?? "The coach is thinking")
            .font(.footnote)
            .foregroundStyle(.secondary)
        }
      }
    }
  }

  private func refresh() async {
    // Alongside the figures, so a slow one does not hold up the other.
    Task { await GymStore.shared.refresh() }
    do {
      let fresh = try await GlanceClient.today()
      // The complications may still show older figures, so catch them up.
      if fresh.eatenKj != glance?.eatenKj || fresh.proteinG != glance?.proteinG
        || fresh.day != glance?.day
      {
        WidgetCenter.shared.reloadAllTimelines()
      }
      glance = fresh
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
