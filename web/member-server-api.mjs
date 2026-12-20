import { fail } from './space-access.mjs'
// A request-scoped tenant client. The platform determines the caller from the token.
export function tenantAPI(base, authorization) {
  return async (path, options = {}, envelope = false) => {
    const response = await fetch(new URL(path, base.replace(/\/?$/, '/')), {
      method: options.method || 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(options.timeoutMs ?? 10000),
      headers: {
        accept: 'application/json',
        authorization,
        ...options.headers,
      },
      body: options.body,
    })
    if (!response.ok)
      throw Object.assign(Error('Tenant request failed'), {
        status: response.status,
      })
    const text = await response.text()
    if (!text) return null
    const json = JSON.parse(text)
    return !envelope && Object.hasOwn(json, 'data') ? json.data : json
  }
}

export async function bodyOf(req) {
  const chunks = []
  let size = 0
  for await (const c of req) {
    size += Buffer.byteLength(c)
    if (size > 131072) fail(413)
    chunks.push(Buffer.from(c))
  }
  try {
    const b = JSON.parse(Buffer.concat(chunks))
    if (b && typeof b === 'object' && !Array.isArray(b)) return b
  } catch {}
  fail(400)
}
