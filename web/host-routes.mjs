import { hostFormats } from './hosting-formats.mjs'
const routes = new Map([
  ['/activity/jury', ['Jury invitations']],
  ['/host/library', ['Content library']],
  ['/host', ['Host a contest']],
  ['/host/new/prediction', ['Host a Prediction']],
  ['/host/new/code-swap', ['Host a Code Swap']],
  ['/host/slips', ['Prediction slips']],
  ['/host/events', ['My events', 'events']],
  ['/host/events/new', ['Create an event', 'events/new']],
  ['/host/board-review', ['Review word boards', 'board-review']],
  ['/host/sponsorships', ['Sponsorships', 'sponsorships']],
  ['/host/approvals', ['Pending approvals', 'approvals']],
  ['/host/overview', ['Creator overview', 'overview']],
])
for (const [slug, format] of Object.entries(hostFormats)) {
  routes.set('/host/new/' + slug, ['Host ' + format.name])
}
export function hostPage(path) {
  const tournament =
    /^\/tournaments(?:\/(?:space\/([\w-]{1,150})|([\w-]{1,150})))?$/.exec(path)
  if (tournament) {
    const [, space, record] = tournament
    const title = space
      ? 'Space tournaments'
      : record === 'new'
        ? 'Create a tournament'
        : record
          ? 'Tournament'
          : 'My tournaments'
    return {
      kind: 'host',
      path,
      title,
      description: title,
      tournament: true,
      tournamentSpace: space,
      record,
    }
  }
  let [title, operation] = routes.get(path) || []
  let id, record
  if (!title) {
    const event = /^\/host\/(events|approvals)\/([\w-]{1,150})$/.exec(path)
    const contest = /^\/host\/contests\/([\w-]{1,150})(\/winners)?$/.exec(path)
    if (event) {
      operation = event[1]
      record = event[2]
      title = operation === 'events' ? 'Event details' : 'Review result'
    } else if (contest?.[2]) {
      operation = 'winners'
      record = contest[1]
      title = 'Winners and rewards'
    } else if (contest) {
      id = contest[1]
      title = 'Manage contest'
    } else return null
  }
  return {
    kind: 'host',
    path,
    title,
    description: title,
    id,
    operation,
    record,
  }
}
