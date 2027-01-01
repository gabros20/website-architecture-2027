"use client";

import { useState } from "react";
import { useReady } from "../../lib/ready.ts";
import { useLanguage } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { delocalize, localize } from "../../words/locales.ts";
import { AuthForm } from "../account/AuthForm.tsx";
import { AppCode, SpareCode } from "./step.ts";

interface Props {
  /** Where to go afterwards. An address on this site: the page has checked it. */
  next?: string | undefined;
  t: Words["secondStep"]["ask"];
}

/** Comes after the password. */
export function Ask({ next = "/account", t }: Props) {
  const { locale } = useLanguage();
  const ready = useReady();
  const [isLost, setIsLost] = useState(false);
  return (
    <div className="card stack">
      <h1>{t.title}</h1>
      <p>{isLost ? t.spare.text : t.text}</p>
      <AuthForm
        key={String(isLost)}
        call={isLost ? "two-factor/verify-backup-code" : "two-factor/verify-totp"}
        schema={isLost ? SpareCode : AppCode}
        fields={[
          isLost
            ? { name: "code", label: t.spare.code, autoComplete: "off", autoCapitalize: "none", spellCheck: false }
            : { name: "code", label: t.code, inputMode: "numeric", autoComplete: "one-time-code" },
        ]}
        send={t.send}
        leaves
        // A new document: what this tab remembers was made for a visitor without an account.
        done={() => location.replace(localize(delocalize(next), locale))}
      >
        <button className="button quiet" type="button" disabled={!ready} onClick={() => setIsLost(!isLost)}>
          {isLost ? t.spare.back : t.lost}
        </button>
      </AuthForm>
      <p className="small">
        <a href={`${localize("/sign-in", locale)}?${new URLSearchParams({ next })}`}>{t.again}</a>
      </p>
    </div>
  );
}
