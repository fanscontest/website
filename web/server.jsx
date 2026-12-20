import { creativeRequest } from './creative-server.mjs'
import { buddyRequest } from './buddy-server.mjs'
import { hostRequest } from './host-server.mjs'
import React from 'react'
import { renderToString, renderToStaticMarkup } from 'react-dom/server'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import brand from './tokens.json'
import { assetHref, pageHref } from './links.mjs'
import { GuestPage } from './page'
import { communityRequest } from './community-server.mjs'
import { settingsRequest } from './settings-server.mjs'
import { pageLanguage } from './web-language-server.mjs'
import { browserLocale } from './settings-copy.mjs'
import { sampleMemberPage } from './sample-member.mjs'
import { memberActivity } from './activity-server.mjs'
import { accountRequest } from './account-server.mjs'
import { handleCheckIn } from './checkin-server.mjs'
import { handlePrediction } from './prediction-server.mjs'
import { handleMembership } from './membership-server.mjs'
import { tenantAPI } from './member-server-api.mjs'
import { mayReadContest, valid } from './space-access.mjs'
import { loadPage, activityRows, PageError } from './data.mjs'

export async function renderPage(
  pathname,
  origin,
  apiBase,
  {
    offline = false,
    firebase,
    locale,
    curated = false,
    userEvents = false,
    memberPreview = false,
    region,
  } = {}
) {
  let data
  try {
    const sampleMember = memberPreview && !apiBase && !firebase && !offline
    data = await loadPage(pathname, apiBase, offline, locale, sampleMember, region)
    if (sampleMember) data = { ...data, ...sampleMemberPage(data) }
  } catch (error) {
    const hidden = /^\/(channel|contest)\/([\w-]{1,150})\/?$/.exec(
      new URL(pathname, origin).pathname
    )
    if (!firebase || !apiBase || error.status !== 404 || !hidden) throw error
    data = {
      kind: 'community',
      section: hidden[1] === 'channel' ? 'space' : 'contest',
      id: hidden[2],
      title: hidden[1] === 'channel' ? 'Space' : 'Contest',
      description: 'Sign in to continue.',
    }
  }
  const canonical = new URL(pathname, origin).href
  const shareImage = new URL(data.image || '/assets/icon.png', origin).href
  const assets = offline ? './assets/' : '/assets/'
  const channelPath =
    data.space && '/channel/' + encodeURIComponent(data.space.id)
  const language = pageLanguage(data.locale || locale, data.kind)
  const uiTitle = [
    'host',
    'boards',
    'community',
    'account',
    'activity',
    'explore',
    'spaceList',
  ].includes(data.kind)
  const page = {
    ...data,
    ...language,
    description:
      uiTitle || data.kind === 'home'
        ? (language.language?.messages[data.description] ?? data.description)
        : data.description,
    title: uiTitle
      ? (language.language?.messages[data.title] ?? data.title)
      : data.title,
    ...(data.kind === 'host' && { curated, userEvents }),
    providers:
      data.kind === 'account'
        ? (process.env.FC_WEB_AUTH_PROVIDERS || '')
            .split(',')
            .filter((p) => ['google', 'apple'].includes(p))
        : undefined,
    canonical,
    offline,
    firebase: !offline && apiBase ? firebase : undefined,
    image: assetHref(data.image, offline),
    spaceHref: channelPath && pageHref(channelPath, offline),
  }
  const content = renderToString(<GuestPage page={page} />)
  const meta = {
    'og:type': 'website',
    'og:title': page.title,
    'og:description': page.description,
    'og:url': canonical,
    'og:image': shareImage,
  }
  return (
    '<!doctype html>' +
    renderToStaticMarkup(
      <html lang={page.locale || 'en'} dir={page.rtl ? 'rtl' : undefined}>
        <head>
          <meta charSet="utf-8" />
          <meta
            name="viewport"
            content="width=device-width, initial-scale=1, viewport-fit=cover"
          />
          <meta name="robots" content="noindex" />
          <title>
            {data.kind === 'home'
              ? 'Fans Contest'
              : page.title + ' | Fans Contest'}
          </title>
          <meta name="theme-color" content={brand.colors.brand} />
          {!offline && <link rel="manifest" href="/manifest.webmanifest" />}
          <link rel="apple-touch-icon" href={assets + 'apple-touch-icon.png'} />
          <link rel="canonical" href={canonical} />
          <meta name="description" content={page.description} />
          <meta name="twitter:card" content="summary_large_image" />
          {Object.entries(meta).map(([key, value]) => (
            <meta key={key} property={key} content={value} />
          ))}
          <link rel="stylesheet" href={assets + 'page.css'} />
        </head>
        <body>
          <a className="skip" href="#main">
            {page.language?.messages['Skip to content'] ?? 'Skip to content'}
          </a>
          <div id="app" dangerouslySetInnerHTML={{ __html: content }} />
          <script
            type="application/json"
            id="page-data"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(page).replaceAll('<', '\\u003c'),
            }}
          />
          <script defer src={assets + 'client.js'} />
        </body>
      </html>
    )
  )
}

