import { redirect } from "next/navigation";

/** The original explains its template here. The twin starts at the machines. */
export default function Home() {
  redirect("/tools");
}
