import { createFileRoute } from "@tanstack/react-router";
import { BookingForm } from "../../features/booking/BookingForm.tsx";
import { readTimes } from "../../features/booking/functions.ts";
import { seo } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/book/$offer")({
  loader: ({ params }) => readTimes({ data: { offer: params.offer } }),
  head: ({ loaderData, matches, match }) =>
    loaderData
      ? seo({
          matches,
          match,
          path: `/book/${loaderData.offer}`,
          ...match.context.words.booking.offers[loaderData.offer],
        })
      : {},
  component: Book,
});

function Book() {
  const { offer, times, zone } = Route.useLoaderData();
  const t = useWords().booking;
  return (
    <div className="page section stack">
      <h1>{t.offers[offer].title}</h1>
      <p className="muted lead">{t.offers[offer].description}</p>
      <BookingForm offer={offer} times={times} zone={zone} t={t.form} />
    </div>
  );
}
