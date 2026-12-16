import WidgetKit

/// Receives the push token WidgetKit gives the widgets and passes it to the
/// server, which pushes a reload whenever today's figures change.
@available(iOS 26.0, watchOS 26.0, *)
struct GlancePushHandler: WidgetPushHandler {
  func pushTokenDidChange(_ pushInfo: WidgetPushInfo, widgets: [WidgetInfo]) {
    Task { await GlanceClient.registerWidgetPush(token: pushInfo.token, widgets: widgets.count) }
  }
}

enum WidgetPushes {
  static var available: Bool {
    if #available(iOS 26.0, watchOS 26.0, *) { return true }
    return false
  }
}
