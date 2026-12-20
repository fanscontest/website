import { pageHref } from './links.mjs'
import { returnPath } from './account-routes.mjs'

export function accountHref(path, page) {
  const next =
    page.next ??
    returnPath(
      new URL(page.canonical).pathname + new URL(page.canonical).search
    )
  return (
    pageHref(path, page.offline) +
    (!page.offline && next !== '/' ? '?next=' + encodeURIComponent(next) : '')
  )
}
