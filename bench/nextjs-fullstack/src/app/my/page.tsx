import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "../../features/account/user.server.ts";
import { MyReservations } from "../../features/reservations/MyReservations.tsx";
import { today } from "../../features/reservations/reservation.ts";
import { reservationsOf } from "../../features/reservations/store.server.ts";
import { getDb } from "../../server/db.server.ts";

export const metadata: Metadata = { title: "My reservations | Full-stack React", robots: "noindex" };

export default async function My() {
  const user = await getUser();
  if (!user) redirect("/sign-in?next=%2Fmy");
  return (
    <div className="page section stack">
      <h1>My reservations</h1>
      <MyReservations reservations={await reservationsOf(await getDb(), user.id, today())} />
    </div>
  );
}
