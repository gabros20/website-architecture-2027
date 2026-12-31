"use client";

import type { ReactNode } from "react";
import { useLanguage } from "../../words/client.tsx";
import { localize } from "../../words/locales.ts";

/** A link to a page of selling, in the language of the visitor. */
export const To = ({ path, className, children }: { path: string; className?: string; children: ReactNode }) => (
  <a href={localize(path, useLanguage().locale)} className={className}>
    {children}
  </a>
);
