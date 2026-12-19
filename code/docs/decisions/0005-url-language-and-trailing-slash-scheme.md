# 0005: URL, language and trailing-slash scheme

**Decision.** `/<locale>/<translated-segment>/<slug>/` with a trailing slash (`/hu/munkak/forma-arculat/`,
`/en/work/forma-identity/`). Both languages are prefixed; `/` redirects to `/hu/` with a 302. Hungarian is the
default and the source language. Links use route keys; URLs come from `lib/routes.ts`. Each language has a 404
page. Missing translations fail the build; a case study can opt out of a language.

**Consequences.** URLs are stable per language; changing a slug requires a redirect in `public/_redirects`.
