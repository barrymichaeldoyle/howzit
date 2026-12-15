#if os(iOS)
  import AppIntents
  import Foundation

  /// Opens the coach. Used by the Control Centre and lock screen button, and
  /// compiled into the app as well, which is where an intent that opens the
  /// app has to be found.
  @available(iOS 18.0, *)
  struct OpenCoachIntent: AppIntent {
    static let title: LocalizedStringResource = "Tell the coach"
    static let description = IntentDescription("Opens Howzit's coach.")
    static let openAppWhenRun = true

    func perform() async throws -> some IntentResult & OpensIntent {
      .result(opensIntent: OpenURLIntent(URL(string: "howzit://coach")!))
    }
  }
#endif
