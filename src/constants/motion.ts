import { Easing } from 'react-native-reanimated'

// One way of moving for the whole app: things ease to a stop and stay
// there. No springs, because an overshoot on every element reads as a toy.
export const EASE_OUT = Easing.out(Easing.cubic)

/** How long something takes to arrive, in milliseconds. */
export const ARRIVE_MS = 340
/** How long something takes to leave. Shorter, so it is out of the way. */
export const LEAVE_MS = 130