const manifest = {
  id: '/',
  start_url: '/home',
  scope: '/',
  display: 'standalone',
  name: 'Fans Contest',
  short_name: 'Fans Contest',
  theme_color: brand.colors.brand,
  background_color: brand.colors.surface,
  icons: [192, 512].map((size) => ({
    src: '/assets/fans-contest-' + size + '.png',
    sizes: size + 'x' + size,
    type: 'image/png',
  })),
}

const media = {
  css: 'text/css',
  jpg: 'image/jpeg',
  png: 'image/png',
  js: 'text/javascript',
  ttf: 'font/ttf',
  txt: 'text/plain',
}

export function handler({
  origin,
  apiBase,
  firebase,
  curated = false,
  userEvents = false,
  memberPreview = false,
  directory = join(
    process.cwd(),
    process.cwd().endsWith('/web') ? '../public' : 'public'
  ),
}) {
  return async (req, res) => {
    try {
      const url = new URL(req.url, origin)
      const path = url.pathname
      const invitation = /^\/(channel|contest)\/([\w-]{1,150})\/?$/.exec(path)
      if (
        invitation &&
        url.searchParams.has('accessCode') &&
        ['GET', 'HEAD'].includes(req.method)
      ) {
        const target =
          (invitation[1] === 'channel' ? '/spaces/' : '/contest/') +
          invitation[2] +
          (invitation[1] === 'contest' ? '?view=member' : '')
        res.writeHead(303, {
          Location:
            target +
            '#accessCode=' +
            encodeURIComponent(url.searchParams.get('accessCode')),
          'Cache-Control': 'private, no-store',
          'Referrer-Policy': 'no-referrer',
        })
        return res.end()
      }
      const share =
        /^\/member\/shared\/(participation|submission)\/([\w-]{1,150})$/.exec(
          path
        )
      if (share) {
        const send = (status, data = {}) => {
          res.writeHead(status, {
            'Content-Type': 'application/json',
            'Cache-Control': 'private, no-store',
          })
          res.end(JSON.stringify(data))
        }
        if (req.method !== 'GET') return send(405)
        if (!req.headers.authorization?.startsWith('Bearer ')) return send(401)
        const api = tenantAPI(apiBase, req.headers.authorization)
        try {
          if (share[1] === 'participation') {
            const [r, me] = await Promise.all([
              api('participation/' + share[2]),
              api('members/me'),
            ])
            if (
              r?.id !== share[2] ||
              !me?.platform_identity_id ||
              (r.platform_identity_id || r.participant?.id) !==
                me.platform_identity_id ||
              !r.contest?.id
            )
              return send(404)
            return send(200, {
              id: r.contest.id,
              title: r.contest.title,
              name: r.participant?.display_name,
              group: r.contest_group_name,
              ...(r.contest.state === 'completed' && {
                score: r.result?.score,
                rank: r.result?.group_rank,
              }),
            })
          }
          const r = await api('og/submissions/' + share[2])
          if (!valid(r?.contest_id)) return send(404)
          const sharedContest = await api('contests/' + r.contest_id)
          if (
            sharedContest?.id !== r.contest_id ||
            !(await mayReadContest(api, sharedContest))
          )
            return send(404)
          const mediaUrl = r.entry?.external_link || r.entry?.media_url
          return send(200, {
            id: r.contest_id,
            title: r.contest_title,
            name: r.participant_name,
            group: r.group_name,
            ...(sharedContest.state === 'completed' && {
              score: r.score,
              rank: r.rank,
            }),
            events: r.predictions,
            media:
              URL.canParse(mediaUrl) && new URL(mediaUrl).protocol === 'https:'
                ? { type: r.entry.media_type, url: mediaUrl }
                : null,
          })
        } catch (e) {
          return send(e.status || 502)
        }
      }
      if (path === '/member/feed') {
        const send = (status, data = {}) => {
          res.writeHead(status, {
            'Cache-Control': 'private, no-store',
            'Content-Type': 'application/json',
          })
          res.end(JSON.stringify(data))
        }
        if (req.method !== 'GET') return send(405)
        if (!req.headers.authorization?.startsWith('Bearer ')) return send(401)
        if (!apiBase) return send(503)
        const cursor = url.searchParams.get('cursor') || ''
        const limit = url.searchParams.get('limit') || '20'
        if (cursor.length > 2048 || !['6', '20'].includes(limit))
          return send(400)
        const query = new URLSearchParams({ limit })
        if (cursor) query.set('cursor', cursor)
        try {
          const api = tenantAPI(apiBase, req.headers.authorization)
          const raw = await api('members/feed?' + query, {}, true)
          const page = Array.isArray(raw?.data?.data) ? raw.data : raw
          if (!Array.isArray(page?.data)) return send(502)
          const next = page.pagination?.next_cursor
          return send(200, {
            rows: activityRows(page.data, true),
            next:
              page.pagination?.has_next &&
              typeof next === 'string' &&
              next !== cursor
                ? next
                : null,
          })
        } catch (error) {
          return send(error.status || 502)
        }
      }
      if (path.startsWith('/member/creative/'))
        return creativeRequest(req, res, apiBase, url, firebase?.storageBucket)
      if (path.startsWith('/member/boards/'))
        return buddyRequest(req, res, apiBase, url)
      if (path.startsWith('/member/host/'))
        return hostRequest(req, res, apiBase, url, curated, userEvents)
      const community =
        /^\/member\/community\/(?:(owned|create|defaults|blocks)|space\/([\w-]{1,150})\/(detail|board|members|teams|join|leave|edit|delete|block|contests|standings)|contest\/([\w-]{1,150}))$/.exec(
          path
        )
      if (community)
        return communityRequest(
          req,
          res,
          apiBase,
          community[1] || community[3] || 'contest',
          community[2] || community[4],
          url
        )
      const settings =
        /^\/member\/settings\/(navigation|profile|image|region|rewards|browser-push|preferences|inbox|read|delete|message\/([\w-]{1,150}))$/.exec(
          path
        )
      if (settings)
        return settingsRequest(
          req,
          res,
          apiBase,
          settings[2] ? 'message' : settings[1],
          settings[2],
          firebase?.storageBucket
        )
      const activity =
        /^\/member\/activity\/(?:(schedule|history)|contest\/([\w-]{1,150})\/(results|submissions))$/.exec(
          path
        )
      if (activity)
        return memberActivity(
          req,
          res,
          apiBase,
          activity[1] || activity[3],
          activity[2],
          url.searchParams.get('cursor')
        )
      const account =
        /^\/member\/account\/(status|register|verify|resend|region|disclaimer)$/.exec(path)
      if (account) return accountRequest(req, res, apiBase, account[1])
      const checkin =
        /^\/member\/checkins\/([a-zA-Z0-9_-]{1,150})\/(status|enrollment|submit)$/.exec(
          path
        )
      if (checkin)
        return handleCheckIn(req, res, apiBase, checkin[1], checkin[2])
      const prediction =
        /^\/member\/predictions\/([a-zA-Z0-9_-]{1,150})\/(slip|submit|result)$/.exec(
          path
        )
      if (prediction)
        return handlePrediction(req, res, apiBase, prediction[1], prediction[2])
      if (path === '/member/spaces')
        return handleMembership(
          req,
          res,
          apiBase,
          null,
          url.searchParams.get('cursor')
        )
      const member =
        /^\/member\/spaces\/([a-zA-Z0-9_-]{1,150})(?:\/(context|tournaments|report|standings))?$/.exec(
          path
        )
      if (member)
        return handleMembership(
          req,
          res,
          apiBase,
          member[1],
          url.searchParams.get('cursor'),
          member[2],
          url.searchParams.get('window')
        )
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405, { Allow: 'GET, HEAD' })
        return res.end()
      }
      if (path === '/manifest.webmanifest') {
        res.writeHead(200, { 'Content-Type': 'application/manifest+json' })
        return res.end(
          req.method === 'HEAD' ? undefined : JSON.stringify(manifest)
        )
      }
      let content, mime
      const asset =
        /^\/assets\/([a-zA-Z0-9_-]+\.(css|jpg|png|js|ttf|txt))$/.exec(path)
      if (asset) {
        try {
          content = await readFile(join(directory, 'assets', asset[1]))
        } catch (error) {
          if (error.code === 'ENOENT') throw new PageError(404)
          throw error
        }
        mime = media[asset[2]]
      } else {
        content = await renderPage(path + url.search, origin, apiBase, {
          locale: browserLocale(req.headers),
          region: req.headers?.cookie?.match(/(?:^|;\s*)fc_region=([A-Z]{2})(?:;|$)/)?.[1] || req.headers?.['x-vercel-ip-country'],
          memberPreview,
          curated,
          userEvents,
          firebase,
        })
        mime = 'text/html; charset=utf-8'
      }
      res.writeHead(200, {
        'Content-Type': mime,
        ...(mime.startsWith('text/html') && {
          Vary: 'Cookie, Accept-Language, X-Vercel-IP-Country',
        }),
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(req.method === 'HEAD' ? undefined : content)
    } catch (error) {
      const code = error instanceof PageError ? error.status : 502
      res.writeHead(code, { 'Content-Type': 'text/plain' })
      res.end(
        code === 404 ? 'Page not found' : 'Guest page temporarily unavailable'
      )
    }
  }
}
