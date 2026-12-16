import SwiftUI
import WatchConnectivity
import WidgetKit

/// Receives the key from the phone. A watch cannot read the phone's app
/// group, so the phone sends it over WatchConnectivity and it is kept in
/// the watch's own group, where the complications read it too.
final class PhoneLink: NSObject, ObservableObject, WCSessionDelegate {
  static let shared = PhoneLink()
  private var catchingUp: Task<Void, Never>?
  @Published var signedIn = GlanceClient.key != nil

  /// Started as the app launches, not when a view appears, so a nudge from
  /// the phone is delivered when watchOS wakes the app in the background.
  override init() {
    super.init()
    start()
  }

  func start() {
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  private func take(_ context: [String: Any]) {
    guard let key = context["key"] as? String, let url = context["url"] as? String else {
      return
    }
    GlanceClient.save(key: key, url: url)
    WidgetCenter.shared.reloadAllTimelines()
    DispatchQueue.main.async { self.signedIn = !key.isEmpty }
  }

  func session(
    _ session: WCSession,
    activationDidCompleteWith activationState: WCSessionActivationState,
    error: Error?
  ) {
    guard activationState == .activated else { return }
    if !session.receivedApplicationContext.isEmpty {
      take(session.receivedApplicationContext)
    } else if GlanceClient.key == nil, session.isReachable {
      session.sendMessage(["want": "key"], replyHandler: take, errorHandler: nil)
    }
  }

  func session(_ session: WCSession, didReceiveApplicationContext context: [String: Any]) {
    take(context)
  }

  // The phone saw the figures change. Fetch them here first so the cache
  // the complications fall back on is fresh, then reload them.
  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any]) {
    guard userInfo["reload"] != nil else { return }
    catchingUp = Task {
      _ = try? await GlanceClient.today()
      WidgetCenter.shared.reloadAllTimelines()
    }
  }

  /// Keeps a background wake alive until the phone's transfers have landed.
  func drain() async {
    for _ in 0..<20 where WCSession.default.hasContentPending {
      try? await Task.sleep(for: .milliseconds(250))
    }
    await catchingUp?.value
  }
}

@main
struct HowzitWatchApp: App {
  @StateObject private var link = PhoneLink.shared

  init() {
    // StateObject is created lazily; make sure the session starts at launch.
    _ = PhoneLink.shared
  }

  var body: some Scene {
    WindowGroup {
      NavigationStack {
        if link.signedIn {
          TodayView()
        } else {
          VStack(spacing: 8) {
            Image(systemName: "iphone")
              .font(.title2)
              .foregroundStyle(Color.accentColor)
            Text("Open Howzit on your iPhone to connect your watch.")
              .multilineTextAlignment(.center)
          }
          .padding()
        }
      }
    }
    .backgroundTask(.watchConnectivity) {
      await link.drain()
    }
  }
}
