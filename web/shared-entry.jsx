import React, { useEffect, useState } from 'react'
import { CommunityPage } from './community-page'

function Entry({ page, user, session }) {
  const [data, setData] = useState(null),
    [error, setError] = useState('')
  useEffect(() => {
    let active = true
    session
      .sharedEntry(user, page.shareKind, page.id)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [user, session, page])
  if (!data)
    return <p role={error ? 'alert' : 'status'}>{error || 'Loading entry…'}</p>
  return (
    <article className="panel settings-panel">
      <p className="label">{page.title}</p>
      <h1>{data.title}</h1>
      <p>{data.name}</p>
      {data.group && <p>Group {data.group}</p>}
      {data.score != null && (
        <p>
          <strong>{data.score} points</strong>
          {data.rank > 0 && ' · Place ' + data.rank}
        </p>
      )}
      {data.events?.map((e, i) => (
        <section key={i}>
          <h2>{e.event_name}</h2>
          <dl>
            {e.items?.map((p, j) => (
              <React.Fragment key={j}>
                <dt>{p.label}</dt>
                <dd>{p.prediction}</dd>
              </React.Fragment>
            ))}
          </dl>
        </section>
      ))}
      {data.media &&
        (data.media.type === 'image' ? (
          <img src={data.media.url} alt="Submitted entry" />
        ) : (
          <a href={data.media.url}>View submitted media</a>
        ))}
      <a className="button" href={'/contest/' + data.id}>
        Contest details
      </a>
    </article>
  )
}
export function SharedEntry({ page }) {
  return <CommunityPage page={page} MemberContent={Entry} />
}
