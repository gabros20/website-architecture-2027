# 0006: Page transition model

**Context.** Astro's client router (`<ClientRouter />`) gives app-like transitions but is incompatible with
Astro's Content Security Policy and keeps scripts alive across pages.

**Decision.** Full page loads with cross-document view transitions (`@view-transition { navigation: auto; }`)
where the browser supports them, plus speculation rules to prerender likely next pages on hover. Scenes never
start while a page is prerendering.

**Consequences.** Every page is a fresh document: no leaked loops between pages. Browsers without cross-document
view transitions get a normal navigation.
