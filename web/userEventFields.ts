type ConfigField = {
  key: string
  labelKey: string
  placeholderKey: string
  required?: boolean
}

export const EVENT_FIELDS: Record<string, ConfigField[]> = {
  football: [
    { key: 'home_team', labelKey: 'userEvents.fields.homeTeam', placeholderKey: 'userEvents.placeholders.homeTeam', required: true },
    { key: 'away_team', labelKey: 'userEvents.fields.awayTeam', placeholderKey: 'userEvents.placeholders.awayTeam', required: true },
    { key: 'competition', labelKey: 'userEvents.fields.competition', placeholderKey: 'userEvents.placeholders.competition' },
    { key: 'venue', labelKey: 'userEvents.fields.venue', placeholderKey: 'userEvents.placeholders.venue' },
  ],
  basketball: [
    { key: 'home_team', labelKey: 'userEvents.fields.homeTeam', placeholderKey: 'userEvents.placeholders.homeTeam', required: true },
    { key: 'away_team', labelKey: 'userEvents.fields.awayTeam', placeholderKey: 'userEvents.placeholders.awayTeam', required: true },
    { key: 'competition', labelKey: 'userEvents.fields.competition', placeholderKey: 'userEvents.placeholders.competition' },
    { key: 'venue', labelKey: 'userEvents.fields.venue', placeholderKey: 'userEvents.placeholders.venue' },
  ],
  tennis: [
    { key: 'player1', labelKey: 'userEvents.fields.playerOne', placeholderKey: 'userEvents.placeholders.playerOne', required: true },
    { key: 'player2', labelKey: 'userEvents.fields.playerTwo', placeholderKey: 'userEvents.placeholders.playerTwo', required: true },
    { key: 'competition', labelKey: 'userEvents.fields.competition', placeholderKey: 'userEvents.placeholders.competition' },
    { key: 'venue', labelKey: 'userEvents.fields.venue', placeholderKey: 'userEvents.placeholders.venue' },
    { key: 'tournament', labelKey: 'userEvents.fields.tournament', placeholderKey: 'userEvents.placeholders.tournament' },
  ],
  'awards.single_winner': [
    { key: 'award_name', labelKey: 'userEvents.fields.awardName', placeholderKey: 'userEvents.placeholders.awardName', required: true },
    { key: 'year', labelKey: 'userEvents.fields.year', placeholderKey: 'userEvents.placeholders.year' },
    { key: 'category', labelKey: 'userEvents.fields.category', placeholderKey: 'userEvents.placeholders.category' },
  ],
}

export const USER_EVENT_CATEGORIES = [
  { value: 'sports', labelKey: 'userEvents.categories.sports' },
  { value: 'awards', labelKey: 'userEvents.categories.awards' },
  { value: 'politics', labelKey: 'userEvents.categories.politics' },
  { value: 'finance', labelKey: 'userEvents.categories.finance' },
  { value: 'other', labelKey: 'userEvents.categories.other' },
]
