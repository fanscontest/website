import { handler } from '../../../web/dist/server.cjs'
import { websiteEnvironment } from '../../../lib/website-environment.mjs'
import firebaseWeb from '../../../lib/firebase-web.json'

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
  const { origin, apiBase } = websiteEnvironment()
  const url = new URL(req.url, origin)
  url.searchParams.delete('route')
  req.url = '/' + segments.join('/') + url.search
  return handler({
    origin,
    apiBase,
    firebase: {
      ...firebaseWeb,
      storageBucket: process.env.FC_FIREBASE_STORAGE_BUCKET || firebaseWeb.storageBucket,
      messagingSenderId: process.env.FC_FIREBASE_MESSAGING_SENDER_ID,
      vapidKey: process.env.FC_FIREBASE_WEB_PUSH_PUBLIC_KEY,
    },
    curated: process.env.FC_WEB_CURATED_SLIPS === 'true',
    userEvents: process.env.FC_WEB_USER_EVENTS === 'true',
  })(req, res)
}
