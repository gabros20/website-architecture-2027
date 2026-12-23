import { test as base } from "@playwright/test";
import { createApi, freshData } from "../../mock/api.ts";

/** Every test gets its own API with its own data, so tests can run at the same time and in any order. */
export const test = base.extend<{ signedIn: boolean; api: void }>({
  signedIn: [true, { option: true }],
  api: [
    async ({ context, signedIn }, use) => {
      const handle = createApi({ data: freshData(signedIn) });
      await context.route("**/api/**", async (route) => {
        const request = route.request();
        const answer = await handle(
          new Request(request.url(), {
            method: request.method(),
            headers: request.headers(),
            body: request.postData(),
          }),
        );
        await route.fulfill({ status: answer.status, contentType: "application/json", body: await answer.text() });
      });
      await use();
    },
    { auto: true },
  ],
});
