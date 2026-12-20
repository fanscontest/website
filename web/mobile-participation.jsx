import { useWebLanguage } from './web-language'
import React from 'react'
import { mobileReason } from './contest-availability.mjs'

export function MobileParticipation({ contest, compact = false, member }) {
  const { translate } = useWebLanguage()
  const reason = mobileReason(contest.sourceType, contest.sourceVariant)
  if (!reason) return null
  const finished = ['closed', 'completed', 'cancelled', 'judging'].includes(
    contest.state
  )
  const href = finished
    ? member
      ? '/activity?view=results&contest=' + encodeURIComponent(contest.id)
      : '/scoreboard/' + contest.id
    : 'com.fanscontest://contest/' + contest.id
  const action = (
    <a href={href}>{translate(finished ? 'View standings' : reason)}</a>
  )
  return compact ? (
    <small className="entry-note">
      {translate(finished ? 'View standings' : reason)}
    </small>
  ) : (
    <p className="panel contest-info mobile-participation">{action}</p>
  )
}
