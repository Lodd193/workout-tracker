import { describe, it, expect } from 'vitest'
import {
  parseLocalDate,
  toISODateString,
  getTodayDate,
  daysBetween,
  isToday,
} from '@/lib/utils/dateFormat'

describe('dateFormat — local calendar semantics', () => {
  describe('parseLocalDate', () => {
    it('parses YYYY-MM-DD as local midnight (not UTC)', () => {
      const d = parseLocalDate('2026-01-15')
      expect(d.getFullYear()).toBe(2026)
      expect(d.getMonth()).toBe(0) // January
      expect(d.getDate()).toBe(15)
      expect(d.getHours()).toBe(0)
    })

    it('ignores any time component', () => {
      const d = parseLocalDate('2026-07-04T23:59:59')
      expect(d.getFullYear()).toBe(2026)
      expect(d.getMonth()).toBe(6)
      expect(d.getDate()).toBe(4)
    })
  })

  describe('toISODateString', () => {
    // A Date constructed at local 00:30 serializes to the PREVIOUS UTC day in
    // any UTC- timezone. Asserting the local day proves we are not using UTC.
    it('formats a Date using its local calendar day', () => {
      expect(toISODateString(new Date(2026, 0, 15, 0, 30))).toBe('2026-01-15')
    })

    it('round-trips a date string unchanged', () => {
      expect(toISODateString('2026-01-15')).toBe('2026-01-15')
    })

    it('zero-pads month and day', () => {
      expect(toISODateString(new Date(2026, 2, 5, 12, 0))).toBe('2026-03-05')
    })
  })

  describe('getTodayDate', () => {
    it("returns today's local calendar date", () => {
      const now = new Date()
      const expected = toISODateString(now)
      expect(getTodayDate()).toBe(expected)
      expect(getTodayDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    })

    it('is recognised as today', () => {
      expect(isToday(getTodayDate())).toBe(true)
    })
  })

  describe('daysBetween', () => {
    it('counts whole calendar days between date strings', () => {
      expect(daysBetween('2026-01-01', '2026-01-08')).toBe(7)
    })

    it('returns 1 across a spring-forward DST boundary (23h day)', () => {
      // UK clocks go forward on 2026-03-29; a naive hours/24 floor would give 0.
      expect(daysBetween('2026-03-29', '2026-03-30')).toBe(1)
    })

    it('is zero for the same day', () => {
      expect(daysBetween('2026-01-15', '2026-01-15')).toBe(0)
    })
  })
})
