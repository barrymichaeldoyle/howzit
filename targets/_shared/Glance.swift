import Foundation
import WidgetKit

// Shared by the app, the home screen widgets, the watch app and its
// complications. The phone app writes the key into this group, and the
// watch app copies it into the watch's own group of the same name.
let glanceGroup = "group.health.howzit.app"

/// Today's figures, as `/glance/today` returns them. See `convex/lib/glance.ts`.
struct Glance: Codable {
  struct Target: Codable {
    let energyKj: Double
    let minKj: Double
    let maxKj: Double
  }

  struct Food: Codable {
    let description: String
    let energyKj: Double
  }

  /// Meals planned for later today, not yet eaten.
  struct Planned: Codable {
    let energyKj: Double
    let proteinG: Double
    let title: String
  }

  struct Latest: Codable {
    let role: String
    let status: String
    let text: String
    let at: Double
    // Absent from older servers.
    var activity: String? = nil
  }

  let day: String
  let unit: String
  let target: Target?
  let eatenKj: Double
  let proteinG: Double
  let targetProteinG: Double?
  let lastFood: Food?
  let latest: Latest?
  // Absent from servers older than the widgets that show it.
  var planned: Planned? = nil
}

enum GlanceError: Error {
  case signedOut
  case refused(String)
  case failed
}

/// How a day's energy stands against its target, in the person's unit.
enum EnergyState {
  case left(Int)
  case onTarget
  case over(Int)
}

extension Glance {
  var unitLabel: String { unit == "kcal" ? "kcal" : "kJ" }

  func amount(_ kj: Double) -> Int {
    Int((unit == "kcal" ? kj / 4.184 : kj).rounded())
  }

  /// Nil until onboarding has set a target.
  var energy: EnergyState? {
    guard let target else { return nil }
    if eatenKj > target.maxKj {
      return .over(amount(eatenKj - target.energyKj))
    }
    if eatenKj >= target.minKj {
      return .onTarget
    }
    return .left(amount(target.energyKj - eatenKj))
  }

  var energyProgress: Double {
    guard let target, target.energyKj > 0 else { return 0 }
    return min(max(eatenKj / target.energyKj, 0), 1)
  }

  var proteinLeft: Int? {
    guard let targetProteinG else { return nil }
    return max(Int((targetProteinG - proteinG).rounded()), 0)
  }

  var proteinProgress: Double {
    guard let targetProteinG, targetProteinG > 0 else { return 0 }
    return min(max(proteinG / targetProteinG, 0), 1)
  }

  /// How far eaten and planned reach together, for the planned stretch
  /// drawn past what is eaten.
  var energyReach: Double {
    guard let target, target.energyKj > 0 else { return 0 }
    return min(max((eatenKj + (planned?.energyKj ?? 0)) / target.energyKj, 0), 1)
  }

  var proteinReach: Double {
    guard let targetProteinG, targetProteinG > 0 else { return 0 }
    return min(max((proteinG + (planned?.proteinG ?? 0)) / targetProteinG, 0), 1)
  }

  /// "700 kcal planned", with what it is for kept apart so a long meal
  /// name is the part that gets cut short.
  var plannedAmount: String? {
    guard let planned, planned.energyKj > 0 else { return nil }
    return "\(plain(amount(planned.energyKj))) \(unitLabel) planned"
  }

  func plain(_ value: Int) -> String { value.formatted(.number.grouping(.never)) }

  /// "1,240 kcal left", "On target" or "120 kcal over".
  var energyLine: String {
    switch energy {
    case .left(let value): return "\(value.formatted(.number.grouping(.never))) \(unitLabel) left"
    case .onTarget: return "On target"
    case .over(let value): return "\(value.formatted(.number.grouping(.never))) \(unitLabel) over"
    case nil: return "No target yet"
    }
  }

  /// The big figure: what is left, or nothing when the day is on target.
  var energyFigure: String {
    switch energy {
    case .left(let value): return value.formatted(.number.grouping(.never))
    case .over(let value): return "+\(value.formatted(.number.grouping(.never)))"
    case .onTarget: return "✓"
    case nil: return "–"
    }
  }

  var energyCaption: String {
    switch energy {
    case .left: return "\(unitLabel) left"
    case .over: return "\(unitLabel) over"
    case .onTarget: return "on target"
    case nil: return "no target"
    }
  }
}

