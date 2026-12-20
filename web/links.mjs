// Preserve the original sample filenames so existing bookmarks still work.
export function pageHref(path, offline) {
  if (!offline) return path === '/' ? '/home' : path
  if (path === '/activity?view=history') return './activity-history.html'
  if (path === '/') return './index.html'
  if (path === '/contest/afrobeats') return './contest.html'
  if (path === '/channel/lagos-listening-club') return './space.html'
  return './' + path.slice(1).replaceAll('/', '-') + '.html'
}

export function assetHref(url, offline) {
  return offline && url?.startsWith('/assets/') ? '.' + url : url
}
