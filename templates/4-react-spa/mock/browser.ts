// The sample API inside the browser, for a build with VITE_SAMPLE_DATA=true. Each visitor has their own data. It lives
// in the tab: a reload keeps it, a new tab starts again.
import { createApi, freshData, type Data } from "./api.ts";

const key = "sample-data";

function stored(): Data {
  try {
    return (JSON.parse(sessionStorage.getItem(key) ?? "null") as Data | null) ?? freshData(false);
  } catch {
    return freshData(false);
  }
}

const handle = createApi({
  data: stored(),
  changed: (data) => {
    try {
      sessionStorage.setItem(key, JSON.stringify(data));
    } catch {}
  },
});

/** Answers after a moment, like a server would. Otherwise nobody sees how the app waits. */
export async function send(path: string, init: RequestInit): Promise<Response> {
  await new Promise((done) => setTimeout(done, 200));
  return handle(new Request(new URL(path, location.origin), init));
}
