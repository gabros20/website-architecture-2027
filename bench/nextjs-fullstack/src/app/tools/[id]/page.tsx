import type { Metadata } from "next";
import Link from "next/link";
import { getUser } from "../../../features/account/user.server.ts";
import { getTool } from "../../../features/catalogue/catalogue.server.ts";
import { daysOf, today } from "../../../features/reservations/reservation.ts";
import { ReserveForm } from "../../../features/reservations/ReserveForm.tsx";
import { seo } from "../../../lib/seo.ts";

type Props = PageProps<"/tools/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tool } = await getTool((await params).id);
  return seo({
    path: `/tools/${tool.id}`,
    title: `${tool.name}, by the day | Full-stack React`,
    description: `${tool.note} €${tool.day} a day, €${tool.deposit} deposit.`,
  });
}

const dayName = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function ToolPage({ params }: Props) {
  const { id } = await params;
  const [{ tool, taken }, user] = await Promise.all([getTool(id), getUser()]);
  return (
    <div className="page section split">
      <div className="stack">
        <img className="photo" src={`/photos/${tool.id}.webp`} alt="" width="960" height="640" fetchPriority="high" />
        <h1>{tool.name}</h1>
        <p className="muted">{tool.note}</p>
        <dl className="facts">
          <dt>Price</dt>
          <dd>€{tool.day} a day</dd>
          <dt>Deposit</dt>
          <dd>€{tool.deposit}</dd>
          <dt>Weight</dt>
          <dd>{tool.weight} kg</dd>
        </dl>
        <h2>Next two weeks</h2>
        <ol className="days">
          {daysOf(today(), 14).map((day) => (
            <li key={day} className={taken.includes(day) ? "taken" : ""}>
              <time dateTime={day}>{dayName.format(new Date(day))}</time>
              <span className="sr">{taken.includes(day) ? " taken" : " free"}</span>
            </li>
          ))}
        </ol>
      </div>
      {user ? (
        <ReserveForm toolId={tool.id} />
      ) : (
        <div className="card stack">
          <h2>Reserve it</h2>
          <p className="muted">You need an account, so we know who has the machine.</p>
          <Link className="button main" href={{ pathname: "/sign-in", query: { next: `/tools/${tool.id}` } }}>
            Sign in to reserve
          </Link>
        </div>
      )}
    </div>
  );
}
