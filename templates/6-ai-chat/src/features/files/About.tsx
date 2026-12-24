import { useLanguage } from "../../words/client.tsx";
import { useWords } from "../../words/index.ts";
import type { About as Known } from "./kinds.ts";

/** Where a page is from, who wrote it and when. */
export function About({ about }: { about: Extract<Known, { kind: "link" }> }) {
  const t = useWords().files;
  const { locale } = useLanguage();
  const { address, author, published, site } = about;
  const day = new Date(published ?? "");
  return (
    <p className="muted">
      {[
        author && `${t.by}: ${author}`,
        published &&
          `${t.on}: ${Number.isNaN(day.valueOf()) ? published : day.toLocaleDateString(locale, { dateStyle: "long", timeZone: "UTC" })}`,
      ]
        .filter(Boolean)
        .join(" · ")}{" "}
      {t.from}:{" "}
      <a href={address} rel="noreferrer nofollow" target="_blank">
        {site ?? new URL(address).host}
      </a>
    </p>
  );
}
