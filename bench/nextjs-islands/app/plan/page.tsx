import type { Metadata } from "next";
import Link from "next/link";
import tools from "../../from-template/tools.json";
import { en } from "../../words/en.ts";
import { fill, money } from "../../words/format.ts";
import { AddButton, PlanSummary } from "../client.tsx";

export const metadata: Metadata = {
  title: en.planPage.title,
  description: en.planPage.description,
};

export default function Plan() {
  return (
    <div className="page section stack">
      <div className="stack">
        <h1>{en.planPage.heading}</h1>
        <p className="muted">{en.planPage.lead}</p>
      </div>
      <h2 className="sr">{en.planPage.list}</h2>
      <div className="plan">
        <div className="tools">
          {tools.map((tool) => (
            <article className="tool" key={tool.id}>
              <img className="photo" src={`/photos/${tool.id}.webp`} alt="" width={960} height={640} loading="lazy" />
              <h3>
                {/* The machine pages are not part of this comparison, so nothing is loaded ahead for them. */}
                <Link href={`/tools/${tool.id}`} prefetch={false}>
                  {tool.name}
                </Link>
              </h3>
              <p className="small muted">{tool.note}</p>
              <div className="cluster between">
                <span>{fill(en.perDay, { price: money(en.locale, tool.day) })}</span>
                <AddButton id={tool.id} name={tool.name} label={en.add} />
              </div>
            </article>
          ))}
        </div>
        <PlanSummary items={tools.map(({ id, day, weight }) => ({ id, day, weight }))} words={en.plan} />
      </div>
    </div>
  );
}