enum GlanceClient {
  private static var defaults: UserDefaults? { UserDefaults(suiteName: glanceGroup) }

  static var key: String? {
    let value = defaults?.string(forKey: "glanceKey")
    return value?.isEmpty == false ? value : nil
  }

  private static var base: URL? {
    guard let value = defaults?.string(forKey: "glanceUrl") else { return nil }
    return URL(string: value)
  }

  static func save(key: String, url: String) {
    if key.isEmpty {
      defaults?.removeObject(forKey: "glanceKey")
      defaults?.removeObject(forKey: "glanceUrl")
      defaults?.removeObject(forKey: "glanceCache")
    } else {
      defaults?.set(key, forKey: "glanceKey")
      defaults?.set(url, forKey: "glanceUrl")
    }
  }

  /// The last figures fetched, for when the network is not there.
  static var cached: Glance? {
    guard let data = defaults?.data(forKey: "glanceCache") else { return nil }
    return try? JSONDecoder().decode(Glance.self, from: data)
  }

  static func stamp(_ format: String, _ date: Date) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.timeZone = .current
    formatter.dateFormat = format
    return formatter.string(from: date)
  }

  static func day(_ date: Date = .now) -> String { stamp("yyyy-MM-dd", date) }

  /// A request to the server carrying the key, for the watch's gym
  /// session as well as the figures.
  static func request(_ path: String) throws -> URLRequest {
    guard let key, let base else { throw GlanceError.signedOut }
    var request = URLRequest(url: base.appendingPathComponent(path))
    request.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
    request.timeoutInterval = 15
    return request
  }

  static func today(_ date: Date = .now) async throws -> Glance {
    var request = try request("glance/today")
    if let url = request.url, var parts = URLComponents(url: url, resolvingAgainstBaseURL: false) {
      parts.queryItems = [URLQueryItem(name: "day", value: day(date))]
      request.url = parts.url
    }
    let (data, response) = try await URLSession.shared.data(for: request)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    if status == 401 {
      throw GlanceError.signedOut
    }
    guard status == 200 else { throw GlanceError.failed }
    let glance = try JSONDecoder().decode(Glance.self, from: data)
    defaults?.set(data, forKey: "glanceCache")
    return glance
  }

  /// Hands the server the token WidgetKit gave these widgets, so it can
  /// push a reload when today changes. Sent again only when the token or
  /// the key changes. A count of zero widgets drops the token.
  static func registerWidgetPush(token: Data, widgets: Int) async {
    let hex = token.map { String(format: "%02x", $0) }.joined()
    let sent = "\(hex)|\(key ?? "")|\(widgets > 0)"
    guard defaults?.string(forKey: "widgetPushSent") != sent,
      var request = try? request("glance/widget-token")
    else { return }
    #if os(watchOS)
      let device = "watch"
    #else
      let device = "phone"
    #endif
    #if DEBUG
      let sandbox = true
    #else
      let sandbox = false
    #endif
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try? JSONSerialization.data(withJSONObject: [
      "token": hex, "device": device, "sandbox": sandbox, "widgets": widgets,
    ])
    guard let (_, response) = try? await URLSession.shared.data(for: request),
      (response as? HTTPURLResponse)?.statusCode == 200
    else { return }
    defaults?.set(sent, forKey: "widgetPushSent")
  }

  /// For a timeline reload: a widget is placed, so make sure the server
  /// has its push token. Covers a token that arrived before the key did.
  static func syncWidgetPush() async {
    guard #available(iOS 26.0, watchOS 26.0, *),
      let info = await WidgetCenter.shared.currentPushInfo
    else { return }
    await registerWidgetPush(token: info.token, widgets: 1)
  }

  static func say(_ text: String, at date: Date = .now) async throws {
    var request = try request("glance/say")
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try JSONSerialization.data(withJSONObject: [
      "text": text,
      "day": day(date),
      "localTime": stamp("HH:mm", date),
    ])
    let (data, response) = try await URLSession.shared.data(for: request)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    if status == 401 {
      throw GlanceError.signedOut
    }
    if status == 422,
      let body = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      let error = body["error"] as? String
    {
      throw GlanceError.refused(error)
    }
    guard status == 200 else { throw GlanceError.failed }
  }
}
