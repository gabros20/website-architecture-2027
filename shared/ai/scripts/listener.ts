/** Stands in for the speech service in browser tests: it takes any recording, and hears the same sentence every time. */
export const listener = () =>
  Bun.serve({
    port: 0,
    async fetch(request) {
      const sound = (await request.formData()).get("file");
      return Response.json({
        text: sound instanceof File && sound.size > 1000 ? " How much is the linocut course? " : "",
      });
    },
  });
