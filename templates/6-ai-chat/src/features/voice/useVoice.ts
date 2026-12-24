import { useEffect, useRef, useState } from "react";
import { KINDS, LONGEST, MOST } from "./limits.ts";

type State = "off" | "asking" | "on" | "writing";

/** What a browser says when there is no recording, as a code of ours. */
const codes: Record<string, string> = {
  NotAllowedError: "voiceDenied",
  NotFoundError: "voiceMissing",
};

/** The browser shows a red sign until this is done. */
const turnOff = (mic: MediaStream) => mic.getTracks().forEach((track) => track.stop());

async function send(sound: Blob, language: string) {
  const response = await fetch("/api/voice", {
    method: "POST",
    headers: { "Content-Language": language },
    body: sound,
  }).catch(() => {
    throw new Error("offline");
  });
  const { text, code = "failed" } = (await response.json().catch(() => ({}))) as {
    text?: string;
    code?: string;
  };
  if (!text) throw new Error(code);
  return text;
}

/** Records somebody, and gives back what they said. */
export function useVoice(language: string, onText: (text: string) => void) {
  const [state, setState] = useState<State>("off");
  const [seconds, setSeconds] = useState(0);
  const [failed, setFailed] = useState<string>();
  const recorder = useRef<MediaRecorder>(undefined);
  const gone = useRef(false);

  /** Without words: somebody changed their mind. */
  function cancel() {
    const running = recorder.current;
    if (!running) return;
    recorder.current = undefined;
    running.stop();
    turnOff(running.stream);
    setState("off");
  }
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      if (recorder.current) turnOff(recorder.current.stream);
      recorder.current = undefined;
    };
  }, []);

  async function start() {
    setFailed(undefined);
    setSeconds(0);
    setState("asking");
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      // The question of the browser can stay open for long. By now the page may be another one.
      if (gone.current) turnOff(mic);
      else record(mic);
    } catch (error) {
      setState("off");
      setFailed(codes[error instanceof Error ? error.name : ""] ?? "voiceMissing");
    }
  }

  function record(mic: MediaStream) {
    const kind = Object.keys(KINDS).find((k) => MediaRecorder.isTypeSupported(k));
    // Speech is clear at 32 kilobits. Five minutes are 1.2 MB then.
    const now = new MediaRecorder(mic, {
      audioBitsPerSecond: 32_000,
      ...(kind && { mimeType: kind }),
    });
    const parts: Blob[] = [];
    let size = 0;
    const began = performance.now();
    now.ondataavailable = ({ data }) => {
      parts.push(data);
      size += data.size;
      const passed = (performance.now() - began) / 1000;
      setSeconds(Math.floor(passed));
      if (now.state === "recording" && (passed >= LONGEST || size > MOST - 200_000)) now.stop();
    };
    now.onstop = async () => {
      turnOff(mic);
      if (recorder.current !== now) return;
      recorder.current = undefined;
      setState("writing");
      try {
        const text = await send(new Blob(parts, { type: now.mimeType.split(";")[0]! }), language);
        if (!gone.current) onText(text);
      } catch (error) {
        setFailed(error instanceof Error ? error.message : "failed");
      }
      setState("off");
    };
    recorder.current = now;
    now.start(1000);
    setState("on");
  }

  return { state, seconds, failed, start, cancel, done: () => recorder.current?.stop() };
}
