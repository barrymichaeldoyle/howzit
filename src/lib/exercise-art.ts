import type { ImageSourcePropType } from 'react-native'

// Start and finish drawings for the exercises that have them, by library
// id. Drawn by Everkinetic and shared on wger.de under CC BY-SA 3.0,
// shrunk to 480 pixels and 16 colours. The credit shows under them, and
// `assets/exercises/README.md` lists the sources.

export const EXERCISE_ART: Record<
  string,
  readonly [ImageSourcePropType, ImageSourcePropType]
> = {
  'bench-press': [
    require('@/assets/exercises/bench-press-1.png'),
    require('@/assets/exercises/bench-press-2.png'),
  ],
  'dumbbell-bench-press': [
    require('@/assets/exercises/dumbbell-bench-press-1.png'),
    require('@/assets/exercises/dumbbell-bench-press-2.png'),
  ],
  'incline-press': [
    require('@/assets/exercises/incline-press-1.png'),
    require('@/assets/exercises/incline-press-2.png'),
  ],
  'decline-press': [
    require('@/assets/exercises/decline-press-1.png'),
    require('@/assets/exercises/decline-press-2.png'),
  ],
  'chest-fly': [
    require('@/assets/exercises/chest-fly-1.png'),
    require('@/assets/exercises/chest-fly-2.png'),
  ],
  'close-grip-bench': [
    require('@/assets/exercises/close-grip-bench-1.png'),
    require('@/assets/exercises/close-grip-bench-2.png'),
  ],
  dips: [
    require('@/assets/exercises/dips-1.png'),
    require('@/assets/exercises/dips-2.png'),
  ],
  'barbell-row': [
    require('@/assets/exercises/barbell-row-1.png'),
    require('@/assets/exercises/barbell-row-2.png'),
  ],
  'seated-row': [
    require('@/assets/exercises/seated-row-1.png'),
    require('@/assets/exercises/seated-row-2.png'),
  ],
  'pull-up': [
    require('@/assets/exercises/pull-up-1.png'),
    require('@/assets/exercises/pull-up-2.png'),
  ],
  shrug: [
    require('@/assets/exercises/shrug-1.png'),
    require('@/assets/exercises/shrug-2.png'),
  ],
  'back-extension': [
    require('@/assets/exercises/back-extension-1.png'),
    require('@/assets/exercises/back-extension-2.png'),
  ],
  'overhead-press': [
    require('@/assets/exercises/overhead-press-1.png'),
    require('@/assets/exercises/overhead-press-2.png'),
  ],
  'lateral-raise': [
    require('@/assets/exercises/lateral-raise-1.png'),
    require('@/assets/exercises/lateral-raise-2.png'),
  ],
  'bicep-curl': [
    require('@/assets/exercises/bicep-curl-1.png'),
    require('@/assets/exercises/bicep-curl-2.png'),
  ],
  'hammer-curl': [
    require('@/assets/exercises/hammer-curl-1.png'),
    require('@/assets/exercises/hammer-curl-2.png'),
  ],
  'triceps-extension': [
    require('@/assets/exercises/triceps-extension-1.png'),
    require('@/assets/exercises/triceps-extension-2.png'),
  ],
  'front-squat': [
    require('@/assets/exercises/front-squat-1.png'),
    require('@/assets/exercises/front-squat-2.png'),
  ],
  'hack-squat': [
    require('@/assets/exercises/hack-squat-1.png'),
    require('@/assets/exercises/hack-squat-2.png'),
  ],
  lunge: [
    require('@/assets/exercises/lunge-1.png'),
    require('@/assets/exercises/lunge-2.png'),
  ],
  'leg-curl': [
    require('@/assets/exercises/leg-curl-1.png'),
    require('@/assets/exercises/leg-curl-2.png'),
  ],
  crunch: [
    require('@/assets/exercises/crunch-1.png'),
    require('@/assets/exercises/crunch-2.png'),
  ],
  'leg-raise': [
    require('@/assets/exercises/leg-raise-1.png'),
    require('@/assets/exercises/leg-raise-2.png'),
  ],
  'good-morning': [
    require('@/assets/exercises/good-morning-1.png'),
    require('@/assets/exercises/good-morning-2.png'),
  ],
  deadlift: [
    require('@/assets/exercises/deadlift-1.png'),
    require('@/assets/exercises/deadlift-2.png'),
  ],
}
