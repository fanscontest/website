import React from 'react'

export function FormatMark({ type }) {
  return <span aria-hidden="true" className={'format-mark format-' + type}><i /></span>
}
