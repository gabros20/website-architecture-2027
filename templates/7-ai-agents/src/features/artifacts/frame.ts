/**
 * What a page that a model wrote may do: run its own scripts and styles. It opens no address, so a page made by an
 * instruction hidden in somebody's text can't load, send or lead anywhere. One way stays open that no policy closes, a
 * call over WebRTC. That's why `save_page` asks first in a conversation that has read strangers and private things.
 */
const inside =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'";

/** "sandbox" gives it an origin of its own: no cookies, no storage, no way into the app. */
export const policy = `sandbox allow-scripts; ${inside}; frame-ancestors 'self'`;

/** The file for the download keeps the policy. */
export const locked = (html: string) =>
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${inside}">\n${html}`;
