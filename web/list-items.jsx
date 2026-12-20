import React from 'react'
import { useWebLanguage } from './web-language'
import { contestPresentation } from './formats.mjs'

export function MemberAvatar({ name, uri, size }) {
  const initials = (name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
  return (
    <span
      aria-hidden="true"
      className="member-avatar"
      style={{ width: size, height: size }}
    >
      {uri ? <img src={uri} alt="" /> : initials}
    </span>
  )
}
export function ContestTypeBadges({ contest }) {
  const { native } = useWebLanguage()
  return (
    <small className="label">
      {native(
        contestPresentation(contest.sourceType, contest.sourceVariant).label
      )}
    </small>
  )
}
export function ContestListCard({
  contest,
  rewardFallback,
  startTime,
  verifiedIcon,
}) {
  return (
    <div className="panel contest-info">
      <ContestTypeBadges contest={contest} />
      <h3>{contest.title}</h3>
      <span>{contest.state === 'completed' ? 'Ended' : contest.state}</span>
      <p>
        {contest.sender?.displayName || contest.sender?.name}{' '}
        {contest.sender?.isOfficial && verifiedIcon}
      </p>
      <p>
        {startTime()} ·{' '}
        {contest.reward?.value && contest.reward.value !== '0'
          ? contest.reward.value
          : rewardFallback}
      </p>
    </div>
  )
}
