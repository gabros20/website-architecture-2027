import { useEffect, useRef } from "react";
import { useReady } from "../../lib/ready.ts";
import { problem, useWords } from "../../words/index.ts";
import { KINDS } from "./kinds.ts";
import type { useUploads } from "./useUploads.ts";

const accept = KINDS.map((kind) => `.${kind}`).join();

/** The button that opens the file chooser. Dropping files anywhere on the page works too. */
export function AddFiles({ add }: Pick<ReturnType<typeof useUploads>, "add">) {
  const input = useRef<HTMLInputElement>(null);
  const t = useWords().chat;
  useEffect(() => {
    // Words that somebody drags into a field are none of our business.
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files");
    // Without the first one a browser opens the file instead of giving it to us.
    const over = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      void add(event.dataTransfer?.files ?? []);
    };
    addEventListener("dragover", over);
    addEventListener("drop", drop);
    return () => {
      removeEventListener("dragover", over);
      removeEventListener("drop", drop);
    };
  }, [add]);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={accept}
        onChange={(event) => {
          void add(event.target.files ?? []);
          // Choosing the same file again has to count as a change.
          event.target.value = "";
        }}
      />
      <button type="button" className="button" disabled={!useReady()} onClick={() => input.current?.click()}>
        {t.addFile}
      </button>
    </>
  );
}

/** The files that were just chosen, and how far each one is. */
export function Uploads({ uploads, leaveOut }: Pick<ReturnType<typeof useUploads>, "uploads" | "leaveOut">) {
  const words = useWords();
  const t = words.chat;
  if (!uploads.length) return null;
  return (
    <ul className="uploads small" aria-live="polite">
      {uploads.map(({ id, name, ready, failed, at }) => (
        <li key={id} className={failed ? "notice danger" : "badge"}>
          <span>
            {name}
            {failed ? `: ${problem(words, failed)}` : !ready && ` ${t.reading} ${at ?? ""}`}
          </span>
          {(ready || failed) && (
            <button type="button" className="leave" aria-label={t.leaveOut(name)} onClick={() => leaveOut(id)}>
              ×
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
