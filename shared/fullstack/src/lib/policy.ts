/**
 * What a page may load, and from where. A script written into the page runs only with the random value of this answer, so
 * injected text can't. A service that the browser talks to itself has a line here, and nothing else gets one.
 */
export const policyFor = (nonce: string, scripts = "") =>
  [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${scripts}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    // Sound that the page has made or fetched itself.
    "media-src 'self' blob: data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
