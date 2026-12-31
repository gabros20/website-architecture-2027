import { notFound } from "next/navigation";
import { connection } from "next/server";
import { GuestBooking } from "../../../../features/booking/GuestBooking.tsx";
import { isOffer } from "../../../../features/booking/offers.ts";
import { asGuest } from "../../../../features/booking/store.server.ts";
import { Link } from "../../../../lib/Link.tsx";
import { unlisted } from "../../../../lib/seo.ts";
import { getDb } from "../../../../server/db.server.ts";
import { getWords } from "../../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).booking.plan.title);

/** For the guest, behind the link in their mail. */
export default async function Guest({ params }: PageProps<"/[lang]/booking/[key]">) {
  await connection();
  const [{ key }, words, db] = await Promise.all([params, getWords(), getDb()]);
  const booking = await asGuest(db, key);
  if (!booking) notFound();
  return (
    <div className="page section stack">
      <GuestBooking link={key} booking={booking} t={words.booking} />
      {!booking.isOpen && isOffer(booking.offer) && (
        <Link className="button" href={`/book/${booking.offer}`}>
          {words.booking.guest.again}
        </Link>
      )}
    </div>
  );
}
