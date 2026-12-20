import { tenantAPI } from './member-server-api.mjs'

export async function accountRequest(req, res, base, action) {
  const reply = (status, data = {}) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(data))
  }
  if (!base) return reply(404)
  if (req.method !== (action === 'status' ? 'GET' : 'POST')) return reply(405)
  if (!req.headers?.authorization?.startsWith('Bearer ')) return reply(401)
  const api = tenantAPI(base, req.headers.authorization)
  try {
    let profile
    if (action === 'status') profile = await api('members/me')
    else {
      let body = {},
        path = 'resend-verification-code',
        method = 'POST'
      if (action === 'disclaimer') path = 'members/accept-company-disclaimer'
      else if (action !== 'resend') {
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          size += chunk.length
          if (size > 4096) return reply(413)
          chunks.push(chunk)
        }
        let fields
        try {
          fields = JSON.parse(Buffer.concat(chunks).toString())
        } catch {
          return reply(400)
        }
        if (action === 'register') {
          if (
            typeof fields?.name !== 'string' ||
            !fields.name.trim() ||
            fields.name.length > 100 ||
            typeof fields.country !== 'string' ||
            !/^[A-Z]{2}$/.test(fields.country) ||
            fields.consent !== true
          )
            return reply(422)
          path = 'members'
          body = {
            display_name: fields.name.trim(),
            country_code: fields.country,
            language_code: /^[a-z]{2}$/.test(fields.language || '')
              ? fields.language
              : 'en',
            provider: ['google', 'apple'].includes(fields.provider)
              ? fields.provider
              : 'email',
          }
        } else if (action === 'region') {
          if (
            !/^[A-Z]{2}$/.test(fields?.country || '') ||
            !/^[a-z]{2}$/.test(fields?.language || '')
          )
            return reply(422)
          method = 'PUT'
          path = 'members/region'
          body = {
            country_code: fields.country,
            language_code: fields.language,
          }
        } else {
          if (
            typeof fields?.code !== 'string' ||
            !fields.code.trim() ||
            fields.code.length > 32
          )
            return reply(422)
          path = 'members/verify-email'
          body = { code: fields.code.trim().toUpperCase() }
        }
      }
      profile = await api(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    }
    if (!profile?.id || typeof profile.identity_verified !== 'boolean')
      return reply(502)
    return reply(200, {
      verified: profile.identity_verified,
      countryConfirmed: profile.country_confirmed === true,
      disclaimerAccepted: profile.company_disclaimer_accepted === true,
      ...(/^[A-Z]{2}$/.test(profile.country_code || '') && {
        country: profile.country_code,
      }),
      ...(/^[a-z]{2}$/.test(profile.language_code || '') && {
        language: profile.language_code,
      }),
    })
  } catch (err) {
    return reply(err.status || 502)
  }
}
