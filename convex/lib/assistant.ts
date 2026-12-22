const MINUTE_MS = 60 * 1000

/**
 * The calendar day and clock time `utcOffsetMinutes` east of UTC at `now`,
 * as `YYYY-MM-DD` and `HH:MM`. A null offset means UTC.
 */
export function localClock(
  now: number,
  utcOffsetMinutes: number | null,
): { day: string; localTime: string } {
  const shifted = new Date(now + (utcOffsetMinutes ?? 0) * MINUTE_MS)
  const iso = shifted.toISOString()
  return { day: iso.slice(0, 10), localTime: iso.slice(11, 16) }
}

/**
 * The coach's tools an assistant may call, and how each is labelled for
 * it. Left out: report_gap, which files a note for the team, and
 * set_life_stage, which records a pregnancy and is better said to the
 * coach in the app.
 */
export const ASSISTANT_TOOLS = {
  log_food: { title: 'Log food', kind: 'write' },
  update_entry: { title: 'Correct a food entry', kind: 'write' },
  delete_entry: { title: 'Delete a food entry', kind: 'delete' },
  log_workout: { title: 'Log a workout', kind: 'write' },
  update_workout: { title: 'Correct a workout', kind: 'write' },
  delete_workout: { title: 'Delete a workout', kind: 'delete' },
  log_lift: { title: 'Record an exercise', kind: 'write' },
  delete_lift: { title: 'Delete an exercise', kind: 'delete' },
  log_water: { title: 'Log water', kind: 'write' },
  remove_water: { title: 'Take off the latest water', kind: 'delete' },
  log_weight: { title: 'Record body weight', kind: 'write' },
  set_targets: { title: 'Set daily targets', kind: 'write' },
  set_goal: { title: 'Change goal', kind: 'write' },
  remember: { title: 'Remember a fact', kind: 'write' },
  forget: { title: 'Forget a fact', kind: 'delete' },
  save_food: { title: 'Save a food from its label', kind: 'write' },
  forget_food: { title: 'Remove a saved food', kind: 'delete' },
  add_plan: { title: 'Plan a meal or workout', kind: 'write' },
  remove_plan: { title: 'Remove from the plan', kind: 'delete' },
  complete_plan: { title: 'Mark a plan done', kind: 'write' },
  add_routine: { title: 'Add a weekly routine', kind: 'write' },
  remove_routine: { title: 'Remove a weekly routine', kind: 'delete' },
  add_event: { title: 'Add an event', kind: 'write' },
  remove_event: { title: 'Remove an event', kind: 'delete' },
  send_to_garmin: { title: 'Send a workout to Garmin', kind: 'outside' },
} as const satisfies Record<
  string,
  { title: string; kind: 'write' | 'delete' | 'outside' }
>

/**
 * The coach's tool descriptions talk about `<context>`, which is what the
 * coach is shown each turn. An assistant gets the same text from
 * get_context, so the word is swapped for the tool's name.
 */
export function forAssistant(description: string): string {
  return description.replaceAll('<context>', 'get_context')
}

// What the chat says for a save with no card, by how the tool's answer
// opens. A tool that changed nothing answers in other words ("No workout
// with id ..."), and then the chat says nothing.
const NOTES: Partial<
  Record<keyof typeof ASSISTANT_TOOLS, { done: RegExp; note: string }>
> = {
  delete_entry: { done: /^Deleted\./, note: 'Removed a food entry' },
  update_workout: { done: /^Workout updated\./, note: 'Corrected a workout' },
  delete_workout: { done: /^Workout deleted\./, note: 'Removed a workout' },
  log_lift: {
    done: /^(?:Saved: |Replaced\. )(.+?)(?:,| now reads)/,
    note: 'Recorded $1',
  },
  delete_lift: { done: /^Exercise removed\./, note: 'Removed an exercise' },
  log_water: { done: /^Logged (\d+) ml/, note: 'Logged $1 ml of water' },
  remove_water: { done: /^Removed\./, note: 'Took off a drink of water' },
  set_targets: {
    done: /^Daily targets are now/,
    note: 'Changed your daily targets',
  },
  set_goal: { done: /^Goal changed\./, note: 'Changed your goal' },
  remember: { done: /^Remembered/, note: 'Saved a note about you' },
  forget: { done: /^Forgotten\./, note: 'Removed a note about you' },
  save_food: { done: /^Saved\./, note: 'Saved a food' },
  forget_food: { done: /^Removed\./, note: 'Removed a saved food' },
  remove_plan: {
    done: /^Removed from the plan\./,
    note: 'Took something out of your plan',
  },
  // Ticking off with a log shows the workout or meal it logged instead.
  complete_plan: {
    done: /^Ticked off\./,
    note: 'Ticked something off your plan',
  },
  add_routine: { done: /^Repeats every/, note: 'Added a weekly routine' },
  remove_routine: {
    done: /^It no longer repeats/,
    note: 'Stopped a weekly routine',
  },
  add_event: { done: /^(?:Event|Already) saved/, note: 'Saved an event' },
  remove_event: { done: /^Event removed\./, note: 'Removed an event' },
  send_to_garmin: {
    done: /is (?:on|in) their Garmin/,
    note: 'Sent a workout to Garmin',
  },
}

/** The chat's line for a tool that ran, or null when it needs none. */
export function assistantNote(name: string, result: string): string | null {
  const entry = NOTES[name as keyof typeof NOTES]
  const match = entry?.done.exec(result) ?? null
  return entry === undefined || match === null
    ? null
    : entry.note.replace('$1', () => match[1] ?? '')
}

/** Notes with repeats counted: "Removed a workout (3)". */
export function countedNotes(notes: string[]): string[] {
  const counts = new Map<string, number>()
  for (const note of notes) {
    counts.set(note, (counts.get(note) ?? 0) + 1)
  }
  return [...counts].map(([note, count]) =>
    count === 1 ? note : `${note} (${count})`,
  )
}
