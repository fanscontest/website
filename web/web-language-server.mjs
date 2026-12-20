import translations, {
  LANGUAGE_METADATA,
} from './translations/index.js'
import mobileKeys from './locales/mobile-keys.json'
import catalogs from './locales/index.mjs'
import { localeFor } from './settings-copy.mjs'

const from = (dictionary, key) =>
  key.split('.').reduce((group, part) => group?.[part], dictionary)
const nativeKeys = [
  'contest.playingNow',
  'contest.ended',
  'contest.live',
  'contest.prize',
  'contest.whenItHappens',
  'contest.startAt',
  'contest.endAt',
  'contest.quiz',
  'contest.prediction',
  'contest.creative',
  'contest.vote',
  'contest.contest',
  'moment.title',
  'communityBoard.board',
  'communityBoard.wordChain',
  'communityBoard.wordReveal',
  'communityBoard.fansFeud',
  'creativeContest.invitedOnly',
  'creativeContest.hybridSelection',
  'creativeContest.randomSelection',
  'checkin',
  'checkin.screenTitle',
  'participationEligibility.regions',
  'participationEligibility.allowedRegionsSummary',
  'channel.fanChannelsNotEndorsed',
  'channel.contentRepresentsPersonalViews',
  'channel.weEncourageUsersToVerify',
  'channel.weAppreciateYourCooperation',
  'channel.regions',
  'space.hiddenStandings',
  'space.noMembers',
  'space.noPublic',
  'space.unofficial',
  'space.community',
  'space.information',
  'space.worldwide',
  'common.leaderboard',
  'navigation.play',
  'space.report',
  'space.reportWarning',
  'tournament.noTournamentsInChannel',
]

export function pageLanguage(tag, kind) {
  const locale = localeFor(tag)
  if (locale === 'en') return { locale, rtl: false }
  const dictionary = translations[locale]
  const messages = {}
  for (const [source, key] of Object.entries(mobileKeys)) {
    const translated = from(dictionary, key)
    if (typeof translated === 'string') messages[source] = translated
  }
  Object.assign(messages, catalogs[locale])
  const keys =
    kind === 'account'
      ? [...nativeKeys, 'static.terms', 'static.privacy', 'static.company.summary', 'common.iAccept', 'onboarding.rewardsTitle']
      : nativeKeys
  const native = Object.fromEntries(
    keys.map((key) => {
      const base = from(translations.en, key),
        value = from(dictionary, key)
      return [
        key,
        typeof base === 'object' ? { ...base, ...value } : (value ?? base),
      ]
    })
  )
  return {
    locale,
    rtl: LANGUAGE_METADATA[locale].rtl,
    language: { messages, native },
  }
}
