export function webEntryType(type) {
  return ['prediction','checkin','creative'].includes(type) ? type : null
}

export function mobileReason(type, variant) {
  if (webEntryType(type)) return ''
  return 'Play this contest in the Fans Contest app.'
}
