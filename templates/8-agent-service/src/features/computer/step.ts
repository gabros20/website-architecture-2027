import { z } from "../../lib/zod.ts";

/** The screen has always this size, so a place on it stays what it is. */
export const [WIDTH, HEIGHT] = [1280, 800];

const Point = z.tuple([z.number().check(z.gte(0), z.lt(WIDTH)), z.number().check(z.gte(0), z.lt(HEIGHT))]);
/** The number of an element, or a place on the picture. */
const Where = z.union([z.int().check(z.gte(1)), Point]);
const words = z.string().check(z.minLength(1), z.maxLength(5_000));
const short = z.string().check(z.minLength(1), z.maxLength(200));
const button = z.optional(z.enum(["right", "middle"]));
const times = z.optional(z.int().check(z.gte(1), z.lte(3)));
const notches = z.int().check(z.gte(-50), z.lte(50));

/** What an agent can do. deploy/sandbox/desk.ts does it. */
export const Step = z.union([
  z.strictObject({ click: Where, times, button }),
  z.strictObject({ type: words, into: z.optional(Where) }),
  z.strictObject({ key: short }),
  z.strictObject({ scroll: notches, at: z.optional(Where) }),
  z.strictObject({ drag: z.tuple([Where, Where]) }),
  z.strictObject({ open: z.string().check(z.minLength(1), z.maxLength(2_000)) }),
  z.strictObject({ window: short }),
  z.strictObject({ wait: short }),
]);

/** What a person can do who took over: they see a picture and no numbers. */
export const Hand = z.union([
  z.strictObject({ click: Point, times, button }),
  z.strictObject({ type: words }),
  z.strictObject({ key: short }),
  z.strictObject({ scroll: notches, at: Point }),
  z.strictObject({ drag: z.tuple([Point, Point]) }),
]);
export type Hand = z.infer<typeof Hand>;
/** Nothing in `steps` only takes the computer. `release` gives it back to the agent. */
export const Hands = z.strictObject({
  steps: z.prefault(z.array(Hand).check(z.maxLength(20)), []),
  release: z.prefault(z.boolean(), false),
});
