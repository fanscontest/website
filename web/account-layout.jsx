import React from 'react'
import { assetHref } from './links.mjs'

export function AccountLayout({ page, children, loading = false }) {
  return (
    <main id="main" className="wrap account-layout" tabIndex={-1}>
      <div className="account-spread">
        {loading ? <div className="account-photo" aria-hidden="true" /> : <img
          className="account-photo"
          src={assetHref('/assets/listening-club.jpg', page.offline)}
          alt=""
          fetchPriority="high"
        />}
        {children}
      </div>
    </main>
  )
}
