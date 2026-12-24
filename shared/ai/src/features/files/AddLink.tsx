import { useRouter } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Progress } from "../../lib/Progress.tsx";
import { useReady } from "../../lib/ready.ts";
import { problem, useWords } from "../../words/index.ts";
import { saveLink } from "./functions.ts";

/** Adds a page of the internet by its address. */
export function AddLink() {
  const words = useWords();
  const t = words.files;
  const id = useId();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<unknown>();
  const off = !useReady() || busy;

  async function add(form: HTMLFormElement) {
    const given = (new FormData(form).get("address") as string).trim();
    // People leave out the beginning, as they do in the browser.
    const address = /^https?:\/\//i.test(given) ? given : `https://${given}`;
    setFailed(undefined);
    if (!URL.canParse(address) || !new URL(address).hostname.includes(".")) return setFailed(new Error("address"));
    setBusy(true);
    try {
      await saveLink({ data: { id: crypto.randomUUID(), address } });
      form.reset();
      await router.invalidate();
    } catch (error) {
      setFailed(error);
    }
    return setBusy(false);
  }
  return (
    <form
      className="stack readable"
      method="post"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void add(event.currentTarget);
      }}
    >
      <div className="field">
        <label htmlFor={id}>{t.link}</label>
        <input
          id={id}
          className="input"
          name="address"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://"
          aria-describedby={`${id}hint`}
          aria-invalid={!!failed}
        />
        <p id={`${id}hint`} className="small muted">
          {t.linkHint}
        </p>
      </div>
      {busy && <Progress />}
      {!!failed && (
        <p className="notice danger" role="alert">
          {problem(words, failed)}
        </p>
      )}
      <p>
        <button className="button" disabled={off}>
          {busy ? words.chat.reading : t.addLink}
        </button>
      </p>
    </form>
  );
}
