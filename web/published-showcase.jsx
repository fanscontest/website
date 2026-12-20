import React, { useState } from 'react'
import { assetHref, pageHref } from './links.mjs'
import { useWebLanguage } from './web-language'

export function PublishedShowcase({ page }) {
  const { translate: t } = useWebLanguage()
  const [index, setIndex] = useState(0)
  const gallery = page.gallery
  const items = gallery || page.reveals
  if (!items) return null
  const nextPage = page.galleryNext && (
    <a
      rel="next"
      href={
        pageHref('/contest/' + page.contestId, page.offline) +
        '?view=gallery&galleryCursor=' +
        encodeURIComponent(page.galleryNext) +
        '#showcase'
      }
    >
      {t('More entries')} →
    </a>
  )
  if (!items.length)
    return (
      <section className="panel fc-showcase" id="showcase">
        <h2>{t(gallery ? 'Contest gallery' : 'Moment reveal')}</h2>
        <p>
          {t(
            page.galleryUnavailable
              ? 'The gallery is temporarily unavailable.'
              : gallery
                ? 'No published entries on this page.'
                : 'The answer has not been released yet.'
          )}
        </p>
        {page.galleryUnavailable && (
          <a href={page.canonical + '#showcase'}>{t('Try again')}</a>
        )}
        {nextPage}
      </section>
    )
  const item = items[index]
  return (
    <section id="showcase" className="panel fc-showcase">
      <h2>
        {t(
          gallery
            ? page.sample
              ? 'Published shortlist'
              : 'Contest gallery'
            : 'Published answer'
        )}
      </h2>
      <figure>
        {gallery && item.position !== undefined ? (
          <div
            role="img"
            aria-label={item.title}
            className="fc-gallery-print"
            style={{ backgroundPositionX: item.position + '%' }}
          />
        ) : item.type === 'video' ? (
          <video
            src={item.url}
            controls
            preload="metadata"
            aria-label={t('Creative entry')}
          />
        ) : (
          <img
            src={assetHref(item.url || item.image, page.offline)}
            alt={t(gallery ? 'Creative entry' : 'Moment contest image')}
          />
        )}
        <figcaption aria-live="polite">
          {item.title ||
            item.answer ||
            t('Entry {count}', { count: index + 1 })}
        </figcaption>
      </figure>
      {items.length > 1 && (
        <div className="fc-slip-steps">
          {items.map((i, n) => (
            <button
              type="button"
              aria-pressed={index === n}
              key={n}
              onClick={() => setIndex(n)}
            >
              {i.title || String(n + 1)}
            </button>
          ))}
        </div>
      )}
      {nextPage}
    </section>
  )
}
