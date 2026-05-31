import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { WorkoutLog } from '@/lib/types'

// Module-level dataset the mocked Supabase client resolves to. Vitest allows
// `mock`-prefixed names to be referenced inside the hoisted vi.mock factory.
let mockData: unknown[] = []
let mockError: unknown = null

vi.mock('@/lib/supabase', () => {
  // A thenable query builder: every chainable method returns the builder, and
  // awaiting it resolves to { data, error } read lazily at resolution time.
  const makeBuilder = () => {
    const builder: Record<string, unknown> = {}
    const methods = ['select', 'eq', 'order', 'limit', 'update', 'delete', 'insert']
    for (const m of methods) builder[m] = () => builder
    builder.then = (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve({ data: mockData, error: mockError }).then(onFulfilled, onRejected)
    return builder
  }
  return { supabase: { from: () => makeBuilder() } }
})

import {
  calculate1RM,
  calculate1RMHistoryFromLogs,
  calculateProgressRateFromHistory,
  fetchAnalyticsSummary,
  fetchWeekComparison,
  fetchPersonalRecords,
  fetchVolumeProgression,
  type OneRMDataPoint,
} from '@/lib/api/analytics'

// ---- helpers -------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0')
/** Local YYYY-MM-DD for `n` days before today (timezone-safe). */
function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

let nextId = 1
function log(overrides: Partial<WorkoutLog>): WorkoutLog {
  return {
    id: nextId++,
    date: daysAgo(0),
    workout_type: 'chest_upper',
    exercise_name: 'Bench Press',
    set_number: 1,
    weight_kg: 100,
    reps: 5,
    created_at: new Date().toISOString(),
    ...overrides,
  }
}

beforeEach(() => {
  mockData = []
  mockError = null
  nextId = 1
})

// ---- pure math -----------------------------------------------------------

describe('calculate1RM (Epley)', () => {
  it('returns the weight unchanged for a single rep', () => {
    expect(calculate1RM(100, 1)).toBe(100)
  })

  it('applies the Epley formula for 2-12 reps', () => {
    // 100 * (1 + 5/30) = 116.666...
    expect(calculate1RM(100, 5)).toBeCloseTo(116.67, 1)
    // 100 * (1 + 10/30) = 133.33
    expect(calculate1RM(100, 10)).toBeCloseTo(133.33, 1)
  })

  it('caps at the raw weight beyond 12 reps (formula unreliable)', () => {
    expect(calculate1RM(100, 20)).toBe(100)
  })
})

describe('calculate1RMHistoryFromLogs', () => {
  it('returns an empty array when the exercise has no logs', () => {
    expect(calculate1RMHistoryFromLogs([log({ exercise_name: 'Squat' })], 'Bench Press')).toEqual([])
  })

  it('picks the best set per date and sorts ascending by date', () => {
    const logs: WorkoutLog[] = [
      log({ date: daysAgo(2), weight_kg: 100, reps: 5 }), // 1RM ~116.7
      log({ date: daysAgo(2), weight_kg: 110, reps: 3 }), // 1RM ~121 (best for the day)
      log({ date: daysAgo(0), weight_kg: 120, reps: 2 }),
    ]
    const history = calculate1RMHistoryFromLogs(logs, 'Bench Press')

    expect(history).toHaveLength(2)
    // ascending by date
    expect(new Date(history[0].date).getTime()).toBeLessThan(new Date(history[1].date).getTime())
    // best set of the first day was 110x3, not 100x5
    expect(history[0].actualWeight).toBe(110)
    expect(history[0].actualReps).toBe(3)
  })

  it('ignores logs for other exercises', () => {
    const logs: WorkoutLog[] = [
      log({ exercise_name: 'Bench Press', weight_kg: 100, reps: 5 }),
      log({ exercise_name: 'Squat', weight_kg: 200, reps: 5 }),
    ]
    const history = calculate1RMHistoryFromLogs(logs, 'Bench Press')
    expect(history).toHaveLength(1)
    expect(history[0].actualWeight).toBe(100)
  })
})

describe('calculateProgressRateFromHistory', () => {
  const point = (date: string, oneRM: number): OneRMDataPoint => ({
    date,
    estimated1RM: oneRM,
    actualWeight: oneRM,
    actualReps: 1,
    displayDate: date,
  })

  it('returns a plateau with zeros for fewer than two points', () => {
    const result = calculateProgressRateFromHistory([point(daysAgo(1), 100)], 30)
    expect(result).toEqual({ absolute: 0, percentage: 0, trend: 'Plateau', weeklyRate: 0 })
  })

  it('detects a gaining trend with positive absolute change', () => {
    const history = [point(daysAgo(6), 100), point(daysAgo(3), 105), point(daysAgo(0), 110)]
    const result = calculateProgressRateFromHistory(history, 30)
    expect(result.trend).toBe('Gaining')
    expect(result.absolute).toBeCloseTo(10, 1)
    expect(result.percentage).toBeCloseTo(10, 1)
  })

  it('detects a declining trend', () => {
    const history = [point(daysAgo(6), 110), point(daysAgo(3), 105), point(daysAgo(0), 100)]
    const result = calculateProgressRateFromHistory(history, 30)
    expect(result.trend).toBe('Declining')
    expect(result.absolute).toBeCloseTo(-10, 1)
  })

  it('reports a plateau when 1RM is flat', () => {
    const history = [point(daysAgo(6), 100), point(daysAgo(3), 100), point(daysAgo(0), 100)]
    expect(calculateProgressRateFromHistory(history, 30).trend).toBe('Plateau')
  })
})

// ---- streaks (timezone-sensitive) ---------------------------------------

describe('fetchAnalyticsSummary - streaks', () => {
  it('counts an active streak of consecutive days ending today', async () => {
    mockData = [
      log({ date: daysAgo(0) }),
      log({ date: daysAgo(1) }),
      log({ date: daysAgo(2) }),
    ]
    const summary = await fetchAnalyticsSummary()
    expect(summary.totalWorkouts).toBe(3)
    expect(summary.currentStreak).toBe(3)
    expect(summary.longestStreak).toBe(3)
  })

  it('treats a streak that ended days ago as not current', async () => {
    mockData = [
      log({ date: daysAgo(5) }),
      log({ date: daysAgo(6) }),
      log({ date: daysAgo(7) }),
    ]
    const summary = await fetchAnalyticsSummary()
    expect(summary.longestStreak).toBe(3)
    expect(summary.currentStreak).toBe(0) // last workout was 5 days ago
  })

  it('breaks the streak across a gap day', async () => {
    mockData = [
      log({ date: daysAgo(0) }),
      log({ date: daysAgo(1) }),
      // gap at day 2
      log({ date: daysAgo(3) }),
    ]
    const summary = await fetchAnalyticsSummary()
    expect(summary.currentStreak).toBe(2) // today + yesterday
  })
})

// ---- week-over-week buckets ---------------------------------------------

describe('fetchWeekComparison', () => {
  it('buckets today into this week and the same weekday last week into last week', async () => {
    mockData = [
      log({ date: daysAgo(0), weight_kg: 100, reps: 10 }), // this week, vol 1000
      log({ date: daysAgo(7), weight_kg: 80, reps: 10 }), // exactly one week ago -> last week, vol 800
    ]
    const cmp = await fetchWeekComparison()
    expect(cmp.thisWeek.workoutDays).toBe(1)
    expect(cmp.lastWeek.workoutDays).toBe(1)
    expect(cmp.thisWeek.totalVolume).toBe(1000)
    expect(cmp.lastWeek.totalVolume).toBe(800)
    expect(cmp.changes.volume.absolute).toBe(200)
  })
})

// ---- personal records & volume ------------------------------------------

describe('fetchPersonalRecords', () => {
  it('returns the max-weight set per exercise, sorted by weight descending', async () => {
    mockData = [
      log({ exercise_name: 'Bench Press', weight_kg: 100, reps: 5, date: daysAgo(3) }),
      log({ exercise_name: 'Bench Press', weight_kg: 110, reps: 3, date: daysAgo(1) }),
      log({ exercise_name: 'Squat', weight_kg: 150, reps: 5, date: daysAgo(2) }),
    ]
    const prs = await fetchPersonalRecords()
    expect(prs).toHaveLength(2)
    // sorted by max weight desc -> Squat (150) first
    expect(prs[0].exercise_name).toBe('Squat')
    expect(prs[0].max_weight).toBe(150)
    const bench = prs.find((p) => p.exercise_name === 'Bench Press')!
    expect(bench.max_weight).toBe(110)
    expect(bench.reps_at_max).toBe(3)
  })

  it('excludes cardio (weightless) rows from the weight-based PR list', async () => {
    mockData = [
      log({ exercise_name: 'Bench Press', workout_type: 'chest_upper', weight_kg: 100, reps: 5 }),
      // cardio: duration in reps, weight_kg 0 -> must not appear as a 0kg PR
      log({ exercise_name: 'Run', workout_type: 'cardio', weight_kg: 0, reps: 30 }),
    ]
    const prs = await fetchPersonalRecords()
    expect(prs).toHaveLength(1)
    expect(prs[0].exercise_name).toBe('Bench Press')
    expect(prs.some((p) => p.exercise_name === 'Run')).toBe(false)
  })
})

describe('fetchVolumeProgression', () => {
  it('sums weight x reps per date', async () => {
    mockData = [
      log({ date: daysAgo(1), weight_kg: 100, reps: 5 }), // 500
      log({ date: daysAgo(1), weight_kg: 100, reps: 5 }), // 500 -> 1000 that day
      log({ date: daysAgo(0), weight_kg: 50, reps: 10 }), // 500
    ]
    const vol = await fetchVolumeProgression()
    expect(vol).toHaveLength(2)
    const byDate = Object.fromEntries(vol.map((v) => [v.date, v.totalVolume]))
    expect(byDate[daysAgo(1)]).toBe(1000)
    expect(byDate[daysAgo(0)]).toBe(500)
  })
})
