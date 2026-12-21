import { activityOf } from './plan'

// A session ticked off in gym mode and the watch's recording of it are one
// session. The app knows the exercises, the watch knows the time and the
// energy, so the two join into one workout that holds both.

/** Whether a watch's workout could be a gym session: strength training. */
export function gymLike(description: string): boolean {
  return activityOf(description) === 'strength'
}

type Logged = { gym?: boolean | undefined; fromHealth?: boolean | undefined }

/**
 * Pairs incoming watch workouts with gym sessions logged that day and not
 * yet measured, in order. Each gym session takes at most one. Returns the
 * pairs, as indexes into `logged` and `incoming`, and the incoming ones
 * left over, which join the log as usual.
 */
export function pairWithGym<T extends { description: string }>(
  logged: readonly Logged[],
  incoming: readonly T[],
): { pairs: { logged: number; incoming: T }[]; rest: T[] } {
  const open = logged.flatMap((workout, index) =>
    workout.gym === true && workout.fromHealth !== true ? [index] : [],
  )
  const pairs: { logged: number; incoming: T }[] = []
  const rest: T[] = []
  for (const workout of incoming) {
    const next = open[0]
    if (next !== undefined && gymLike(workout.description)) {
      open.shift()
      pairs.push({ logged: next, incoming: workout })
    } else {
      rest.push(workout)
    }
  }
  return { pairs, rest }
}

/**
 * The watch's workout on the day that a session just finished in gym mode
 * stands for: strength training it recorded and no gym session has
 * claimed. Undefined when there is none.
 */
export function watchTwin<T extends Logged & { description: string }>(
  logged: readonly T[],
): T | undefined {
  return logged.find(
    (workout) =>
      workout.fromHealth === true &&
      workout.gym !== true &&
      gymLike(workout.description),
  )
}
