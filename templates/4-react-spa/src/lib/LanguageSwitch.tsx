import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useRouter } from "@tanstack/react-router";
import type { MouseEvent } from "react";
import { langs, languages, remember, setLang, useLang, type Lang } from "../words/index.ts";

/** A link to the same page in each other language, named in that language. Nothing when the app has one. */
export function LanguageSwitch() {
  const lang = useLang();
  return langs.filter((other) => other !== lang).map((other) => <LanguageLink key={other} other={other} />);
}

function LanguageLink({ other }: { other: Lang }) {
  const router = useRouter();
  const client = useQueryClient();
  const { pathname, searchStr } = useLocation();
  const search = new URLSearchParams(searchStr);
  search.set("lang", other);
  const href = `${pathname}?${search}`;

  async function change(event: MouseEvent) {
    // A click that opens a new tab stays a normal link.
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    try {
      remember(other);
      await setLang(other);
    } catch {
      location.assign(href);
      return;
    }
    // Names from the API and the titles of the routes are in the old language until they are read again.
    void client.invalidateQueries();
    void router.invalidate();
  }

  return (
    <a className="button quiet" href={href} hrefLang={other} lang={other} onClick={(event) => void change(event)}>
      {languages[other].name}
    </a>
  );
}
