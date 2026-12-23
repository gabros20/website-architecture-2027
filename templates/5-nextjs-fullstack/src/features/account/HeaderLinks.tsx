"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useLanguage, useProblem } from "../../words/client.tsx";
import { delocalize, locales, localize, names } from "../../words/locales.ts";
import { callAuth, whenAccountChanges } from "./account.ts";

/** The same page in the other languages. An ordinary link: another language is another document. */
export function LanguageSwitch() {
  const { locale } = useLanguage();
  const search = useSearchParams().toString();
  const here = delocalize(usePathname()) + (search && `?${search}`);
  return locales
    .filter((other) => other !== locale)
    .map((other) => (
      <a className="button quiet" key={other} href={localize(here, other)} hrefLang={other} lang={other}>
        {names[other]}
      </a>
    ));
}

/** Another person signed in, or this one left, in another tab. A new document shows nothing of the one before. */
export function WatchAccount() {
  useEffect(() => whenAccountChanges(() => location.reload()), []);
  return null;
}

export function SignOut({ label }: { label: string }) {
  const { locale } = useLanguage();
  const say = useProblem();
  const [stillIn, setStillIn] = useState<string | null>(null);

  async function leave() {
    const failed = await callAuth("sign-out");
    setStillIn(failed);
    // Somebody at a shared computer has to know that the account is still open.
    if (failed) return;
    // A new document, so nothing this person saw stays in the memory of the tab.
    location.replace(localize("/", locale));
  }

  return (
    <>
      <button className="button quiet" onClick={() => void leave()}>
        {label}
      </button>
      {stillIn && (
        <p className="notice danger" role="alert">
          {say(stillIn)}
        </p>
      )}
    </>
  );
}
