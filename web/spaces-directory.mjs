// Discovery topics are a tenant presentation choice. Hosts' explicit topics
// take precedence; keyword matches only use the public Space name.
const topics = {
  Music: /\b(music|afrobeats?|records?|listening|jazz|albums?)\b/i,
  Football: /\b(football|soccer|matchday|premier league)\b/i,
  Photography: /\b(photography|photos?|camera|one frame)\b/i,
  Film: /\b(film|cinema|movies?|nollywood|bollywood)\b/i,
  Art: /\b(art|sketch\w*|paint\w*|illustration)\b/i,
}
export const interests = Object.keys(topics)
export function spaceTopics(space) {
  const supplied = Array.isArray(space.topics)
    ? space.topics.filter((t) => typeof t === 'string')
    : []
  return interests.filter((key) =>
    supplied.length
      ? supplied.some((t) => t.toLowerCase() === key.toLowerCase())
      : topics[key].test(space.name)
  )
}
export function directoryOptions(params) {
  const q = (params.get('q') || '').trim()
  const region = (params.get('region') || 'NG').toUpperCase()
  const interest = params.get('interest') || ''
  const cursor = params.get('cursor') || ''
  const problem =
    q.length > 120 ||
    cursor.length > 2048 ||
    (region !== 'WORLD' && !/^[A-Z]{2}$/.test(region)) ||
    (interest && !interests.includes(interest))
  return { q, region, interest, cursor, problem }
}
export function matchingSpace(space, { q, interest }) {
  const term = q.toLocaleLowerCase()
  return (
    (!interest || spaceTopics(space).includes(interest)) &&
    (!term ||
      [space.name, space.code].some((text) =>
        text?.toLocaleLowerCase().includes(term)
      ))
  )
}
export function sampleDirectory(spaces, options) {
  return spaces.filter(
    (space) =>
      (!space.regionCodes.length ||
        space.regionCodes.includes(options.region)) &&
      matchingSpace(space, options)
  )
}
export function directoryQuery(
  { q, region, interest, cursor },
  tab = 'discover'
) {
  const params = new URLSearchParams({ tab })
  if (q) params.set('q', q)
  if (region) params.set('region', region)
  if (interest) params.set('interest', interest)
  if (cursor) params.set('cursor', cursor)
  return '?' + params
}
