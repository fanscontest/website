import { useWebLanguage } from './web-language'
import React from 'react'

export function SponsorCredit({ name }) {
  const { translate } = useWebLanguage()
  return name ? (
    <small className="sponsor-credit">
      {translate('Sponsored by')} {name}
    </small>
  ) : null
}
