/**
 * A host that stops a server waits about ten seconds and then kills it. After the last request open connections, such
 * as those to the database, would keep the server alive for longer than that. So whatever still works gets three more
 * seconds, and then it ends. Nitro starts this with the server.
 */
export default function stop({ hooks }: { hooks: { hook: (name: "close", run: () => void) => unknown } }) {
  hooks.hook("close", () => void setTimeout(() => process.exit(0), 3_000).unref());
}
