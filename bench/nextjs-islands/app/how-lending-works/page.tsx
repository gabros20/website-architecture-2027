import type { Metadata } from "next";
import Link from "next/link";
import { en } from "../../words/en.ts";

const w = en.lending;
export const metadata: Metadata = { title: w.title, description: w.description };

export default function HowLendingWorks() {
  return (
    <div className="page section stack text">
      <h1>{w.heading}</h1>
      <p>{w.lead}</p>
      <h2>{w.collect}</h2>
      <p>{w.collectText}</p>
      <h2>{w.back}</h2>
      <p>{w.backText}</p>
      <h2>{w.longer}</h2>
      <p>{w.longerText}</p>
      <Link className="button main" href="/plan">
        {w.action}
      </Link>
    </div>
  );
}
