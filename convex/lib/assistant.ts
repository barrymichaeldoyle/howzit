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
