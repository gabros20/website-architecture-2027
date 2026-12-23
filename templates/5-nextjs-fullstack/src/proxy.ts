import { NextResponse, type NextRequest } from "next/server";
import { delocalize, localeOf } from "./words/locales.ts";

/**
 * Runs before every page: finds the language, and makes the security policy with a new random value for each answer.
 * A script written into the page runs only with that value, so injected text can't. It never decides who may see something: that is checked where data is read.
 */
export function proxy(request: NextRequest) {
  // A form on another site can't change anything here. Next.js refuses it too, but as an error of ours (500).
  const from = request.headers.get("sec-fetch-site");
  if (request.method !== "GET" && request.method !== "HEAD" && (from === "cross-site" || from === "same-site"))
    return new NextResponse(null, { status: 403 });
  if (request.nextUrl.pathname.startsWith("/api/")) return NextResponse.next();

  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  // React needs eval in development, to show where an error came from. Never in production.
  const dev = process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${dev}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  // Next.js reads the value from the policy on the request and puts it on its own scripts.
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);

  // The pages live in app/[lang]. "/about" is English and "/hu/about" Hungarian; "/en/about" is not an address.
  const url = request.nextUrl.clone();
  url.pathname = `/${localeOf(url.pathname)}${delocalize(url.pathname)}`;
  const response = NextResponse.rewrite(url, { request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  // Everything except answers with data, and files. Add a new file in public/ here, or it is taken for a page.
  matcher: [
    "/((?!api/|_next/|photos/|(?:icon\\.svg|share(?:\\.hu)?\\.png|theme\\.js|robots\\.txt|sitemap\\.xml)$).*)",
    // Addresses in app/api only for the check of other sites. Servers and apps don't send this header.
    { source: "/api/:path*", has: [{ type: "header", key: "sec-fetch-site", value: "cross-site|same-site" }] },
  ],
};
