/** Sends a file to the store and says how far it is, from 0 to 1. `fetch` can't say that. Throws the code of a problem. */
export const send = (url: string, file: File, signal: AbortSignal, tell: (share: number) => void) =>
  new Promise<void>((done, fail) => {
    // Stopped while the server was still asked. An event that is over doesn't come again.
    if (signal.aborted) return fail(new Error("stopped"));
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("content-type", file.type);
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) tell(event.loaded / event.total);
    });
    request.addEventListener("load", () => (request.status === 200 ? done() : fail(new Error("failed"))));
    request.addEventListener("error", () => fail(new Error("offline")));
    request.addEventListener("abort", () => fail(new Error("stopped")));
    signal.addEventListener("abort", () => request.abort());
    return request.send(file);
  });
