import type { SkillId } from '../../shared/schemas'
import type { TrackedStep } from './progress'

export type ScheduledStep = { skillId: SkillId, start: Date, end: Date }

/**
 * Lays the open steps out one after another at `hoursPerWeek`, starting on `start` (a local date).
 * Each step takes at least one day. Dates are whole days, so the result is stable within a day.
 */
export function scheduleSteps(steps: readonly TrackedStep[], hoursPerWeek: number, start: Date): ScheduledStep[] {
  const hoursPerDay = Math.max(hoursPerWeek, 1) / 7
  const day0 = new Date(start.getFullYear(), start.getMonth(), start.getDate())
  let offsetDays = 0
  return steps.filter(s => s.status === 'todo').map((step) => {
    const days = Math.max(1, Math.ceil(step.estimatedHours / hoursPerDay))
    const scheduled = { skillId: step.skillId, start: addDays(day0, offsetDays), end: addDays(day0, offsetDays + days - 1) }
    offsetDays += days
    return scheduled
  })
}

function addDays(date: Date, days: number): Date {
  // Calendar arithmetic, not milliseconds, so daylight-saving changes do not shift days.
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export type CalendarEvent = { uid: string, title: string, description: string, start: Date, end: Date }

/** RFC 5545 calendar with one all-day event per step (DTEND is exclusive, hence +1 day). */
export function toICalendar(events: readonly CalendarEvent[], now: Date): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//StackBridge//Learning path//EN',
    'CALSCALE:GREGORIAN',
    ...events.flatMap(event => [
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART;VALUE=DATE:${dateValue(event.start)}`,
      `DTEND;VALUE=DATE:${dateValue(addDays(event.end, 1))}`,
      `SUMMARY:${escapeText(event.title)}`,
      `DESCRIPTION:${escapeText(event.description)}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ]
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

const pad = (n: number) => String(n).padStart(2, '0')
const dateValue = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const escapeText = (text: string) => text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** Lines longer than 75 octets continue on the next line after a space. */
const encoder = new TextEncoder()
const octets = (text: string) => encoder.encode(text).length

function foldLine(line: string): string {
  const parts: string[] = []
  let rest = line
  while (octets(rest) > 75) {
    let cut = 75
    while (octets(rest.slice(0, cut)) > 75) cut--
    parts.push(rest.slice(0, cut))
    rest = ` ${rest.slice(cut)}`
  }
  parts.push(rest)
  return parts.join('\r\n')
}
