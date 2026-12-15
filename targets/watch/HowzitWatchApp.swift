import SwiftUI
import WatchConnectivity
import WidgetKit

/// Receives the key from the phone. A watch cannot read the phone's app
/// group, so the phone sends it over WatchConnectivity and it is kept in
/// the watch's own group, where the complications read it too.
final class PhoneLink: NSObject, ObservableObject, WCSessionDelegate {
  @Published var signedIn = GlanceClient.key != nil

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
}

@main
struct HowzitWatchApp: App {
  @StateObject private var link = PhoneLink()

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
      .onAppear { link.start() }
    }
  }
}
