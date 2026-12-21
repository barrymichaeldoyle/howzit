import Foundation
import UserNotifications
import WatchKit

/// One set as the watch shows it. Weights are kilograms, as stored.
struct GymSet: Codable, Equatable {
  var weightKg: Double
  /// Seconds held when the exercise is timed.
  var reps: Int
  var done: Bool
}

/// An exercise, or a part done in minutes such as the rower. See
/// `WatchItem` in `convex/lib/watchGym.ts`.
struct GymItem: Codable, Equatable {
  let kind: String
  let name: String
  let plan: String
  var timed: Bool? = nil
  var restSeconds: Double? = nil
  var sets: [GymSet]? = nil
  var minutes: Double? = nil
  var done: Bool? = nil

  var isCardio: Bool { kind == "cardio" }
  var key: String { name.trimmingCharacters(in: .whitespaces).lowercased() }

  /// Whether anything in it is still to do.
  var left: Bool {
    isCardio ? done != true : (sets ?? []).contains { !$0.done }
  }
}

struct GymSession: Codable, Equatable {
  let day: String
  let unit: String
  let planId: String?
  let title: String
  let startedAt: Double?
  var items: [GymItem]

  var setsDone: Int {
    items.reduce(0) { total, item in
      total + (item.isCardio ? (item.done == true ? 1 : 0) : (item.sets ?? []).filter(\.done).count)
    }
  }

  var setsTotal: Int {
    items.reduce(0) { total, item in total + (item.isCardio ? 1 : (item.sets ?? []).count) }
  }
}

private struct SessionReply: Codable {
  let session: GymSession?
}

private struct Refusal: Codable {
  let error: String
}

enum GymClient {
  static func session(_ date: Date = .now) async throws -> GymSession? {
    var request = try GlanceClient.request("glance/gym")
    if let url = request.url, var parts = URLComponents(url: url, resolvingAgainstBaseURL: false) {
      parts.queryItems = [URLQueryItem(name: "day", value: GlanceClient.day(date))]
      request.url = parts.url
    }
    let (data, response) = try await URLSession.shared.data(for: request)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    if status == 401 {
      throw GlanceError.signedOut
    }
    guard status == 200 else { throw GlanceError.failed }
    return try JSONDecoder().decode(SessionReply.self, from: data).session
  }

  static func post(_ path: String, _ body: [String: Any]) async throws {
    var request = try GlanceClient.request(path)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try JSONSerialization.data(withJSONObject: body)
    let (data, response) = try await URLSession.shared.data(for: request)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    if status == 401 {
      throw GlanceError.signedOut
    }
    if status == 422 || status == 400, let refusal = try? JSONDecoder().decode(Refusal.self, from: data) {
      throw GlanceError.refused(refusal.error)
    }
    guard status == 200 else { throw GlanceError.failed }
  }
}

/// Weights in the person's unit. Kilograms are kept, as the server keeps
/// them, and pounds are shown to the half pound, as on the phone.
enum Weight {
  static let kgPerLb = 0.45359237

  static func shown(_ kg: Double, _ unit: String) -> Double {
    unit == "lb" ? (kg / kgPerLb * 2).rounded() / 2 : (kg * 100).rounded() / 100
  }

  static func kg(_ value: Double, _ unit: String) -> Double {
    unit == "lb" ? value * kgPerLb : value
  }

  /// The plate step for the buttons.
  static func step(_ unit: String) -> Double { unit == "lb" ? 5 : 2.5 }

  static func text(_ kg: Double, _ unit: String) -> String {
    let value = shown(kg, unit)
    let number = value.formatted(.number.precision(.fractionLength(0...2)).grouping(.never))
    return "\(number) \(unit == "lb" ? "lb" : "kg")"
  }
}

/// A rest between sets, counting down to the next one. Keeps which set
/// was just done, so it can be changed from the rest.
struct Rest: Equatable {
  let endsAt: Date
  let next: String
  let item: Int
  let set: Int
}

