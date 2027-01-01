"use client";

import { useLanguage } from "../../words/client.tsx";
import { localize } from "../../words/locales.ts";

/** The way to the pages for staff. Nothing for everybody else. */
export function StaffLinks({ places, title }: { places: { path: string; name: string }[]; title: string }) {
  const { locale } = useLanguage();
  if (!places.length) return null;
  return (
    <nav className="card stack" aria-label={title}>
      <h2>{title}</h2>
      <ul className="cluster">
        {places.map(({ path, name }) => (
          <li key={path}>
            <a href={localize(path, locale)}>{name}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
