import { describe, expect, it } from 'vitest'
import { scheduleSteps, toICalendar } from '../../server/domain/schedule'
import type { TrackedStep } from '../../server/domain/progress'

const step = (skillId: number, estimatedHours: number, status: 'todo' | 'done' = 'todo'): TrackedStep =>
  ({ skillId, fromLevel: 0, toLevel: 3, estimatedHours, dependsOn: [], source: 'template', reason: 'test', status })

describe('scheduleSteps', () => {
  it('lays open steps end to end at the weekly pace', () => {
    const start = new Date(2026, 11, 7) // Mon 7 Dec 2026, local time
    const plan = scheduleSteps([step(1, 10, 'done'), step(2, 14), step(3, 1)], 7, start)
    expect(plan.map(p => p.skillId)).toEqual([2, 3])
    expect(plan[0]).toMatchObject({ start: new Date(2026, 11, 7), end: new Date(2026, 11, 20) }) // 14 h at 1 h/day
    expect(plan[1]).toMatchObject({ start: new Date(2026, 11, 21), end: new Date(2026, 11, 21) }) // at least a day
  })
})

describe('toICalendar', () => {
  it('writes all-day events with an exclusive end, escaped and folded', () => {
    const ics = toICalendar([{
      uid: 'u1',
      title: 'Learn Node.js, part 1; basics',
      description: 'x'.repeat(100),
      start: new Date(2026, 11, 7),
      end: new Date(2026, 11, 20),
    }], new Date(Date.UTC(2026, 11, 4, 9, 0, 0)))
    expect(ics).toContain('DTSTART;VALUE=DATE:20261207\r\n')
    expect(ics).toContain('DTEND;VALUE=DATE:20261221\r\n')
    expect(ics).toContain(String.raw`SUMMARY:Learn Node.js\, part 1\; basics`)
    expect(ics).toContain('DTSTAMP:20261204T090000Z')
    expect(ics.split('\r\n').every(line => line.length <= 75)).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })
})
