// A chat window with the parts of templates/6-ai-chat: its own reader of the stream and its own Markdown.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Markdown } from "../../templates/6-ai-chat/src/features/chat/Markdown.tsx";
import { useAnswer } from "../../templates/6-ai-chat/src/features/chat/useAnswer.ts";

const nothing = () => {};

function Chat() {
  const [text, setText] = useState("");
  const { turns, send, busy } = useAnswer("bench", [], nothing);
  return (
    <>
      <main data-busy={busy}>
        {turns.map((turn) => (
          <article key={turn.id}>
            <p>{turn.question}</p>
            <div className="answer">{turn.parts.map((part, i) => part.type === "text" && <Markdown key={i} text={part.text} />)}</div>
          </article>
        ))}
      </main>
      <form onSubmit={(e) => { e.preventDefault(); void send(text); setText(""); }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} />
        <button disabled={busy}>Send</button>
      </form>
    </>
  );
}

createRoot(document.querySelector("#app")!).render(<Chat />);
