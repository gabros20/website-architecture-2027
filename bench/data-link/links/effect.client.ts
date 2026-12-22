import { Effect, Layer, ManagedRuntime } from "effect";
import * as Context from "effect/Context";
import { FetchHttpClient } from "effect/http";
import { RpcClient, RpcSerialization } from "effect/rpc";
import type { Client } from "../domain.ts";
import { Api } from "./effect.contract.ts";

class Link extends Context.Service<Link>()("Link", { make: RpcClient.make(Api) }) {}

export const connect = (origin: string): Client => {
  const Protocol = RpcClient.layerProtocolHttp({ url: `${origin}/rpc` }).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerJson]));
  const runtime = ManagedRuntime.make(Layer.effect(Link)(Link.make).pipe(Layer.provide(Protocol)));
  return {
    list: (kind) => runtime.runPromise(Effect.flatMap(Link, (api) => api.list({ kind: kind as "press" | undefined }))),
    book: (id, day) =>
      runtime.runPromise(
        Effect.flatMap(Link, (api) => api.book({ id, day })).pipe(
          Effect.as("booked" as const),
          Effect.catchTag("Taken", () => Effect.succeed("taken" as const)),
        ),
      ),
  };
};
