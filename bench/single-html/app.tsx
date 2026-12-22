// The invitation page with React. The HTML and the CSS are the template's own. Only what changes is a component,
// placed into the same elements. That is the lightest fair way to use React on this page.
import { type ChangeEvent, type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";

type Side = "front" | "back";
interface Card { title: string; date: string; time: string; place: string; note: string; host: string; paper: string; drawing: string; seed: number; side: Side; id?: number }
type Inks = [string, string, string];

const SOURCE = `<!DOCTYPE html>\n${document.documentElement.outerHTML}`;
const start = document.getElementById("start")!;
const START = JSON.parse(start.textContent!) as Card;
const LENGTH = { title: 60, date: 10, time: 5, place: 90, note: 220, host: 60 };
const PAPERS: Record<string, Inks> = {
  vermilion: ["#bc2408", "#fff6ee", "#2a0a04"], raspberry: ["#9c2363", "#fdeaf3", "#2c0619"], violet: ["#6838a8", "#f3ecff", "#1c0c33"],
  cobalt: ["#204abe", "#eef3ff", "#081642"], teal: ["#006761", "#e6faf7", "#00201e"], plain: ["#efece3", "#181715", "#bc2408"],
};
const at = (id: string) => document.getElementById(id)!;

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const toLink = (state: Card) => `#card=${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(state)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
function fromLink(hash: string): unknown {
  try {
    const text = atob(hash.slice("#card=".length).replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(text, (c) => c.charCodeAt(0))));
  } catch { return null; }
}

type Drawing = (props: { next: () => number; inks: Inks }) => ReactNode;
const DRAWINGS: Record<string, Drawing> = {
  rays({ next, inks: [, ink, dark] }) {
    const count = 9 + Math.floor(next() * 9), x = 90 + next() * 240, y = 90 + next() * 200, inner = 26 + next() * 40, turn = next() * 360;
    return Array.from({ length: count }, (_, i) => <path key={i} fill={i % 5 === 2 ? dark : ink} transform={`rotate(${turn + (i * 360) / count} ${x} ${y})`} d={`M${x - 3} ${y - inner}h9L${x + 13 + (170 / count) * 2} ${y - 560}H${x - 13 - 170 / count}z`} />);
  },
  rings({ next, inks: [, ink, dark] }) {
    const x = 60 + next() * 300, y = 40 + next() * 300, step = 17 + next() * 15;
    return Array.from({ length: 17 }, (_, i) => <circle key={i} cx={x + i * (next() * 5 - 2)} cy={y + i * 1.5} r={10 + i * step} fill="none" stroke={i % 6 === 3 ? dark : ink} strokeWidth={step * (0.28 + next() * 0.4)} />);
  },
  dots({ next, inks: [, ink, dark] }) {
    const x = next() * 420, y = next() * 380, size = 21, reach = 300 + next() * 160;
    return Array.from({ length: 20 * 21 }, (_, i) => {
      const cx = (i % 21) * size + (Math.floor(i / 21) % 2) * (size / 2), cy = Math.floor(i / 21) * size;
      const r = size * 0.66 * Math.max(0, 1 - Math.hypot(cx - x, cy - y) / reach);
      return r > 0.7 && <circle key={i} cx={cx} cy={cy} r={r.toFixed(1)} fill={r > size * 0.55 ? dark : ink} />;
    });
  },
  folds({ next, inks: [, ink, dark] }) {
    const count = 5 + Math.floor(next() * 5), width = 420 / count, lean = 30 + next() * 90;
    return Array.from({ length: count }, (_, i) => {
      const x = i * width, top = 40 + next() * 60, down = i % 2 ? lean : 0, up = i % 2 ? 0 : lean;
      return <path key={i} fill={i % 2 ? ink : dark} fillOpacity={i % 2 ? 1 : 0.85} d={`M${x} ${top + down}L${x + width + 0.5} ${top + up}V400H${x}z`} />;
    });
  },
};

function clean(input: unknown): Card {
  const given = input as Partial<Card> | null, card = { ...START };
  for (const [name, max] of Object.entries(LENGTH)) {
    const field = name as keyof typeof LENGTH, value = given?.[field];
    if (typeof value === "string") card[field] = value.slice(0, max);
  }
  if (given?.paper && Object.hasOwn(PAPERS, given.paper)) card.paper = given.paper;
  if (given?.drawing && Object.hasOwn(DRAWINGS, given.drawing)) card.drawing = given.drawing;
  if (Number.isInteger(given?.seed)) card.seed = given!.seed! >>> 0;
  card.side = given?.side === "back" ? "back" : "front";
  return card;
}

const key = `invitation-${START.id ?? "new"}`;
function useCard() {
  const [card, setCard] = useState(() => {
    if (location.hash.startsWith("#card=")) {
      const given = fromLink(location.hash);
      history.replaceState(null, "", location.pathname + location.search);
      if (given) return clean(given);
    }
    try { return clean({ ...START, ...(JSON.parse(localStorage.getItem(key) ?? "{}") as object) }); } catch { return clean(START); }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(card)); } catch {} }, [card]);
  return [card, (change: Partial<Card>) => setCard((old) => clean({ ...old, ...change }))] as const;
}
const day = (date: string) => {
  const when = new Date(`${date}T12:00`);
  return Number.isNaN(when.getTime()) ? "" : when.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
};

function App() {
  const [card, set] = useCard();
  const [said, say] = useState("Your card is saved in this browser as you type.");
  const Drawing = DRAWINGS[card.drawing]!;
  const inks = PAPERS[card.paper]!;
  const field = (name: keyof typeof LENGTH) => ({
    id: name, name, className: "input", value: card[name], maxLength: LENGTH[name],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set({ [name]: e.target.value, side: name === "title" ? "front" : "back" }),
  });
  async function copy(text: string, done: string) {
    try { await navigator.clipboard.writeText(text); say(done); } catch { say(`Copy this: ${text}`); }
  }
  function save() {
    const mine = JSON.stringify({ ...card, id: Date.now() }).replace(/</g, "\\u003c");
    const file = new Blob([SOURCE.replace(start.textContent!, () => mine)], { type: "text/html" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: "invitation.html" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say("Saved. The file is this page with your card in it, and it works offline.");
  }
  useEffect(() => {
    const el = at("card");
    el.dataset.side = card.side;
    el.style.setProperty("--paper", inks[0]);
    el.style.setProperty("--ink", inks[1]);
  }, [card.side, inks]);

  return (
    <>
      {createPortal(<>
        <div className="face front">
          <svg viewBox="0 0 420 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><Drawing next={random(card.seed)} inks={inks} /></svg>
          <p>{card.title || "Your headline"}</p>
        </div>
        <div className="face back">
          <p className="when">{[day(card.date), card.time].filter(Boolean).join(", ")}</p>
          <p className="where">{card.place}</p>
          <p className="note">{card.note}</p>
          <p className="host">{card.host}</p>
        </div>
      </>, at("card"))}
      {createPortal(<>
        <button className="button" id="flip" onClick={() => set({ side: card.side === "back" ? "front" : "back" })}>Turn it over</button>
        <button className="button" onClick={() => set({ seed: card.seed + 1, side: "front" })}>Another drawing</button>
      </>, document.querySelector(".stage .cluster")!)}
      {createPortal(<>
        <div className="field"><label htmlFor="title">Headline</label><input {...field("title")} /></div>
        <div className="two">
          <div className="field"><label htmlFor="date">Day</label><input type="date" {...field("date")} /></div>
          <div className="field"><label htmlFor="time">Time</label><input type="time" {...field("time")} /></div>
        </div>
        <div className="field"><label htmlFor="place">Place</label><input {...field("place")} /></div>
        <div className="field"><label htmlFor="note">Message</label><textarea {...field("note")} /></div>
        <div className="field"><label htmlFor="host">From</label><input {...field("host")} /></div>
        <fieldset><legend>Paper</legend><div className="cluster">
          {Object.entries(PAPERS).map(([name, [paper]]) => <button key={name} type="button" className="swatch" style={{ "--swatch": paper } as object} data-key={`p-${name}`} aria-pressed={name === card.paper} aria-label={name} onClick={() => set({ paper: name })} />)}
        </div></fieldset>
        <fieldset><legend>Drawing</legend><div className="cluster">
          {Object.keys(DRAWINGS).map((name) => <button key={name} type="button" className="button" data-key={`d-${name}`} aria-pressed={name === card.drawing} onClick={() => set({ drawing: name, side: "front" })}>{name[0]!.toUpperCase() + name.slice(1)}</button>)}
        </div></fieldset>
        <div className="cluster">
          <button type="button" className="button main" onClick={() => window.print()}>Print the card</button>
          <button type="button" className="button" onClick={() => void copy(location.href.split("#")[0] + toLink(card), "Link copied. It holds the whole card.")}>Copy a link to it</button>
          <button type="button" className="button" onClick={save}>Save it as a file</button>
        </div>
        <p className="small muted" role="status">{said}</p>
      </>, at("form"))}
      {createPortal(JSON.stringify(card, null, 2), at("data"))}
    </>
  );
}
createRoot(document.createElement("div")).render(<App />);