/// A timed set being held, such as a plank. Ticked off when time is up,
/// as on the phone.
struct Hold: Equatable {
  let endsAt: Date
  let item: Int
  let set: Int
  let name: String
}

/// The gym session on the wrist. The server holds what is done. Sets not
/// done yet, as changed here, are kept on the watch, so lowering the wrist
/// between sets loses nothing.
@MainActor
final class GymStore: ObservableObject {
  static let shared = GymStore()

  @Published private(set) var session: GymSession?
  @Published private(set) var loaded = false
  @Published var problem: String?
  @Published private(set) var rest: Rest?
  @Published private(set) var hold: Hold?
  @Published private(set) var saving = false
  /// Set once the session is finished here, for the line that says so.
  @Published private(set) var finished: String?

  /// When the last set was ticked here, so a session finished long after
  /// does not count the wait.
  private var lastTickAt: Date?
  private var restTask: Task<Void, Never>?
  private var holdTask: Task<Void, Never>?
  private var saves: Task<Void, Never>?
  private static let storeKey = "gymSession"
  private static let restNote = "gym-rest"
  private static let holdNote = "gym-hold"

  private init() {
    if let data = UserDefaults.standard.data(forKey: Self.storeKey),
      let kept = try? JSONDecoder().decode(GymSession.self, from: data),
      kept.day == GlanceClient.day()
    {
      session = kept
    }
  }

  private func keep() {
    if let session, let data = try? JSONEncoder().encode(session) {
      UserDefaults.standard.set(data, forKey: Self.storeKey)
    } else {
      UserDefaults.standard.removeObject(forKey: Self.storeKey)
    }
  }

  /// Reads the session again. Waits for saves still going out first, so
  /// a set just ticked is not shown undone for a moment.
  func refresh(afterSaves: Bool = true) async {
    // A hold that ran out while the wrist was down was done.
    if let hold, hold.endsAt <= .now {
      finishHold()
    }
    if afterSaves {
      await saves?.value
    }
    // A rest that ran out while the wrist was down is over.
    if let rest, rest.endsAt <= .now {
      self.rest = nil
    }
    do {
      let fresh = try await GymClient.session()
      session = fresh.map { merged($0, with: session) }
      if fresh != nil {
        finished = nil
      }
      problem = nil
      keep()
    } catch GlanceError.signedOut {
      problem = "Open Howzit on your iPhone to sign in again."
    } catch {
      if session == nil {
        problem = "Could not reach Howzit. Check your connection."
      }
    }
    loaded = true
  }

  /// The server's session, with sets not done yet taken from the watch's
  /// copy where the watch changed or added them.
  private func merged(_ fresh: GymSession, with local: GymSession?) -> GymSession {
    guard let local, local.day == fresh.day, local.planId == fresh.planId else {
      return fresh
    }
    var result = fresh
    for index in result.items.indices {
      let item = result.items[index]
      guard !item.isCardio, var sets = item.sets,
        let mine = local.items.first(where: { $0.key == item.key && !$0.isCardio })?.sets
      else { continue }
      for at in sets.indices where !sets[at].done && at < mine.count && !mine[at].done {
        sets[at] = mine[at]
      }
      if mine.count > sets.count {
        sets.append(contentsOf: mine[sets.count...].filter { !$0.done })
      }
      result.items[index].sets = sets
    }
    return result
  }

  // MARK: Changes

  /// Ticks a set on or off, and saves the exercise's done sets.
  func toggle(item index: Int, set at: Int) {
    guard var session, let sets = session.items[index].sets, at < sets.count else { return }
    let ticking = !sets[at].done
    if let hold, hold.item == index, hold.set == at {
      self.hold = nil
      cancelHold()
    }
    session.items[index].sets?[at].done = ticking
    self.session = session
    keep()
    if ticking {
      WKInterfaceDevice.current().play(.click)
      lastTickAt = .now
      startRest(after: index, set: at, in: session)
    } else {
      stopRest()
    }
    enqueue(index)
  }

