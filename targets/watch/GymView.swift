import SwiftUI

/// Which set is being changed, for the editor sheet.
private struct SetRef: Identifiable {
  let item: Int
  let set: Int
  var id: String { "\(item)-\(set)" }
}

/// The way into the gym session from Today. Shows only when there is one.
struct GymLink: View {
  @ObservedObject private var store = GymStore.shared

  var body: some View {
    if let session = store.session {
      NavigationLink {
        GymView()
      } label: {
        HStack(spacing: 8) {
          Image(systemName: "dumbbell.fill")
            .foregroundStyle(Color.accentColor)
          VStack(alignment: .leading, spacing: 1) {
            Text(session.title)
              .font(.headline)
              .lineLimit(1)
            Text("\(session.setsDone) of \(session.setsTotal) done")
              .font(.footnote)
              .foregroundStyle(.secondary)
          }
          Spacer(minLength: 0)
        }
      }
    }
  }
}

/// Today's gym session: tick sets off, change their weight and reps, and
/// rest between them. Everything ticked is saved at once and shows up on
/// the phone.
struct GymView: View {
  @ObservedObject private var store = GymStore.shared
  @Environment(\.scenePhase) private var scenePhase
  @State private var editing: SetRef?
  @State private var confirming = false

  var body: some View {
    content
      .sheet(item: $editing) { ref in
        if let session = store.session, ref.item < session.items.count,
          let set = session.items[ref.item].sets?[safe: ref.set]
        {
          SetEditor(
            name: session.items[ref.item].name,
            unit: session.unit,
            timed: session.items[ref.item].timed == true,
            set: set
          ) { weightKg, reps in
            store.change(item: ref.item, set: ref.set, weightKg: weightKg, reps: reps)
            editing = nil
          }
        }
      }
      .task {
        await store.refresh()
        await store.askToNotify()
      }
      .onChange(of: scenePhase) { _, phase in
        if phase == .active {
          Task { await store.refresh() }
        }
      }
  }

  @ViewBuilder private var content: some View {
    if let session = store.session {
      ScrollViewReader { scroller in
        List {
          if let hold = store.hold {
            Section { HoldRow(hold: hold) }
              .id(timerId)
          } else if let rest = store.rest {
            Section {
              RestRow(rest: rest, done: doneText(rest, in: session)) {
                editing = SetRef(item: rest.item, set: rest.set)
              }
            }
            .id(timerId)
          }
          ForEach(Array(session.items.enumerated()), id: \.offset) { index, item in
            Section {
              if item.isCardio {
                cardioRow(item, index: index, planned: session.planId != nil)
              } else {
                ForEach(Array((item.sets ?? []).enumerated()), id: \.offset) { at, set in
                  setRow(set, number: at + 1, item: item, index: index, at: at, unit: session.unit)
                    .id(setId(index, at))
                }
                Button {
                  store.addSet(item: index)
                } label: {
                  Label("Add a set", systemImage: "plus")
                    .foregroundStyle(.secondary)
                }
              }
            } header: {
              Text(item.name)
            } footer: {
              if !item.plan.isEmpty {
                Text(item.plan)
              }
            }
          }
          if let problem = store.problem {
            Text(problem)
              .font(.footnote)
              .foregroundStyle(.secondary)
          }
          if session.planId != nil {
            Section {
              Button("Finish") { confirming = true }
                .tint(Color.accentColor)
                .disabled(store.saving)
            } footer: {
              Text("Swipe a set to change it, or change it from the rest.")
            }
          } else {
            Section {
            } footer: {
              Text("Swipe a set to change it, or change it from the rest. Finish the session on your iPhone.")
            }
          }
        }
        // The timer sits at the top, so a tick further down the list would
        // start it out of sight. Go to it, and on to the next set after.
        .onChange(of: store.rest) { old, new in
          if new != nil, old == nil {
            withAnimation { scroller.scrollTo(timerId, anchor: .top) }
          } else if new == nil, let old, let next = nextSet(after: old.item, in: session) {
            withAnimation { scroller.scrollTo(next, anchor: .center) }
          }
        }
        .onChange(of: store.hold) { old, new in
          if new != nil, old == nil {
            withAnimation { scroller.scrollTo(timerId, anchor: .top) }
          }
        }
      }
      .navigationTitle(session.title)
      .confirmationDialog(
        "Finish \(session.title)?", isPresented: $confirming, titleVisibility: .visible
      ) {
        Button("Finish") { Task { await store.finish() } }
        Button("Not yet", role: .cancel) {}
      } message: {
        Text("\(session.setsDone) of \(session.setsTotal) done. It is ticked off in your plan.")
      }
    } else if let finished = store.finished {
      VStack(spacing: 8) {
        Image(systemName: "checkmark.circle.fill")
          .font(.title)
          .foregroundStyle(Color.accentColor)
        Text(finished)
          .multilineTextAlignment(.center)
      }
      .padding()
    } else if !store.loaded {
      ProgressView()
    } else {
      VStack(spacing: 8) {
        Text(store.problem ?? "No gym session today. Plan one with the coach, or start one on your iPhone.")
          .multilineTextAlignment(.center)
          .foregroundStyle(.secondary)
      }
      .padding()
    }
  }

