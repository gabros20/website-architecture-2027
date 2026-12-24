// Stands in for an app on the internet that wants in, such as Claude: an address with https where it says who it is.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { APP_HOST } from "./names.ts";

/** Without openssl on this computer there is no such app, and only its test needs it. */
export function app(port: number) {
  const folder = mkdtempSync(join(tmpdir(), "app-"));
  const [key, cert] = [join(folder, "key.pem"), join(folder, "cert.pem")];
  const made =
    !!Bun.which("openssl") &&
    Bun.spawnSync(
      // prettier-ignore
      ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-keyout", key, "-out", cert,
        "-subj", `/CN=${APP_HOST}`, "-addext", `subjectAltName=DNS:${APP_HOST}`],
      { stdout: "ignore", stderr: "ignore" },
    ).success;
  const id = `https://${APP_HOST}:${port}/app.json`;
  const server =
    made &&
    Bun.serve({
      port,
      tls: { key: Bun.file(key), cert: Bun.file(cert) },
      fetch: () =>
        Response.json({
          client_id: id,
          client_name: "Ink",
          redirect_uris: ["http://127.0.0.1:9/callback"],
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          token_endpoint_auth_method: "none",
        }),
    });
  return {
    settings: made ? { NODE_EXTRA_CA_CERTS: cert } : {},
    stop: async () => {
      if (server) await server.stop(true);
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
