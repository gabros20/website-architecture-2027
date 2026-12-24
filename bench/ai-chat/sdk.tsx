// The same window as the documentation of the AI SDK builds it, with the Markdown package most people take.
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const transport = new DefaultChatTransport({ api: "/api/sdk" });

function Chat() {
  const [text, setText] = useState("");
  const { messages, sendMessage, status } = useChat({ transport });
  const busy = status === "submitted" || status === "streaming";
  return (
    <>
      <main data-busy={busy}>
        {messages.map((message) =>
          message.role === "user" ? (
            <p key={message.id}>{message.parts.map((part) => (part.type === "text" ? part.text : ""))}</p>
          ) : (
            <div key={message.id} className="answer">
              {message.parts.map((part, i) => part.type === "text" && <ReactMarkdown key={i} remarkPlugins={[remarkGfm]}>{part.text}</ReactMarkdown>)}
            </div>
          ),
        )}
      </main>
      <form onSubmit={(e) => { e.preventDefault(); void sendMessage({ text }); setText(""); }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} />
        <button disabled={busy}>Send</button>
      </form>
    </>
  );
}

createRoot(document.querySelector("#app")!).render(<Chat />);
