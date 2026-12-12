import { expect, it } from 'vitest'
import { scoreProfile } from '../src/ui/scoreProfile'

it('preserves rests and weights simultaneous attacks, including the final boundary', () => {
  const notes = [0, 8, 0].map(startTime => ({ startTime, velocity: 0.5 }))
  const bins = scoreProfile(notes, 8)
  expect(bins[0]).toBe(1)
  expect(bins.at(-1)).toBeCloseTo(Math.SQRT1_2)
  expect(bins.slice(1, -1).every(value => value === 0)).toBe(true)
})

it('returns a flat profile without NaN for empty scores and zero velocity', () => {
  expect(scoreProfile([], 0).every(value => value === 0)).toBe(true)
  expect(scoreProfile([{ startTime: 0, velocity: 0 }], 1).every(value => value === 0)).toBe(true)
})
