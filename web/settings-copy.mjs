// Loaded by the server bundle. Only the selected page's copy goes into HTML.
import { hostFormats } from './hosting-formats.mjs'
import translations, { LANGUAGE_METADATA } from './translations/index.js'

const guideLabels = {
  quiz: ['contest', 'quiz'],
  moment: ['moment', 'title'],
  prediction: ['contest', 'prediction'],
  creative: ['contest', 'creative'],
  'code-swap': ['checkin', 'screenTitle'],
  'word-chain': ['communityBoard', 'wordChain'],
  'word-reveal': ['communityBoard', 'wordReveal'],
}

function supportedLocale(code) {
  const base = String(code || '')
    .toLowerCase()
    .split(/[-_]/)[0]
  return Object.keys(LANGUAGE_METADATA).find(
    (tag) => tag.split('-')[0] === base
  )
}
export const localeFor = (code) => supportedLocale(code) || 'en'

export function browserLocale(headers = {}) {
  const cookie = /(?:^|;\s*)fc_locale=([a-zA-Z-]+)(?:;|$)/.exec(
    headers.cookie || ''
  )
  const saved = supportedLocale(cookie?.[1])
  if (saved) return saved
  const preferences = (headers['accept-language'] || '')
    .split(',')
    .map((entry) => {
      const [tag, quality] = entry.trim().split(/;\s*q=/i)
      return {
        locale: supportedLocale(tag),
        quality: quality === undefined ? 1 : Number(quality),
      }
    })
  return (
    preferences
      .filter((p) => p.locale && p.quality > 0 && p.quality <= 1)
      .sort((a, b) => b.quality - a.quality)[0]?.locale || 'en'
  )
}

export function settingsCopy(view, locale) {
  const t = translations[locale] ?? translations.en,
    en = translations.en
  const from = (group, key, fallback) =>
    t[group]?.[key] ?? en[group]?.[key] ?? fallback
  const names = {
    account: from('settings', 'settings', 'Settings'),
    profile: from('settings', 'basicDetails', 'Profile'),
    region: [
      from('country', 'selectRegion', 'Region'),
      from('settings', 'language', 'Language'),
    ].join(' · '),
    rewards: from('settings', 'rewardSettings', 'Reward settings'),
    delete: from('settings', 'deleteAccount', 'Delete account'),
    preferences: from(
      'settings',
      'pushNotificationPreferences',
      'Notification preferences'
    ),
    inbox: from('settings', 'notifications', 'Notifications'),
    message: from('settings', 'notifications', 'Notifications'),
    help: from('common', 'help', 'Help'),
    guide: from('participationGuide', 'title', 'Participation guide'),
    rules: from('common', 'rules', 'Rules'),
    privacy: from('common', 'privacyPolicy', 'Privacy policy'),
    terms: from('common', 'termsOfService', 'Terms of service'),
    support: from('common', 'contactUs', 'Contact support'),
  }
  const copy = {
    ...en.settings,
    ...t.settings,
    save: from('common', 'save', 'Save'),
    other: from('common', 'other', 'Other'),
    confirm: from('common', 'confirm', 'Confirm'),
    displayName: from('auth', 'displayName', 'Display name'),
    firstName: from('settings', 'firstName', 'First name'),
    lastName: from('settings', 'lastName', 'Last name'),
    organization: from('settings', 'organization', 'Organization'),
    phone: from('settings', 'phone', 'Phone'),
    country: from('country', 'selectCountry', 'Select Country'),
    logout: from('auth', 'logout', 'Log out'),
    password: from('auth', 'password', 'Password'),
  }
  return {
    title: names[view],
    names,
    copy,
    locale,
    rtl: LANGUAGE_METADATA[locale]?.rtl === true,
    languages:
      view === 'region'
        ? Object.values(LANGUAGE_METADATA).map(({ code, nativeName }) => ({
            code,
            name: nativeName,
          }))
        : undefined,
    article:
      view === 'guide'
        ? Object.entries(hostFormats).map(([slug, format]) => {
            return {
              slug,
              name: from(...guideLabels[slug], format.name),
              ...en.contestGuides[slug],
              ...t.contestGuides?.[slug],
              winningLabel: from('contestGuides', 'winning'),
              hostLabel: from('contestGuides', 'host'),
            }
          })
        : ['rules', 'terms', 'privacy'].includes(view)
          ? (t.static?.[view] ?? en.static[view])
          : undefined,
  }
}
