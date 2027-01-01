"use client";

import { useRef } from "react";
import { useReady } from "../../lib/ready.ts";
import { Sure } from "../../lib/Sure.tsx";
import { useChange } from "../../lib/useChange.tsx";
import { useTime } from "../../lib/useTime.ts";
import { useLanguage, useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { dropUpload } from "./actions.ts";
import { NewFile, TYPES } from "./input.ts";
import type { uploadsOf } from "./store.server.ts";
import { type Sending, useUploads } from "./useUploads.ts";

interface Props {
  uploads: Awaited<ReturnType<typeof uploadsOf>>;
  t: Words["uploads"];
}

/** Choosing files, sending them, and the ones that are there. */
export function Uploads({ uploads, t }: Props) {
  const { intl } = useLanguage();
  const ready = useReady();
  const input = useRef<HTMLInputElement>(null);
  const { files, add, again, stop } = useUploads();
  const { change, off, wrong } = useChange();
  const { day } = useTime();
  const size = (bytes: number) => {
    const isBig = bytes >= 1_000_000;
    return new Intl.NumberFormat(intl, {
      style: "unit",
      unit: isBig ? "megabyte" : "kilobyte",
      maximumFractionDigits: isBig ? 1 : 0,
    }).format(Math.max(1, bytes / (isBig ? 1_000_000 : 1000)));
  };
  return (
    <>
      <div className="cluster">
        <input
          ref={input}
          type="file"
          multiple
          hidden
          aria-label={t.add}
          accept={TYPES.join()}
          onChange={(event) => {
            add(event.currentTarget.files ?? []);
            // The same file again has to count as a change.
            event.currentTarget.value = "";
          }}
        />
        <button type="button" className="button main" disabled={!ready} onClick={() => input.current?.click()}>
          {t.add}
        </button>
        <span className="muted">{t.which}</span>
      </div>
      {files.length > 0 && <Underway files={files} again={again} stop={stop} t={t} />}
      {wrong}
      {uploads.length + files.length === 0 && <p className="empty">{t.none}</p>}
      {uploads.length > 0 && (
        <ul className="stack">
          {uploads.map((one) => (
            <li className="card readable cluster between" key={one.id}>
              <span>
                {/* A new address each time: the one of the store works for a minute. */}
                <a href={`/api/uploads/${one.id}`}>{one.name}</a>
                <br />
                <span className="small muted">
                  {size(one.size)}, {day(one.createdAt)}
                </span>
              </span>
              <span className="cluster">
                <Sure
                  ask={t.remove.ask}
                  yes={t.remove.yes}
                  no={t.remove.no}
                  label={`${t.remove.yes} ${one.name}`}
                  off={off}
                  run={() => change(() => dropUpload({ id: one.id }))}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

interface UnderwayProps {
  files: Sending[];
  again: (one: Sending) => void;
  stop: (key: string) => void;
  t: Words["uploads"];
}

/** The ones that aren't there yet. */
export function Underway({ files, again, stop, t }: UnderwayProps) {
  const say = useProblem();
  return (
    <ul className="stack" aria-label={t.underway}>
      {files.map((one) => (
        <li className="card readable stack" key={one.key}>
          <div className="cluster between">
            <strong>{one.file.name}</strong>
            <span className="cluster">
              {/* A wrong kind, or one that is too large, stays so. */}
              {one.failed && NewFile.safeParse({ type: one.file.type, size: one.file.size }).success && (
                <button type="button" className="button" onClick={() => again(one)}>
                  {t.again}
                </button>
              )}
              <button
                type="button"
                className="button quiet"
                aria-label={`${one.failed ? t.leaveOut : t.stop} ${one.file.name}`}
                onClick={() => stop(one.key)}
              >
                {one.failed ? t.leaveOut : t.stop}
              </button>
            </span>
          </div>
          {one.failed ? (
            <p className="notice danger" role="alert">
              {say(one.failed)}
            </p>
          ) : one.share === null ? (
            <p className="muted">{t.waits}</p>
          ) : (
            <progress aria-label={one.file.name} value={one.share} max={1} />
          )}
        </li>
      ))}
    </ul>
  );
}
