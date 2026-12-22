"use client";

import { forVisitors } from "../lib/expected.ts";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const shown = forVisitors(error);
  return (
    <div className="page section stack">
      <h1>This page did not load</h1>
      <p className="muted">{shown instanceof Error ? shown.message : "Something went wrong."}</p>
      <button className="button main" onClick={() => retry()}>
        Try again
      </button>
    </div>
  );
}
