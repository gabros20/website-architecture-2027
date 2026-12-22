// bun serve.ts <link>: one link in its own process, so the load generator does not share its thread.
export {};
const link: { fetch(request: Request): Promise<Response> } = await import(`./links/${process.argv[2]}.server.ts`);
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (request) => link.fetch(request) });
console.log(server.port);
