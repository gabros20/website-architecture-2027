import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { useWords } from "../../words/index.ts";
import { tableOf, type Chart, type Table } from "./artifact.ts";
import { between, parts, scale, shownLabels } from "./scale.ts";

type Say = (value: number | null) => string;
const color = (i: number): CSSProperties => ({ "--series": `var(--color-chart-${i + 1})` }) as CSSProperties;

export function DataTable({ table: { columns, rows }, label }: { table: Table; label: string }) {
  const { intl } = useWords();
  const format = new Intl.NumberFormat(intl, { maximumFractionDigits: 6 });
  return (
    <div className="scroll" role="region" tabIndex={0} aria-label={label}>
      <table className="table">
        <thead>
          <tr>
            {columns.map((name, i) => (
              <th key={i} className={rows.some((row) => typeof row[i] === "number") ? "num" : undefined}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((value, i) =>
                typeof value === "number" ? (
                  <td key={i} className="num">
                    {format.format(value)}
                  </td>
                ) : (
                  <td key={i}>{value}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ChartView({ chart, title }: { chart: Chart; title: string }) {
  const words = useWords();
  const t = words.artifacts;
  const format = new Intl.NumberFormat(words.intl, { maximumFractionDigits: 2 });
  const say: Say = (value) => (value === null ? t.unknown : format.format(value) + (chart.unit ?? ""));
  const Drawing = chart.type === "bar" ? Bars : Lines;
  return (
    <figure className="chart stack">
      {chart.series.length > 1 && (
        <ul className={`legend small ${chart.type}`}>
          {chart.series.map(({ name }, i) => (
            <li key={i} style={color(i)}>
              {name}
            </li>
          ))}
        </ul>
      )}
      <Drawing chart={chart} say={say} title={title} />
      <details className="small">
        <summary>{t.numbers}</summary>
        <DataTable table={tableOf(chart)} label={title} />
      </details>
    </figure>
  );
}

interface DrawingProps {
  chart: Chart;
  say: Say;
  title: string;
}

/** Lying bars: there is room for long names, on a phone too. Every bar says its number. */
function Bars({ chart: { labels, series }, say }: DrawingProps) {
  const [low, high] = between(series, true);
  const at = (value: number) => ((value - low) / (high - low)) * 100;
  return (
    <ul className="bars">
      {labels.map((label, i) => (
        <li key={i}>
          <span>{label}</span>
          {series.map(({ name, values }, s) => {
            const value = values[i] ?? null;
            const [from, to] = [at(Math.min(0, value ?? 0)), at(Math.max(0, value ?? 0))];
            const place = { ...color(s), insetInlineStart: `${from}%`, inlineSize: `${to - from}%` };
            return (
              <span key={s} className="amount">
                {series.length > 1 && <span className="sr">{name}: </span>}
                <span className="track">
                  <span className={(value ?? 0) < 0 ? "minus" : undefined} style={place} />
                </span>
                <span className="small">{say(value)}</span>
              </span>
            );
          })}
        </li>
      ))}
    </ul>
  );
}

function Lines({ chart: { labels, series }, say, title }: DrawingProps) {
  const [active, setActive] = useState<number>();
  const ticks = scale(...between(series, false));
  const [low, high] = [ticks[0]!, ticks.at(-1)!];
  const last = labels.length - 1;
  const x = (i: number) => (last ? (i / last) * 100 : 50);
  const y = (value: number) => 100 - ((value - low) / (high - low)) * 100;
  const now = active ?? last;

  function point({ clientX, currentTarget }: PointerEvent) {
    const { left, width } = currentTarget.getBoundingClientRect();
    setActive(Math.round(Math.min(1, Math.max(0, (clientX - left) / width)) * last));
  }
  function keys(event: KeyboardEvent) {
    const next = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(Math.min(last, Math.max(0, next)));
  }
  return (
    <div className="lines">
      <div className="ticks small" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick}>{say(tick)}</span>
        ))}
      </div>
      {/* A keyboard moves along the line like along a slider, and a screen reader says the numbers there. */}
      <div
        className="plot"
        role="slider"
        tabIndex={0}
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={now}
        aria-valuetext={`${labels[now]}. ${series.map((s) => `${s.name}: ${say(s.values[now] ?? null)}`).join(", ")}`}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={() => setActive(undefined)}
        onBlur={() => setActive(undefined)}
        onKeyDown={keys}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {ticks.map((tick) => (
            <path key={tick} className="grid-line" d={`M0 ${y(tick)}H100`} />
          ))}
          {series.map(({ values }, s) => (
            <path
              key={s}
              style={color(s)}
              d={parts(values)
                .map((part) => `M${part.map(([i, value]) => `${x(i)} ${y(value)}`).join("L")}`)
                .join("")}
            />
          ))}
        </svg>
        {series.flatMap(({ values }, s) =>
          // A value between two unknown ones has no line, so it gets a dot. The end of a line gets one too.
          parts(values).flatMap((part, p, all) => {
            const [i, value] = part.at(-1)!;
            return part.length === 1 || p === all.length - 1
              ? [<i key={`${s}-${p}`} className="dot" style={{ ...color(s), left: `${x(i)}%`, top: `${y(value)}%` }} />]
              : [];
          }),
        )}
        {active !== undefined && (
          <div
            className={`here small ${active > last / 2 ? "left" : ""}`}
            style={{ left: `${x(active)}%` }}
            aria-hidden="true"
          >
            <div className="card">
              <span className="muted">{labels[active]}</span>
              {series.map(({ name, values }, s) => (
                <span key={s} style={color(s)}>
                  <strong>{say(values[active] ?? null)}</strong> {series.length > 1 && name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="labels small" aria-hidden="true">
        {shownLabels(labels).map((i) => (
          <span key={i} className={i === 0 ? "first" : i === last ? "last" : undefined} style={{ left: `${x(i)}%` }}>
            {labels[i]}
          </span>
        ))}
      </div>
    </div>
  );
}
