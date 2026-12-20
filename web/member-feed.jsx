import { useEffect, useState } from 'react'
import { connect } from './space-membership'

// null leaves the server-rendered public feed visible to signed-out visitors.
export function useMemberFeed(config, cursor, limit) {
  const [feed, setFeed] = useState(null)
  useEffect(() => {
    let active = true,
      unsubscribe,
      revision = 0
    setFeed(null)
    if (!config) return
    connect(config)
      .then((session) => {
        if (!active) return
        unsubscribe = session.authChanges(async (user) => {
          const current = ++revision
          if (!user) {
            setFeed(null)
            return
          }
          setFeed({ rows: [], loading: true })
          try {
            const result = await session.feed(user, cursor, limit)
            if (active && revision === current) setFeed(result)
          } catch {
            if (active && revision === current)
              setFeed({ rows: [], unavailable: true })
          }
        })
      })
      .catch(() => {})
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [config, cursor, limit])
  return feed
}
