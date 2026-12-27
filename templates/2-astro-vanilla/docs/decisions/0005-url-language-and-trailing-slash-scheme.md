# 0005: URL, language and trailing-slash scheme

**Decision.** `/<locale>/<translated-segment>/<slug>/` with a trailing slash (`/hu/munkak/forma-arculat/`,
`/en/work/forma-identity/`). Both languages are prefixed; `/` redirects to `/hu/` with a 302. Hungarian is the
default and the source language. Links use route keys; URLs come from `lib/routes.ts`. Each language has a 404
page. Missing translations fail the build; a case study can opt out of a language.

**The slash is no setting.** Until version 1.3.0, `site.json` had a `trailingSlash` that could be `never`. A page is a
folder with an `index.html`, and nginx, Caddy and our own server lead to it with a slash. So every link was a redirect,
and every canonical address pointed at one. A site that has to keep addresses without a slash redirects the old ones.

**Consequences.** URLs are stable per language; changing a slug requires a redirect in `public/_redirects`.
