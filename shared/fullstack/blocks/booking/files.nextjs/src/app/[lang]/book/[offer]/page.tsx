import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BookingForm } from "../../../../features/booking/BookingForm.tsx";
import { isOffer, offerOf } from "../../../../features/booking/offers.ts";
import { freeTimes } from "../../../../features/booking/times.server.ts";
import { seo } from "../../../../lib/seo.ts";
import { getDb } from "../../../../server/db.server.ts";
import { getWords } from "../../../../words/index.ts";

type Props = PageProps<"/[lang]/book/[offer]">;

export async function generateMetadata({ params }: Props) {
  const [{ offer }, words] = await Promise.all([params, getWords()]);
  return isOffer(offer) ? seo({ path: `/book/${offer}`, ...words.booking.offers[offer] }) : {};
}

export default async function Book({ params }: Props) {
  await connection();
  const [{ offer }, words] = await Promise.all([params, getWords()]);
  if (!isOffer(offer)) notFound();
  const { form, offers } = words.booking;
  const { zone } = offerOf(offer);
  return (
    <div className="page section stack">
      <h1>{offers[offer].title}</h1>
      <p className="muted lead">{offers[offer].description}</p>
      <BookingForm offer={offer} times={await freeTimes(await getDb(), offerOf(offer))} zone={zone} t={form} />
    </div>
  );
}
