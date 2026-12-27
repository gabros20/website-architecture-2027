"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useLanguage, useProblem } from "../../words/client.tsx";
import { delocalize, locales, localize, names } from "../../words/locales.ts";
import { Progress } from "../../lib/Progress.tsx";
import { useReady } from "../../lib/ready.ts";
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

const HALF_A_DAY = 12 * 3_600_000;

export function WatchAccount({ signedIn }: { signedIn: boolean }) {
  // Another person signed in, or this one left, in another tab. A new document shows nothing of the one before.
  useEffect(() => whenAccountChanges(() => location.reload()), []);
  // Somebody who keeps coming back stays signed in. When this fails, the next page tries again.
  useEffect(() => {
    if (!signedIn) return undefined;
    const stay = () => void fetch("/api/session", { method: "POST" }).catch(() => {});
    stay();
    const clock = setInterval(stay, HALF_A_DAY);
    return () => clearInterval(clock);
  }, [signedIn]);
  return null;
}

export function SignOut({ label }: { label: string }) {
  const { locale } = useLanguage();
  const say = useProblem();
  const [stillIn, setStillIn] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const ready = useReady();

  async function leave() {
    setLeaving(true);
    const failed = await callAuth("sign-out");
    // Somebody at a shared computer has to know that the account is still open.
    setStillIn(failed);
    if (failed) return setLeaving(false);
    // A new document, so nothing this person saw stays in the memory of the tab.
    return location.replace(localize("/", locale));
  }

  return (
    <>
      {leaving && <Progress />}
      <button className="button quiet" disabled={!ready || leaving} onClick={() => void leave()}>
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
