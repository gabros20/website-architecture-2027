/** Stands in for the speech services in browser tests. It takes any recording and hears the same sentence every time, and
 * reads every text as a short hum. */
export const listener = () =>
  Bun.serve({
    port: 0,
    async fetch(request) {
      if (new URL(request.url).pathname === "/audio/speech") return new Response(hum());
      const sound = (await request.formData()).get("file");
      return Response.json({
        text: sound instanceof File && sound.size > 1000 ? " How much is the linocut course? " : "",
      });
    },
  });

/** A third of a second as a WAV file, very low. Browsers look into a sound to see what it is. */
function hum(rate = 8000, samples = rate / 3) {
  const size = Math.floor(samples);
  const file = Buffer.alloc(44 + size, 128);
  file.write("RIFF", 0);
  file.writeUInt32LE(36 + size, 4);
  file.write("WAVEfmt ", 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate, 28);
  file.writeUInt16LE(1, 32);
  file.writeUInt16LE(8, 34);
  file.write("data", 36);
  file.writeUInt32LE(size, 40);
  return file;
}
