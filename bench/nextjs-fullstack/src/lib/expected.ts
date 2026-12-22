/** A problem the visitor can do something about. Its message is shown as it is. */
export class Expected extends Error {}

/** What may leave the server: redirects and Expected problems as they are, a plain sentence for everything else. */
export const forVisitors = (error: unknown) =>
  !(error instanceof Error) || error instanceof Expected
    ? error
    : new Error("Something went wrong on our side. Try again in a moment.");
