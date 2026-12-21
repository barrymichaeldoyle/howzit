import { describe, expect, it } from 'vitest'
import { minutesCovered, nightShape, type SleepSample } from './sleep'

const at = (hour: number, minute = 0) => (hour * 60 + minute) * 60_000

describe('minutesCovered', () => {
  it('adds spans that do not touch', () => {
    expect(
      minutesCovered([
        { start: at(23), end: at(25) },
        { start: at(26), end: at(30) },
      ]),
    ).toBe(360)
  })

  it('counts an overlap once', () => {
    expect(
      minutesCovered([
        { start: at(23), end: at(30) },
        { start: at(24), end: at(26) },
        { start: at(29), end: at(31) },
      ]),
    ).toBe(480)
  })

  it('ignores empty and backwards spans', () => {
    expect(minutesCovered([{ start: at(5), end: at(5) }])).toBe(0)
    expect(minutesCovered([{ start: at(6), end: at(5) }])).toBe(0)
  })
})

const watch = (
  start: number,
  end: number,
  kind: SleepSample['kind'] = 'asleep',
): SleepSample => ({ start, end, kind, staged: true, source: 'watch' })
const phone = (start: number, end: number): SleepSample => ({
  start,
  end,
  kind: 'asleep',
  staged: false,
  source: 'phone',
})

describe('nightShape', () => {
  it('is null with no sleep', () => {
    expect(nightShape([])).toBeNull()
    expect(nightShape([watch(at(23), at(24), 'awake')])).toBeNull()
  })

  it('merges overlapping spans from one kind of source', () => {
    expect(
      nightShape([phone(at(23), at(27)), phone(at(26), at(30, 30))]),
    ).toEqual({ start: at(23), end: at(30, 30), awakeMinutes: 0, wakeCount: 0 })
  })

  it('counts gaps between asleep spans as awake when there is no awake data', () => {
    expect(
      nightShape([
        phone(at(23, 10), at(25)),
        phone(at(25, 40), at(27)),
        phone(at(27, 20), at(30, 40)),
      ]),
    ).toEqual({
      start: at(23, 10),
      end: at(30, 40),
      awakeMinutes: 60,
      wakeCount: 2,
    })
  })

  it('does not count a short gap as a wake-up', () => {
    expect(
      nightShape([phone(at(23), at(26)), phone(at(26, 3), at(30))]),
    ).toEqual({ start: at(23), end: at(30), awakeMinutes: 3, wakeCount: 0 })
  })

  it('reads awake samples where the watch writes them', () => {
    expect(
      nightShape([
        watch(at(22, 50), at(23), 'awake'),
        watch(at(23), at(25)),
        watch(at(25), at(25, 20), 'awake'),
        watch(at(25, 20), at(28)),
        watch(at(28), at(28, 2), 'awake'),
        watch(at(28, 2), at(30, 30)),
        // Getting up: after the last sleep, so not a wake-up.
        watch(at(30, 30), at(31), 'awake'),
      ]),
    ).toEqual({
      start: at(23),
      end: at(30, 30),
      awakeMinutes: 22,
      wakeCount: 1,
    })
  })

  it('prefers the watch over a phone that fills the gaps', () => {
    expect(
      nightShape([
        phone(at(22, 30), at(30, 45)),
        watch(at(23), at(26)),
        watch(at(26), at(26, 40), 'awake'),
        watch(at(26, 40), at(30, 30)),
      ]),
    ).toEqual({
      start: at(23),
      end: at(30, 30),
      awakeMinutes: 40,
      wakeCount: 1,
    })
  })

  it('leaves out an evening nap', () => {
    expect(
      nightShape([phone(at(18, 30), at(19, 15)), phone(at(23), at(30))]),
    ).toEqual({ start: at(23), end: at(30), awakeMinutes: 0, wakeCount: 0 })
  })
})
