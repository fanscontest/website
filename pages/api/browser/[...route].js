import { handler } from '../../../web/dist/server.cjs'

export const config = {
  api: { bodyParser: false, responseLimit: false },
  maxDuration: 120,
}

export default function browser(req, res) {
  const segments = req.query.route
  if (
    !Array.isArray(segments) ||
    !segments.every(
      (s) => /^[\w.:-]{1,180}$/.test(s) && s !== '.' && s !== '..'
    )
  ) {
    return res.status(404).end()
  }
  const prod = process.env.VERCEL_ENV === 'production'
  const origin =
    process.env.FC_PUBLIC_ORIGIN ||
    (prod
      ? 'https://fanscontest.com'
      : process.env.VERCEL_URL
        ? 'https://' + process.env.VERCEL_URL
        : 'http://localhost:3000')
  const url = new URL(req.url, origin)
  url.searchParams.delete('route')
  req.url = '/' + segments.join('/') + url.search
  const firebase = {
    apiKey: process.env.FC_FIREBASE_API_KEY,
    authDomain: process.env.FC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.FC_FIREBASE_PROJECT_ID,
    appId: process.env.FC_FIREBASE_APP_ID,
    storageBucket: process.env.FC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.FC_FIREBASE_MESSAGING_SENDER_ID,
    vapidKey: process.env.FC_FIREBASE_WEB_PUSH_PUBLIC_KEY,
  }
  return handler({
    origin,
    apiBase:
      process.env.FC_PUBLIC_API_URL ||
      (prod
        ? 'https://api-v2.fanscontest.com'
        : 'https://api-v2.fanscontest.dev'),
    firebase:
      firebase.apiKey &&
      firebase.authDomain &&
      firebase.projectId &&
      firebase.appId
        ? firebase
        : undefined,
    curated: process.env.FC_WEB_CURATED_SLIPS === 'true',
    userEvents: process.env.FC_WEB_USER_EVENTS === 'true',
  })(req, res)
}
