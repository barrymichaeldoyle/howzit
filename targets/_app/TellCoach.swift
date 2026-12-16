import AppIntents
import Foundation

/// Sends a message to the coach without opening the app, through the same
/// route the watch uses. The reply arrives as a notification. Lives in the
/// app alone: Siri reads App Shortcuts from the app's bundle, and the shared
/// folder would put a second copy in the widget extension.
@available(iOS 17.0, *)
struct TellCoachIntent: AppIntent {
  static let title: LocalizedStringResource = "Tell the coach"
  static let description = IntentDescription(
    "Sends Howzit's coach a message, such as what you ate. The reply arrives as a notification."
  )
  static let openAppWhenRun = false

  @Parameter(title: "Message", requestValueDialog: "What did you have?")
  var message: String

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let words = message.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !words.isEmpty else {
      return .result(dialog: "There was nothing to send.")
    }
    do {
      try await GlanceClient.say(words)
    } catch GlanceError.signedOut {
      throw TellCoachError("Open Howzit and sign in first.")
    } catch GlanceError.refused(let reason) {
      throw TellCoachError(LocalizedStringResource(stringLiteral: reason))
    } catch {
      throw TellCoachError("That did not send. Check your connection and try again.")
    }
    return .result(dialog: "Sent. The coach will reply in Howzit.")
  }
}

@available(iOS 17.0, *)
struct TellCoachError: Error, CustomLocalizedStringResourceConvertible {
  let localizedStringResource: LocalizedStringResource
  init(_ text: LocalizedStringResource) { localizedStringResource = text }
}

@available(iOS 17.0, *)
struct HowzitShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: TellCoachIntent(),
      phrases: [
        "Tell \(.applicationName)",
        "Log food in \(.applicationName)",
        "Tell \(.applicationName) what I ate",
      ],
      shortTitle: "Tell the coach",
      systemImageName: "mic.fill"
    )
  }
}
