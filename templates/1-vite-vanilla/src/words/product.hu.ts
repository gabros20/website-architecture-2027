import type en from "./product.en.ts";

export default {
  brand: "Nyomdaműhely",
  footer: "A nyomdaműhely csak mintatartalom, úgyhogy írd át a szövegeket, az adatokat és a tokeneket a sajátodra.",
} satisfies Record<keyof typeof en, string>;
