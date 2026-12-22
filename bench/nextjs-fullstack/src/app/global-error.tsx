"use client";

import ErrorPage from "./error.tsx";
import "../styles/index.css";

/** For an error in the layout itself, such as a database that does not answer. It replaces the whole document. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>This page did not load</title>
        <main id="main">
          <ErrorPage {...props} />
        </main>
      </body>
    </html>
  );
}
