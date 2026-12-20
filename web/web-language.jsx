import React, { createContext, useContext, useMemo } from 'react'
import english from './translations/en.json'

function nativeEnglish(key) {
  return key.split('.').reduce((group, part) => group?.[part], english) ?? key
}

// Interpolate named values after selecting the message. Member names and other
// user content are never dictionary keys.
export function formatMessage(messages, source, values) {
  const text =
    messages && Object.hasOwn(messages, source) ? messages[source] : source
  return values && typeof text === 'string'
    ? text.replace(/\{(\w+)\}/g, (token, key) =>
        Object.hasOwn(values, key) ? String(values[key]) : token
      )
    : text
}
const defaults = {
  locale: 'en',
  native: nativeEnglish,
  translate: (source, values) => formatMessage(null, source, values),
}
const WebLanguage = createContext(defaults)
export const useWebLanguage = () => useContext(WebLanguage)

export function WebLanguageProvider({ page, children }) {
  const value = useMemo(
    () => ({
      locale: page.locale || 'en',
      native: (key) => page.language?.native?.[key] ?? nativeEnglish(key),
      translate: (source, values) =>
        formatMessage(page.language?.messages, source, values),
    }),
    [page.locale, page.language]
  )
  return (
    <WebLanguage.Provider value={value}>
      {children}
    </WebLanguage.Provider>
  )
}
