/** What can go wrong because of the caller: a code for programs, a status of HTTP and a sentence for people. */
const problems = {
  noKey: [401, "Send your key: Authorization: Bearer <key>"],
  notAllowed: [403, "This key may not do that"],
  missing: [404, "There is nothing here"],
  noAgent: [404, "There is no agent with this name. GET /v1/agents lists them"],
  notJson: [415, "Send JSON, with Content-Type: application/json"],
  wrong: [400, "Something in the request is wrong"],
  other: [409, "This id already stands for something else"],
  busy: [409, "It is changing right now. Try again"],
  noMoney: [429, "The money for today is used up"],
  noCalls: [404, "Nobody can call here: the service has no CALL_MODEL"],
  noLine: [502, "The line is dead. Try again in a moment"],
  decided: [409, "This question has its answer already, or nobody asks it any more"],
} as const;

export type Problem = keyof typeof problems;

export class Expected extends Error {
  constructor(
    readonly code: Problem,
    /** Instead of the sentence above. */
    readonly why?: string,
  ) {
    super(code);
  }
  answer() {
    const [status, message] = problems[this.code];
    return Response.json({ error: { code: this.code, message: this.why ?? message } }, { status });
  }
}
