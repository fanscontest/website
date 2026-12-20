# Fans Contest website

The root domain serves the public website and the browser app. The public site includes the four-friends landing page, interactive contest examples, help, legal pages and the mobile app association files. Homepage examples use local content. The original iPhone screenshot collection is in `public/images/app-screenshots/iphone`.

Use Node.js 22 or newer and pnpm. Run `pnpm install --frozen-lockfile` and `pnpm dev` for local development. Run `pnpm build` and `pnpm start` to serve the production build.

## Design reference

The [approved four-friends landing-page mockup](https://github.com/fanscontest/designs/tree/a9f60103de0cb8cc3594c8a703e6a3c599e63e57/mockups/website/four-friends) includes the desktop and phone references and an interactive prototype. The live homepage is implemented in [components/landing.tsx](components/landing.tsx).

## Shared contest links

`/contest/:id` renders guest-visible contest details and sharing metadata from the Fans Contest public API. To verify the route, run `pnpm build` then `node --test scripts/shared-contest.test.mjs`.

Public Space links use `/space/:id`. Guests can browse the host’s community information and paginated public contests. Contest pages link back to the hosting Space.

`/scoreboard/:contestId` shows released group standings. Completed contests link to final results, and provisional standings can be refreshed while a contest is active.

## Browser app

Open `/home` for the community feed, `/play` for contests, `/spaces` for communities and `/host` for creator tools. Shared links open the public Contest, Space or scoreboard directly. Prediction, Creative and Code Swap accept browser participation. Quiz, Moment, Word Chain and Word Reveal can be hosted on the web and played in the app.

Staging and production share the registered Fans Contest Firebase web app. Its public sign-in and storage settings live in [lib/firebase-web.json](lib/firebase-web.json). Email sign-in works with these settings on every deployment. For Google or Apple sign-in, authorize the website hostname in Firebase and enable the provider in `FC_WEB_AUTH_PROVIDERS`.

Set `FC_APP_ENV=staging` or `FC_APP_ENV=production` on any host to select the Fans Contest API for both public pages and signed-in requests. Vercel automatically uses production for Production deployments and staging for Previews when this setting is absent. Local development defaults to staging. On another host, set `FC_APP_ENV=production` for the live site. If hosting staging on a custom URL, set `FC_PUBLIC_ORIGIN` to that URL for absolute links. Local tests can point both routes to a test API with `FC_PUBLIC_API_URL`.

Run `pnpm test:web` for the browser journeys, then `pnpm build`, `pnpm typecheck` and `node --test scripts/shared-contest.test.mjs` to check the built site. The API must serve `GET /public/home` and `GET /public/contests/:id/gallery` for the discovery feed and public Creative gallery.

### Browser parity release checks

Fans can discover, share and host every released contest format on the website. Browser entry is available for Prediction, Creative and Code Swap. Quiz, Moment, Word Chain and Word Reveal link to the same contest in the mobile app for play.

| Actor | Staging journey |
| --- | --- |
| Guest | Follow a shared contest, browse the Space, rewards, submission feed and standings, then sign in and return to it. Check restricted links with an invited member and an unrelated account. |
| New member | Register, verify the email, select a region and accept the reward terms. Refresh after each step. An existing host skips the first Space invitation. |
| Host | Create all seven formats. Prepare Quiz and Moment from community topics and private sheet subsets. Build a Prediction slip from two highlights. Set groups, winners, main and positional rewards. Check the published contest. |
| Participant | Submit a Prediction, exchange Code Swap codes and submit or withdraw Creative media. Inspect personal results after grading, including entries played on mobile. |
| Juror and creator | Score Creative entries as an assigned juror. Open a paused Creative contest as its creator and confirm the action to proceed to judging. |
| Community member | Join a Space, browse activity, manage memberships where authorized, and exercise tournaments, Buddy Boards, inbox and account settings. |
| Reviewer and sponsor | Review a board as an authorized reviewer. For an eligible sponsor, create a profile, terms and package, inspect agreements and manage an offer. Check an ordinary account separately. |

The browser uses the Fans Contest member ID and the existing EU PostHog project flag `sponsorship-enabled`. Configure the website's `FC_POSTHOG_PROJECT_TOKEN` with that project's public SDK token. For browser device alerts, configure `FC_FIREBASE_MESSAGING_SENDER_ID` and `FC_FIREBASE_WEB_PUSH_PUBLIC_KEY` from the same Firebase project. Verify an opted-in browser receives a notification through the staging API and that sign-out revokes the browser subscription.
