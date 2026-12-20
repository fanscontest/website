import { useWebLanguage } from './web-language'
import React from 'react'
import { Artwork } from './artwork'
import { pageHref, assetHref } from './links.mjs'

export function EventTime({ value, fallback }) {
  const { locale } = useWebLanguage()
  const date = new Date(value ?? '')
  if (!Number.isFinite(date.getTime())) return fallback ?? null
  return (
    <time dateTime={date.toISOString()}>
      {new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
        timeZone: 'UTC',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date)}{' '}
      UTC
    </time>
  )
}

export function ActivityList({ rows, offline }) {
  return (
    <ul>
      {rows.map((item) => (
        <li key={item.id}>
          <div className="feed-story">
            <Artwork
              className="feed-image"
              src={assetHref(item.image, offline)}
            />
            <div>
              {item.path ? (
                <a href={pageHref(item.path, offline)}>{item.title}</a>
              ) : (
                <strong>{item.title}</strong>
              )}
              {item.description && <p>{item.description}</p>}
            </div>
          </div>
          <EventTime value={item.date} />
        </li>
      ))}
    </ul>
  )
}
