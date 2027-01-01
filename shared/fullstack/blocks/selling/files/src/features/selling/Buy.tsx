"use client";

import { useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { Go } from "./Go.tsx";
import type { ProductName } from "./products.ts";
import { type Offer, priceOf } from "./selling.ts";

interface Props {
  product: ProductName;
  offers: Offer[];
  /** From a link with ?code=. Without it nobody is asked for one. */
  code: string;
  t: Words["selling"]["buy"];
}

export function Buy({ product, offers, code, t }: Props) {
  const { locale } = useLanguage();
  const [chosen, choose] = useState(offers[0]?.key);
  const offer = offers.find(({ key }) => key === chosen);
  if (!offer) return <p className="empty">{t.closed}</p>;
  return (
    <div className="card stack readable">
      {offers.length > 1 ? (
        <fieldset className="offers">
          <legend>{t.which}</legend>
          {offers.map((one) => (
            <label className="offer" key={one.key}>
              <input type="radio" name="price" checked={one === offer} onChange={() => choose(one.key)} />
              {priceOf(one, locale)}
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="lead">{priceOf(offer, locale)}</p>
      )}
      <Go act="buy" label={t.send} fields={{ product, price: offer.key }}>
        {() => (
          <>
            {code && (
              <Field label={t.code}>
                {(props) => (
                  <input
                    className="input"
                    name="code"
                    defaultValue={code}
                    maxLength={60}
                    autoComplete="off"
                    {...props}
                  />
                )}
              </Field>
            )}
            {!offer.every && (
              <label className="offer">
                <input type="checkbox" name="gift" />
                {t.gift}
              </label>
            )}
          </>
        )}
      </Go>
      <p className="muted small">{offer.every ? t.monthly : t.once}</p>
    </div>
  );
}