  /// A set's weight and reps changed. A done set is saved again. As on the
  /// phone, the sets after it not done yet that were at the same weight
  /// follow, since a change of dumbbells usually sticks.
  func change(item index: Int, set at: Int, weightKg: Double, reps: Int) {
    guard var session, let sets = session.items[index].sets, at < sets.count else { return }
    let before = sets[at]
    let weight = max(0, weightKg)
    session.items[index].sets?[at].weightKg = weight
    session.items[index].sets?[at].reps = max(1, reps)
    if weight != before.weightKg {
      for later in sets.indices where later > at && !sets[later].done
        && sets[later].weightKg == before.weightKg
      {
        session.items[index].sets?[later].weightKg = weight
      }
    }
    self.session = session
    keep()
    if before.done {
      enqueue(index)
    }
  }

  /// Another set like the last one.
  func addSet(item index: Int) {
    guard var session, let last = session.items[index].sets?.last else { return }
    session.items[index].sets?.append(GymSet(weightKg: last.weightKg, reps: last.reps, done: false))
    self.session = session
    keep()
  }

  /// Takes off a set not done yet. A done set stays, since it is saved.
  func removeSet(item index: Int, set at: Int) {
    guard var session, let sets = session.items[index].sets, at < sets.count, !sets[at].done,
      sets.count > 1
    else { return }
    session.items[index].sets?.remove(at: at)
    self.session = session
    keep()
  }

  /// A planned part done in minutes, on or off.
  func toggleCardio(item index: Int) {
    guard var session, let planId = session.planId else { return }
    let item = session.items[index]
    let done = item.done != true
    session.items[index].done = done
    self.session = session
    keep()
    if done {
      WKInterfaceDevice.current().play(.click)
      lastTickAt = .now
    }
    Task {
      do {
        try await GymClient.post(
          "glance/gym/cardio",
          [
            "today": session.day, "planId": planId, "name": item.name,
            "minutes": item.minutes ?? 10, "done": done,
          ])
        problem = nil
      } catch {
        self.session?.items[index].done = !done
        keep()
        problem = words(for: error)
      }
    }
  }

  /// Saves go one at a time, each with the exercise as it is when its
  /// turn comes, so two quick ticks cannot land out of order.
  private func enqueue(_ index: Int) {
    let before = saves
    saves = Task {
      await before?.value
      await save(index)
    }
  }

  private func save(_ index: Int) async {
    guard let session, index < session.items.count else { return }
    let item = session.items[index]
    let done = (item.sets ?? []).filter { $0.done && $0.reps > 0 }
    var body: [String: Any] = [
      "today": session.day,
      "exercise": item.name,
      "sets": done.map { ["weightKg": $0.weightKg, "reps": $0.reps] },
    ]
    if item.timed == true {
      body["timed"] = true
    }
    if let planId = session.planId {
      body["planId"] = planId
    }
    do {
      try await GymClient.post("glance/gym/sets", body)
      problem = nil
    } catch {
      WKInterfaceDevice.current().play(.failure)
      // The server's sets come back, so the screen shows what is saved.
      await refresh(afterSaves: false)
      problem = words(for: error)
    }
  }

  /// How long the session took, in minutes. A session finished long after
  /// its last set ends a few minutes after that set, as on the phone.
  private func minutes(_ session: GymSession) -> Int {
    guard let startedAt = session.startedAt.map({ Date(timeIntervalSince1970: $0 / 1000) })
    else { return 0 }
    var end = Date.now
    if let lastTickAt, end.timeIntervalSince(lastTickAt) > 20 * 60 {
      end = lastTickAt.addingTimeInterval(3 * 60)
    }
    return max(0, Int(end.timeIntervalSince(startedAt) / 60))
  }

  /// Ticks the planned session off, as Finish does on the phone.
  func finish() async {
    guard let session, let planId = session.planId else { return }
    saving = true
    defer { saving = false }
    do {
      try await GymClient.post(
        "glance/gym/finish",
        ["today": session.day, "planId": planId, "minutes": minutes(session)])
      stopRest()
      WKInterfaceDevice.current().play(.success)
      finished = "\(session.title) is ticked off."
      self.session = nil
      keep()
      await refresh()
    } catch {
      problem = words(for: error)
    }
  }

