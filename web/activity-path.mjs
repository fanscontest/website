import { pageHref } from './links.mjs'

export function activityHref(
  view = 'schedule',
  contest,
  cursor,
  offline = false
) {
  const query = new URLSearchParams()
  if (view !== 'schedule') query.set('view', view)
  if (contest) query.set('contest', contest)
  if (cursor) query.set('cursor', cursor)
  return pageHref('/activity' + (query.size ? '?' + query : ''), offline)
}

export function calendarHref(contest) {
  const stamp = (value) =>
    new Date(value)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '')
  const begin = Date.parse(contest.start),
    end = Date.parse(contest.end)
  if (!Number.isFinite(begin) && !Number.isFinite(end)) return null
  const start = Number.isFinite(begin) ? begin : end
  const title = contest.title
    .replaceAll('\\', '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/[,;]/g, (match) => '\\' + match)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FansContest//Activity//EN',
    'BEGIN:VEVENT',
    'UID:' + contest.id + '@fanscontest.com',
    'DTSTAMP:' + stamp(Date.now()),
    'DTSTART:' + stamp(start),
  ]
  if (end > start) lines.push('DTEND:' + stamp(end))
  lines.push('SUMMARY:' + title, 'END:VEVENT', 'END:VCALENDAR')
  return (
    'data:text/calendar;charset=utf-8,' +
    encodeURIComponent(lines.join('\r\n') + '\r\n')
  )
}
