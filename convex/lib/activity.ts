// What the coach is doing while a reply has no words yet, shown under the
// typing dots. Keyed by tool name. Plain verbs, nothing from the log.

const LABELS: Record<string, string> = {
  log_food: 'Logging food',
  update_entry: 'Correcting an entry',
  delete_entry: 'Removing an entry',
  log_workout: 'Logging training',
  update_workout: 'Correcting a session',
  delete_workout: 'Removing a session',
  log_lift: 'Logging lifts',
  delete_lift: 'Removing a lift',
  log_water: 'Logging water',
  remove_water: 'Removing water',
  log_weight: 'Logging your weight',
  set_targets: 'Updating your targets',
  set_goal: 'Updating your goal',
  set_life_stage: 'Updating your profile',
  remember: 'Making a note',
  forget: 'Forgetting that',
  save_food: 'Saving the label',
  forget_food: 'Removing a saved food',
  add_plan: 'Adding to your plan',
  remove_plan: 'Changing your plan',
  complete_plan: 'Ticking off your plan',
  add_routine: 'Updating your routine',
  remove_routine: 'Updating your routine',
  add_event: 'Updating your events',
  remove_event: 'Updating your events',
  send_to_garmin: 'Sending to Garmin',
  save_gym: 'Saving your gym',
  use_gym: 'Switching gyms',
  hand_over: 'Thinking it through',
  report_gap: 'Making a note',
}

export const THINKING = 'Thinking'

export function activityLabel(tool: string): string {
  return LABELS[tool] ?? 'Working on it'
}
