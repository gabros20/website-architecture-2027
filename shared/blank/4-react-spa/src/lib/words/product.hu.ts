import type * as english from "./product.en.ts";

export const product: typeof english.product = {
  title: "Az alkalmazásod",
  brand: "Az alkalmazásod",
  description: "Egy mondat arról, mire jó ez az alkalmazás és kinek szól.",
  start: "Kezdőlap",
  hello: (name) => `Szia, ${name}!`,
  lead: "Írd le egy mondatban, mit lehet itt csinálni.",
};
