import { Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";
import { RpcSerialization, RpcServer } from "effect/rpc";
import { book, list } from "../domain.ts";
import { Api, Taken } from "./effect.contract.ts";

const Handlers = Api.toLayer({
  list: ({ kind }) => Effect.succeed(list(kind)),
  book: ({ id, day }) => {
    const booked = book(id, day);
    return booked ? Effect.succeed(booked) : Effect.fail(new Taken());
  },
});

const App = RpcServer.layerHttp({ group: Api, path: "/rpc", protocol: "http" }).pipe(Layer.provide(Handlers), Layer.provide(RpcSerialization.layerJson));
const web = HttpRouter.toWebHandler(App, { disableLogger: true });

export const fetch = (request: Request): Promise<Response> => web.handler(request);
