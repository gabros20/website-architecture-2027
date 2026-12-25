import dns, { type LookupAddress } from "node:dns";
import { request as plain, type IncomingMessage } from "node:http";
import { request as secure } from "node:https";
import { BlockList, isIP, isIPv6 } from "node:net";
import { pipeline, Readable } from "node:stream";
import { createBrotliDecompress, createGunzip } from "node:zlib";
import { env } from "./env.server.ts";

/** Everything that is not on the public internet: your own network, the server itself, the secrets of a cloud. */
const inside = new BlockList();
for (const range of [
  "0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 192.0.2.0/24",
  "192.88.99.0/24 192.168.0.0/16 198.18.0.0/15 198.51.100.0/24 203.0.113.0/24 224.0.0.0/3",
  "2001::/23 2001:db8::/32 2002::/16 3fff::/20",
].flatMap((line) => line.split(" "))) {
  const [address, bits] = range.split("/") as [string, string];
  inside.addSubnet(address, Number(bits), isIPv6(address) ? "ipv6" : "ipv4");
}
/** The part of IPv6 that is given out at all. Whatever carries an IPv4 address inside is not in it. */
const given = new BlockList();
given.addSubnet("2000::", 3, "ipv6");

export const isPublic = (address: string) =>
  isIPv6(address)
    ? given.check(address, "ipv6") && !inside.check(address, "ipv6")
    : isIP(address) === 4 && !inside.check(address, "ipv4");

/** Something didn't work, and the reason may be read by the model and the person. Every other error stays inside. */
export class Refused extends Error {}

export interface Wanted {
  method?: string | undefined;
  headers?: ConstructorParameters<typeof Headers>[0] | undefined;
  body?: string | undefined;
  signal?: AbortSignal | null | undefined;
  /** How many times it may lead somewhere else. Each new address is checked like the first. */
  hops?: number;
  /** The only origin it may lead to, for pages of one site. */
  only?: string;
  /** More bytes than this, unpacked, end it. */
  most?: number;
}

/**
 * The only way to an address that a person or a model gave us. It asks for the address behind the name once, checks
 * it, and connects to exactly that one: a name that answers differently the second time gains nothing. Only https on
 * its usual port: http becomes https. The hosts in INSIDE_HOSTS are yours, on any port, or only on the one that stands with them. Nothing of ours goes along, no cookie and no key.
 */
export async function outside(address: string | URL, wanted: Wanted = {}): Promise<Response> {
  const { hops = 0, only, signal } = wanted;
  const stop = AbortSignal.any([AbortSignal.timeout(30_000), ...(signal ? [signal] : [])]);
  let url = new URL(address);
  for (let hop = 0; ; hop++) {
    if (only && url.origin !== only) throw new Refused(`Only pages of ${only}`);
    const answer = await call(url, wanted, stop);
    const next = answer.headers.location;
    if (!next || ![301, 302, 303, 307, 308].includes(answer.statusCode!))
      return Object.defineProperty(asResponse(answer, wanted.most), "url", { value: url.href });
    answer.destroy();
    if (hop >= hops) throw new Refused("It leads to another address");
    url = new URL(next, url);
  }
}

async function call(url: URL, { method = "GET", headers, body }: Wanted, signal: AbortSignal) {
  const known = (env().INSIDE_HOSTS ?? "").split(",").some((host) => host === url.host || host === url.hostname);
  if (!known && url.protocol === "http:") url.protocol = "https:";
  if (url.username || url.password) throw new Refused("An address with a password in it");
  if (!known && (url.protocol !== "https:" || url.port)) throw new Refused("Only https addresses");
  const name = url.hostname.replace(/^\[|\]$/g, "");
  const found = isIP(name) ? [{ address: name, family: isIP(name) }] : await addressesOf(name);
  signal.throwIfAborted();
  if (!known && !found.every((one) => isPublic(one.address))) throw new Refused("Not a public address");

  const { promise, resolve, reject } = Promise.withResolvers<IncomingMessage>();
  const request = (url.protocol === "https:" ? secure : plain)(url, {
    method,
    headers: {
      "accept-encoding": "gzip, br",
      "user-agent": "Mozilla/5.0 (compatible; site/1.0)",
      ...Object.fromEntries(new Headers(headers)),
      ...(body !== undefined && { "content-length": Buffer.byteLength(body) }),
    },
    signal,
    // A connection that is still open from before would skip the check.
    agent: false,
    lookup: (_name, options, done) =>
      options.all ? done(null, found) : done(null, found[0]!.address, found[0]!.family),
  });
  request.on("response", resolve).on("error", reject).end(body);
  return promise;
}

const addressesOf = (name: string) =>
  new Promise<LookupAddress[]>((resolve, reject) =>
    dns.lookup(name, { all: true }, (error, found) =>
      error || !found.length ? reject(new Refused("There is no such address")) : resolve(found),
    ),
  );

function asResponse(answer: IncomingMessage, most = 5_000_000) {
  const status = answer.statusCode!;
  const headers = new Headers();
  for (const [name, value] of Object.entries(answer.headers))
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  const packed = headers.get("content-encoding");
  headers.delete("content-encoding");
  headers.delete("content-length");
  headers.delete("set-cookie");
  if ([204, 205, 304].includes(status)) {
    answer.destroy();
    return new Response(null, { status, headers });
  }
  const unpack = packed === "gzip" ? createGunzip() : packed === "br" ? createBrotliDecompress() : undefined;
  // An error in one of the two ends both, and whoever reads hears of it.
  const bytes = unpack ? pipeline(answer, unpack, () => {}) : answer;
  let left = most;
  const body = (Readable.toWeb(bytes) as unknown as ReadableStream<Uint8Array>).pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, out) {
        left -= chunk.byteLength;
        if (left < 0) throw new Refused("Too long");
        out.enqueue(chunk);
      },
    }),
  );
  return new Response(body, { status, headers });
}
