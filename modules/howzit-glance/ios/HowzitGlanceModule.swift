import ExpoModulesCore
import WatchConnectivity
import WidgetKit

// Shared with the widget extension. The watch has its own copy, filled in
// over WatchConnectivity, since a watch cannot read the phone's group.
let appGroup = "group.health.howzit.app"

/// Holds the session open so the watch can be sent the key at any time.
final class WatchLink: NSObject, WCSessionDelegate {
  static let shared = WatchLink()
  private var pending: [String: Any]?

  func start() {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    if session.delegate == nil {
      session.delegate = self
    }
    if session.activationState != .activated {
      session.activate()
    }
  }

  func send(_ context: [String: Any]) {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    guard session.activationState == .activated else {
      pending = context
      start()
      return
    }
    guard session.isPaired, session.isWatchAppInstalled else { return }
    try? session.updateApplicationContext(context)
  }

  /// Tells the watch the figures changed so its complications reload now
  /// rather than at their next scheduled refresh. A complication transfer
  /// wakes the watch app in the background, but only while a Howzit
  /// complication is on the active face, and watchOS allows about 50 a day.
  func nudge() {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    guard session.activationState == .activated, session.isPaired,
      session.isWatchAppInstalled
    else { return }
    // Only the newest nudge matters, so drop any still queued.
    for transfer in session.outstandingUserInfoTransfers
    where transfer.userInfo["reload"] != nil {
      transfer.cancel()
    }
    let info: [String: Any] = ["reload": Date.now.timeIntervalSince1970]
    if session.isComplicationEnabled, session.remainingComplicationUserInfoTransfers > 0 {
      session.transferCurrentComplicationUserInfo(info)
    } else {
      session.transferUserInfo(info)
    }
  }

  func session(
    _ session: WCSession,
    activationDidCompleteWith activationState: WCSessionActivationState,
    error: Error?
  ) {
    if activationState == .activated, let context = pending {
      pending = nil
      send(context)
    }
  }

  // The watch app was installed after the key was handed over, so it asks.
  func session(
    _ session: WCSession,
    didReceiveMessage message: [String: Any],
    replyHandler: @escaping ([String: Any]) -> Void
  ) {
    let defaults = UserDefaults(suiteName: appGroup)
    replyHandler([
      "key": defaults?.string(forKey: "glanceKey") ?? "",
      "url": defaults?.string(forKey: "glanceUrl") ?? "",
    ])
  }

  func sessionDidBecomeInactive(_ session: WCSession) {}

  func sessionDidDeactivate(_ session: WCSession) {
    session.activate()
  }
}

public class HowzitGlanceModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HowzitGlance")

    OnCreate {
      WatchLink.shared.start()
    }

    Function("getKey") { () -> String? in
      UserDefaults(suiteName: appGroup)?.string(forKey: "glanceKey")
    }

    // An empty key signs the widgets and the watch out.
    Function("setKey") { (key: String, url: String) in
      let defaults = UserDefaults(suiteName: appGroup)
      if key.isEmpty {
        defaults?.removeObject(forKey: "glanceKey")
        defaults?.removeObject(forKey: "glanceUrl")
      } else {
        defaults?.set(key, forKey: "glanceKey")
        defaults?.set(url, forKey: "glanceUrl")
      }
      WidgetCenter.shared.reloadAllTimelines()
      WatchLink.shared.send(["key": key, "url": url])
    }

    Function("reload") {
      WidgetCenter.shared.reloadAllTimelines()
      WatchLink.shared.nudge()
    }
  }
}
