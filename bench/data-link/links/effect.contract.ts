import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

export class Taken extends Schema.TaggedError<Taken>()("Taken", {}) {}

const Item = Schema.Struct({ id: Schema.String, name: Schema.String, kind: Schema.String, free: Schema.Boolean });
const Day = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/));

export class Api extends RpcGroup.make(
  Rpc.make("list", { payload: { kind: Schema.optional(Schema.Literals(["press", "cutter"])) }, success: Schema.Array(Item) }),
  Rpc.make("book", { payload: { id: Schema.NonEmptyString, day: Day }, success: Schema.Struct({ id: Schema.String, day: Day }), error: Taken }),
) {}
