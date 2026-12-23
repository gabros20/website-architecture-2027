import { notFound } from "next/navigation";

/** Every address that has no page of its own, so not-found.tsx answers in the visitor's language. */
export default function Missing() {
  notFound();
}
