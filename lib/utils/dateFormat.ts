/**
 * Date formatting utilities for consistent date display across the application.
 *
 * IMPORTANT: workout dates are calendar dates (YYYY-MM-DD), not instants. They
 * must be parsed and formatted in the user's LOCAL timezone. Using `new Date(str)`
 * (which parses 'YYYY-MM-DD' as UTC midnight) or `toISOString()` (which formats in
 * UTC) shifts dates by a day for users in UTC- timezones near midnight, corrupting
 * streaks, week comparisons, and the calendar heatmap. All parsing here goes
 * through parseLocalDate, and all date-only formatting builds the string from local
 * components.
 */

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * Parses a 'YYYY-MM-DD' (or full ISO) string as LOCAL midnight.
 * Any time component is ignored — only the calendar date is used.
 */
export function parseLocalDate(date: string): Date {
  const [datePart] = date.split('T')
  const [year, month, day] = datePart.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** Normalises a Date | string to a local Date object. */
function toLocalDate(date: Date | string): Date {
  return typeof date === 'string' ? parseLocalDate(date) : date
}

/**
 * Returns a date in ISO calendar format (YYYY-MM-DD) using LOCAL components.
 */
export function toISODateString(date: Date | string): string {
  const d = toLocalDate(date)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/**
 * Returns today's date in ISO format (YYYY-MM-DD), in the local timezone.
 */
export function getTodayDate(): string {
  return toISODateString(new Date())
}

/**
 * Formats a date for short display (e.g., "Jan 15")
 * Used in workout form messages and chart X-axis
 */
export function formatDateShort(date: Date | string): string {
  return toLocalDate(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/**
 * Formats a date for full display with weekday (e.g., "Sat, Jan 15, 2026")
 * Used in history page headers
 */
export function formatDateLong(date: Date | string): string {
  return toLocalDate(date).toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

/**
 * Formats a date as relative time (e.g., "earlier today", "yesterday", "3 days ago")
 * Falls back to short format for dates older than 7 days
 */
export function formatRelativeDate(date: Date | string): string {
  const d = toLocalDate(date)
  const diffDays = daysBetween(d, new Date())

  if (diffDays === 0) return 'earlier today'
  if (diffDays === 1) return 'yesterday'
  if (diffDays > 0 && diffDays < 7) return `${diffDays} days ago`
  return formatDateShort(d)
}

/**
 * Formats a date for chart display (e.g., "Jan 15")
 * Alias for formatDateShort for semantic clarity in chart contexts
 */
export function formatDateForChart(date: Date | string): string {
  return formatDateShort(date)
}

/**
 * Formats a date for tooltip display (locale default)
 */
export function formatDateForTooltip(date: Date | string): string {
  return toLocalDate(date).toLocaleDateString()
}

/**
 * Gets a date relative to today
 * @param daysOffset - Number of days from today (negative for past, positive for future)
 */
export function getDateRelativeToToday(daysOffset: number): string {
  const date = new Date()
  date.setDate(date.getDate() + daysOffset)
  return toISODateString(date)
}

/**
 * Calculates the number of whole calendar days between two dates.
 * Compares local midnights so DST transitions don't cause off-by-one.
 */
export function daysBetween(start: Date | string, end: Date | string): number {
  const startDate = toLocalDate(start)
  const endDate = toLocalDate(end)
  // Normalise to local midnight before diffing to avoid DST / time-of-day drift.
  const startMidnight = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
  const endMidnight = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate())
  return Math.round((endMidnight.getTime() - startMidnight.getTime()) / (1000 * 60 * 60 * 24))
}

/**
 * Checks if a date is today (local calendar date)
 */
export function isToday(date: Date | string): boolean {
  return toLocalDate(date).toDateString() === new Date().toDateString()
}
