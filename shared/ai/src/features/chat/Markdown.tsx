import { Link } from "@tanstack/react-router";
import { marked, type Token, type Tokens } from "marked";
import { createContext, memo, use, useState, type ReactNode } from "react";
import { hostBeside } from "../../lib/host.ts";
import { useWords } from "../../words/index.ts";
import { splitCites, type Source } from "./sources.ts";

/**
 * Shows what a model wrote. It becomes elements, never HTML, so nothing in it can run. A picture shows as a link: its
 * address could carry words of the conversation to a stranger, and a browser loads pictures without asking.
 */
export function Markdown({ text }: { text: string }) {
  // Only the last block changes while an answer grows.
  return marked.lexer(text).map((block, i) => <Block key={i} raw={block.raw} block={block} />);
}

/** The sources this answer quotes, in the order of their first mention. */
export const Quoted = createContext<Source[]>([]);

/** "[12]" as a link to the passage. A number that no tool gave stays what the model wrote. */
function Cite({ n }: { n: number }) {
  const all = use(Quoted);
  const t = useWords().chat;
  const place = all.findIndex((s) => s.n === n);
  const source = all[place];
  return source ? (
    <sup>
      <SourceLink source={source} label={`${place + 1}: ${t.place(source.title, source.page)}`}>
        {place + 1}
      </SourceLink>
    </sup>
  ) : (
    `[${n}]`
  );
}

export function SourceLink({ source, label, children }: { source: Source; label?: string; children: ReactNode }) {
  return (
    <Link to="/files/$id" params={{ id: source.file }} search={{ at: source.at }} aria-label={label} title={label}>
      {children}
    </Link>
  );
}

const withCites = (text: string) =>
  text.includes("[")
    ? splitCites(text).map((part, i) =>
        typeof part === "string" ? part : part.map((n) => <Cite key={`${i}-${n}`} n={n} />),
      )
    : text;

const Block = memo(
  ({ block }: { raw: string; block: Token }) => show(block, 0),
  (a, b) => a.raw === b.raw,
);

const all = (tokens: Token[] | undefined): ReactNode => tokens?.map(show);

/** A link says where it leads when its words don't: they come from a model that may have read a stranger's page. */
const hostOf = (words: string, href: string) => {
  const url = URL.parse(href);
  return url && hostBeside(words, url);
};

/** Web and mail addresses only. "javascript:" and the rest stay text. */
const safe = (href: string) => (/^(https?:\/\/|mailto:)/i.test(href) ? href : undefined);

function show(token: Token, key: number): ReactNode {
  switch (token.type) {
    case "paragraph":
      return <p key={key}>{all(token.tokens)}</p>;
    case "heading": {
      // The page has its own h1 and h2.
      const Tag = (["h3", "h4", "h5"] as const)[Math.min((token as Tokens.Heading).depth, 3) - 1]!;
      return <Tag key={key}>{all(token.tokens)}</Tag>;
    }
    case "list": {
      const { ordered, start, items } = token as Tokens.List;
      const lines = items.map((item, i) => <li key={i}>{all(item.tokens)}</li>);
      return ordered ? (
        <ol key={key} start={Number(start) || 1}>
          {lines}
        </ol>
      ) : (
        <ul key={key}>{lines}</ul>
      );
    }
    case "code":
      return <Code key={key} text={(token as Tokens.Code).text} />;
    case "blockquote":
      return <blockquote key={key}>{all(token.tokens)}</blockquote>;
    case "table":
      return <Table key={key} {...(token as Tokens.Table)} />;
    case "hr":
      return <hr key={key} />;
    case "br":
      return <br key={key} />;
    case "strong":
      return <strong key={key}>{all(token.tokens)}</strong>;
    case "em":
      return <em key={key}>{all(token.tokens)}</em>;
    case "del":
      return <del key={key}>{all(token.tokens)}</del>;
    case "codespan":
      return <code key={key}>{(token as Tokens.Codespan).text}</code>;
    case "checkbox":
      return (token as Tokens.Checkbox).checked ? "☑ " : "☐ ";
    case "link":
    case "image": {
      const { href, text } = token as Tokens.Link;
      const label = token.type === "link" ? all(token.tokens) : text || href;
      const host = hostOf(text, href);
      return safe(href) ? (
        <span key={key}>
          <a href={href} target="_blank" rel="noreferrer nofollow">
            {label}
          </a>
          {host && <span className="small muted"> ({host})</span>}
        </span>
      ) : (
        <span key={key}>{label}</span>
      );
    }
    case "space":
    case "def":
      return null;
    case "text":
      return token.tokens ? <span key={key}>{all(token.tokens)}</span> : withCites((token as Tokens.Text).text);
    case "escape":
      return (token as Tokens.Escape).text;
    default:
      return token.raw;
  }
}

function Table({ header, rows }: Tokens.Table) {
  return (
    <div className="scroll" role="region" tabIndex={0} aria-label={header.map((cell) => cell.text).join(", ")}>
      <table className="table">
        <thead>
          <tr>
            {header.map((cell, i) => (
              <th key={i}>{all(cell.tokens)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{all(cell.tokens)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Code({ text }: { text: string }) {
  const words = useWords().chat;
  return (
    <div className="snippet">
      <div className="scroll" role="region" tabIndex={0} aria-label={words.code}>
        <pre>
          <code>{text}</code>
        </pre>
      </div>
      <Copy text={text} label={words.copy} done={words.copied} />
    </div>
  );
}

export function Copy({ text, label, done }: { text: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button type="button" className="button quiet small" onClick={() => void copy()}>
      {copied ? done : label}
    </button>
  );
}
