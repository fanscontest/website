export const settingsRoutes = new Map([
  ['/settings', 'account'],
  ['/settings/profile', 'profile'],
  ['/settings/region', 'region'],
  ['/settings/rewards', 'rewards'],
  ['/settings/delete', 'delete'],
  ['/settings/notifications', 'preferences'],
  ['/notifications', 'inbox'],
  ['/help', 'help'],
  ['/help/guide', 'guide'],
  ['/help/rules', 'rules'],
  ['/help/privacy', 'privacy'],
  ['/help/terms', 'terms'],
  ['/help/support', 'support'],
])
export const messageId = (path) =>
  /^\/notifications\/([a-zA-Z0-9_-]{1,150})$/.exec(path)?.[1]
