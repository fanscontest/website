'use client'
import { useEffect, useState } from 'react'

export function ContestTime({ start, end }: { start?: string; end?: string }) {
  const [local, setLocal] = useState(false)
  useEffect(() => setLocal(true), [])
  const options = local ? {} : { timeZone: 'UTC' }
  const locale = local ? navigator.language : 'en-GB'
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    ...options,
  })
  const time = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    ...options,
  })
  const zone = new Intl.DateTimeFormat(locale, {
    timeZoneName: 'short',
    ...options,
  })
  const valid = (value?: string) =>
    value && Number.isFinite(Date.parse(value)) ? new Date(value) : undefined
  const first = valid(start),
    last = valid(end)
  const anchor = first ?? last
  if (!anchor) return null
  let label =
    (first ? '' : 'Ends ') + date.format(anchor) + ' · ' + time.format(anchor)
  if (first && last)
    label +=
      ' – ' +
      (date.format(first) === date.format(last)
        ? ''
        : date.format(last) + ' · ') +
      time.format(last)
  const suffix = zone
    .formatToParts(last ?? anchor)
    .find((x) => x.type === 'timeZoneName')?.value
  return (
    <time dateTime={anchor.toISOString()}>
      {label} {suffix}
    </time>
  )
}
