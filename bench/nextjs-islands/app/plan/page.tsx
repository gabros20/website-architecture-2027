import type { Metadata } from "next";
import Link from "next/link";
import tools from "../../from-template/tools.json";
import { AddButton, PlanSummary } from "../client.tsx";

export const metadata: Metadata = {
  title: "Plan a loan | Print studio",
  description: "Pick the machines you need, set the days, and see what the loan costs and what you will have to carry.",
};

export default function Plan() {
  return (
    <div className="page section stack">
      <div className="stack">
        <h1>What do you want to print?</h1>
        <p className="muted">Pick machines and days. You see the cost and the weight before you come over.</p>
      </div>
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
                <span>€{tool.day} a day</span>
                <AddButton id={tool.id} name={tool.name} />
              </div>
            </article>
          ))}
        </div>
        <PlanSummary items={tools.map(({ id, day, weight }) => ({ id, day, weight }))} />
      </div>
    </div>
  );
}
