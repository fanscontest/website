export function websiteEnvironment(env = process.env) {
  const name = env.FC_APP_ENV ?? (env.VERCEL_ENV === 'production' ? 'production' : 'staging')
  if (name !== 'staging' && name !== 'production') {
    throw new Error('FC_APP_ENV must be staging or production')
  }
  const production = name === 'production'
  const previewOrigin = env.VERCEL_URL ? 'https://' + env.VERCEL_URL : 'http://localhost:3000'
  return {
    apiBase: env.FC_PUBLIC_API_URL ||
      (production ? 'https://api-v2.fanscontest.com' : 'https://api-v2.fanscontest.dev'),
    origin: env.FC_PUBLIC_ORIGIN || (production ? 'https://fanscontest.com' : previewOrigin),
  }
}