  /// The set the rest follows, as "8 × 60 kg", while it is still there.
  private func doneText(_ rest: Rest, in session: GymSession) -> String? {
    guard rest.item < session.items.count,
      let set = session.items[rest.item].sets?[safe: rest.set], set.done
    else { return nil }
    return setText(set, timed: session.items[rest.item].timed == true, unit: session.unit)
  }

  private let timerId = "timer"

  private func setId(_ item: Int, _ set: Int) -> String { "set-\(item)-\(set)" }

  /// The first set not done yet, from this exercise on.
  private func nextSet(after item: Int, in session: GymSession) -> String? {
    let order = Array(session.items.indices[item...]) + Array(session.items.indices[..<item])
    for index in order {
      if let at = session.items[index].sets?.firstIndex(where: { !$0.done }) {
        return setId(index, at)
      }
    }
    return nil
  }

  private func setRow(
    _ set: GymSet, number: Int, item: GymItem, index: Int, at: Int, unit: String
  ) -> some View {
    Button {
      // A held set is timed first, as on the phone. Tapping it while it is
      // timed ticks it straight away.
      if item.timed == true, !set.done {
        if let hold = store.hold, hold.item == index, hold.set == at {
          store.finishHold()
        } else {
          store.startHold(item: index, set: at)
        }
      } else {
        store.toggle(item: index, set: at)
      }
    } label: {
      HStack {
        Text("\(number)")
          .font(.footnote.monospacedDigit())
          .foregroundStyle(.secondary)
          .frame(width: 16, alignment: .leading)
        Text(setText(set, timed: item.timed == true, unit: unit))
          .font(.body.monospacedDigit())
          .lineLimit(1)
          .minimumScaleFactor(0.7)
        Spacer(minLength: 4)
        Image(systemName: rowIcon(set, timed: item.timed == true, index: index, at: at))
          .font(.title3)
          .foregroundStyle(set.done ? Color.accentColor : .secondary)
      }
    }
    .accessibilityHint(item.timed == true && !set.done ? "Starts the timer" : "")
    .accessibilityLabel("Set \(number), \(setText(set, timed: item.timed == true, unit: unit))")
    .accessibilityValue(set.done ? "Done" : "Not done")
    .swipeActions(edge: .trailing) {
      Button {
        editing = SetRef(item: index, set: at)
      } label: {
        Label("Change", systemImage: "slider.horizontal.3")
      }
      .tint(.blue)
      if !set.done, (item.sets?.count ?? 0) > 1 {
        Button(role: .destructive) {
          store.removeSet(item: index, set: at)
        } label: {
          Label("Remove", systemImage: "trash")
        }
      }
    }
  }

  private func cardioRow(_ item: GymItem, index: Int, planned: Bool) -> some View {
    Button {
      store.toggleCardio(item: index)
    } label: {
      HStack {
        Text("\(Int(item.minutes ?? 0)) min")
          .font(.body.monospacedDigit())
        Spacer()
        Image(systemName: item.done == true ? "checkmark.circle.fill" : "circle")
          .font(.title3)
          .foregroundStyle(item.done == true ? Color.accentColor : .secondary)
      }
    }
    .disabled(!planned)
  }
}

extension GymView {
  /// A ring to tick, a tick when done, and a timer on a held set not done.
  fileprivate func rowIcon(_ set: GymSet, timed: Bool, index: Int, at: Int) -> String {
    if set.done {
      return "checkmark.circle.fill"
    }
    if let hold = store.hold, hold.item == index, hold.set == at {
      return "timer.circle.fill"
    }
    return timed ? "timer" : "circle"
  }
}

/// A held set counting down, with ticking it early or stopping.
private struct HoldRow: View {
  @ObservedObject private var store = GymStore.shared
  let hold: Hold

  var body: some View {
    VStack(spacing: 6) {
      Text(timerInterval: Date.now...max(hold.endsAt, .now), countsDown: true)
        .font(.system(.title, design: .rounded, weight: .bold).monospacedDigit())
        .foregroundStyle(Color.accentColor)
      Text("\(hold.name), set \(hold.set + 1)")
        .font(.footnote)
        .foregroundStyle(.secondary)
        .lineLimit(1)
      // Bordered, so each is its own target and not the whole row.
      HStack {
        Button("Done") { store.finishHold() }
        Button("Stop") { store.stopHold() }
      }
      .buttonStyle(.bordered)
      .font(.footnote)
    }
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Holding")
  }
}

