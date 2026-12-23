"use client";

import { useLanguage } from "../../words/client.tsx";

export default function ErrorPage({ retry }: { retry: () => void }) {
  const { broken, problems } = useLanguage();
  return (
    <div className="page section stack">
      <h1>{broken.title}</h1>
      <p className="muted">{problems.internal}</p>
      <button className="button main" onClick={() => retry()}>
        {broken.again}
      </button>
    </div>
  );
}
