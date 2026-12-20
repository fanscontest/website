# Fans Contest website

The public site includes the four-friends landing page, interactive contest examples, help, legal pages and the mobile app association files. Homepage examples use local content. The original iPhone screenshot collection is in `public/images/app-screenshots/iphone`.

Use Node.js 22 or newer and pnpm. Run `pnpm install --frozen-lockfile` and `pnpm dev` for local development. Run `pnpm build` and `pnpm start` to serve the production build.

## Design reference

The [approved four-friends landing-page mockup](https://github.com/fanscontest/designs/tree/a9f60103de0cb8cc3594c8a703e6a3c599e63e57/mockups/website/four-friends) includes the desktop and phone references and an interactive prototype. The live homepage is implemented in [components/landing.tsx](components/landing.tsx).

## Shared contest links

`/contest/:id` renders guest-visible contest details and sharing metadata from the Fans Contest public API. Vercel Preview and local development use the staging API. Vercel Production uses the production API. Set the server-side `FC_PUBLIC_API_URL` to override the base URL. To verify the route, run `pnpm build` then `node --test scripts/shared-contest.test.mjs`.

Public Space links use `/space/:id`. Guests can browse the host’s community information and paginated public contests. Contest pages link back to the hosting Space.

`/scoreboard/:contestId` shows released group standings. Completed contests link to final results, and provisional standings can be refreshed while a contest is active.