/// "8 × 60 kg", "8 reps" with no weight, or "45 s" for a hold.
func setText(_ set: GymSet, timed: Bool, unit: String) -> String {
  if timed {
    return set.weightKg > 0 ? "\(set.reps) s × \(Weight.text(set.weightKg, unit))" : "\(set.reps) s"
  }
  return set.weightKg > 0 ? "\(set.reps) × \(Weight.text(set.weightKg, unit))" : "\(set.reps) reps"
}

/// The rest between sets, with more time or skipping it, and a way to
/// change the set just done, for when it went heavier, lighter or short.
private struct RestRow: View {
  @ObservedObject private var store = GymStore.shared
  let rest: Rest
  /// The set just done, as "8 × 60 kg". Nil once it is gone.
  let done: String?
  let change: () -> Void

  var body: some View {
    VStack(spacing: 6) {
      Text(timerInterval: Date.now...max(rest.endsAt, .now), countsDown: true)
        .font(.system(.title, design: .rounded, weight: .bold).monospacedDigit())
        .foregroundStyle(Color.accentColor)
      Text("Next: \(rest.next)")
        .font(.footnote)
        .foregroundStyle(.secondary)
        .lineLimit(1)
      // Bordered, so each is its own target and not the whole row.
      HStack {
        Button("+15 s") { store.addRest(15) }
        Button("Skip") { store.stopRest() }
      }
      .buttonStyle(.bordered)
      .font(.footnote)
      if let done {
        Button(action: change) {
          Label("Change \(done)", systemImage: "slider.horizontal.3")
            .lineLimit(1)
            .minimumScaleFactor(0.7)
        }
        .buttonStyle(.bordered)
        .font(.footnote)
        .accessibilityLabel("Change the set just done, \(done)")
      }
    }
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Resting")
  }
}

/// Changes one set. The Digital Crown turns whichever number is selected.
private struct SetEditor: View {
  private enum Field { case weight, reps }

  let name: String
  let unit: String
  let timed: Bool
  let onSave: (Double, Int) -> Void
  @State private var weight: Double
  @State private var reps: Double
  @FocusState private var focus: Field?

  init(name: String, unit: String, timed: Bool, set: GymSet, onSave: @escaping (Double, Int) -> Void) {
    self.name = name
    self.unit = unit
    self.timed = timed
    self.onSave = onSave
    _weight = State(initialValue: Weight.shown(set.weightKg, unit))
    _reps = State(initialValue: Double(set.reps))
  }

  var body: some View {
    ScrollView {
      VStack(spacing: 10) {
        Text(name)
          .font(.headline)
          .lineLimit(2)
          .multilineTextAlignment(.center)
        number(
          label: unit == "lb" ? "Weight, lb" : "Weight, kg",
          value: $weight,
          step: Weight.step(unit),
          crown: unit == "lb" ? 1 : 0.5,
          range: 0...(unit == "lb" ? 2000 : 1000),
          field: .weight
        )
        number(
          label: timed ? "Seconds" : "Reps",
          value: $reps,
          step: timed ? 5 : 1,
          crown: 1,
          range: 1...(timed ? 3600 : 200),
          field: .reps
        )
        Button("Save") {
          onSave(Weight.kg(weight, unit), Int(reps.rounded()))
        }
        .tint(Color.accentColor)
      }
    }
  }

  private func number(
    label: String, value: Binding<Double>, step: Double, crown: Double,
    range: ClosedRange<Double>, field: Field
  ) -> some View {
    VStack(spacing: 2) {
      Text(label)
        .font(.footnote)
        .foregroundStyle(.secondary)
      HStack {
        Button {
          value.wrappedValue = max(range.lowerBound, value.wrappedValue - step)
        } label: {
          Image(systemName: "minus")
        }
        .accessibilityLabel("Less")
        Text(value.wrappedValue.formatted(.number.precision(.fractionLength(0...2)).grouping(.never)))
          .font(.system(.title2, design: .rounded, weight: .semibold).monospacedDigit())
          .frame(minWidth: 56)
          .padding(.vertical, 2)
          .overlay(
            RoundedRectangle(cornerRadius: 8)
              .stroke(focus == field ? Color.accentColor : .clear, lineWidth: 2)
          )
          .focusable()
          .focused($focus, equals: field)
          .digitalCrownRotation(
            value, from: range.lowerBound, through: range.upperBound, by: crown,
            sensitivity: .low, isContinuous: false, isHapticFeedbackEnabled: true
          )
          .accessibilityLabel(label)
        Button {
          value.wrappedValue = min(range.upperBound, value.wrappedValue + step)
        } label: {
          Image(systemName: "plus")
        }
        .accessibilityLabel("More")
      }
      .buttonStyle(.bordered)
    }
  }
}

extension Array {
  subscript(safe index: Int) -> Element? {
    indices.contains(index) ? self[index] : nil
  }
}