  private func words(for error: Error) -> String {
    switch error {
    case GlanceError.refused(let reason): return reason
    case GlanceError.signedOut: return "Open Howzit on your iPhone to sign in again."
    default: return "That did not save. Check your connection."
    }
  }

  // MARK: Rest

  private func startRest(after index: Int, set at: Int, in session: GymSession) {
    let items = session.items
    let order = Array(items[index...]) + Array(items[..<index])
    guard let next = order.first(where: \.left) else {
      stopRest()
      return
    }
    let seconds = items[index].restSeconds ?? 90
    let rest = Rest(
      endsAt: .now.addingTimeInterval(seconds), next: next.name, item: index, set: at)
    self.rest = rest
    schedule(rest)
  }

  /// Asked when the session first opens, not after the first set, so the
  /// question does not land mid-workout.
  func askToNotify() async {
    _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
  }

  func addRest(_ seconds: Double) {
    guard let rest else { return }
    let longer = Rest(
      endsAt: rest.endsAt.addingTimeInterval(seconds), next: rest.next, item: rest.item,
      set: rest.set)
    self.rest = longer
    schedule(longer)
  }

  func stopRest() {
    rest = nil
    restTask?.cancel()
    UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [Self.restNote])
  }

  /// A tap on the wrist when the rest is over: straight away while the app
  /// is open, and as a notification when the wrist is down.
  private func schedule(_ rest: Rest) {
    restTask?.cancel()
    restTask = Task { [weak self] in
      let wait = rest.endsAt.timeIntervalSinceNow
      if wait > 0 {
        try? await Task.sleep(for: .seconds(wait))
      }
      guard !Task.isCancelled, let self, self.rest == rest else { return }
      WKInterfaceDevice.current().play(.notification)
      self.rest = nil
    }
    notify(Self.restNote, title: "Rest over", body: "Next: \(rest.next)", at: rest.endsAt)
  }

  /// A notification for when the wrist is down, replacing any of the same
  /// kind. Only once the person has allowed them.
  private func notify(_ id: String, title: String, body: String, at date: Date) {
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: [id])
    Task {
      let settings = await center.notificationSettings()
      guard settings.authorizationStatus == .authorized else { return }
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = body
      content.sound = .default
      let wait = max(1, date.timeIntervalSinceNow)
      let trigger = UNTimeIntervalNotificationTrigger(timeInterval: wait, repeats: false)
      try? await center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
    }
  }

  // MARK: Holds

  /// Starts timing a held set for its seconds. The rest before it stops.
  func startHold(item index: Int, set at: Int) {
    guard let session, let set = session.items[index].sets?[safe: at], !set.done else { return }
    stopRest()
    let name = session.items[index].name
    let hold = Hold(
      endsAt: .now.addingTimeInterval(Double(max(1, set.reps))), item: index, set: at, name: name)
    self.hold = hold
    WKInterfaceDevice.current().play(.start)
    holdTask?.cancel()
    holdTask = Task { [weak self] in
      let wait = hold.endsAt.timeIntervalSinceNow
      if wait > 0 {
        try? await Task.sleep(for: .seconds(wait))
      }
      guard !Task.isCancelled, let self, self.hold == hold else { return }
      self.finishHold()
    }
    notify(Self.holdNote, title: "Time", body: "\(name), set \(at + 1) done", at: hold.endsAt)
  }

  /// Ticks the held set off, early or on time, which starts the rest.
  func finishHold() {
    guard let hold else { return }
    self.hold = nil
    cancelHold()
    if session?.items[safe: hold.item]?.sets?[safe: hold.set]?.done == false {
      WKInterfaceDevice.current().play(.success)
      toggle(item: hold.item, set: hold.set)
    }
  }

  /// Stops timing without ticking the set.
  func stopHold() {
    hold = nil
    cancelHold()
  }

  private func cancelHold() {
    holdTask?.cancel()
    UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [Self.holdNote])
  }
}
