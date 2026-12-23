import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useRouter } from "@tanstack/react-router";
import type { MouseEvent } from "react";
import { remember, setLang, useLang } from "../words/index.ts";

/** A link to the same page in the other language, named in that language. */
export function LanguageSwitch() {
  const lang = useLang();
  const router = useRouter();
  const client = useQueryClient();
  const { pathname, searchStr } = useLocation();
  const other = lang === "en" ? "hu" : "en";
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
      {other === "hu" ? "Magyar" : "English"}
    </a>
  );
}
