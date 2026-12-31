import { createFileRoute, Link } from "@tanstack/react-router";
import { readBooking } from "../../features/booking/functions.ts";
import { GuestBooking } from "../../features/booking/GuestBooking.tsx";
import { isOffer } from "../../features/booking/offers.ts";
import { unlisted } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

/** For the guest, behind the link in their mail. */
export const Route = createFileRoute("/booking/$key")({
  loader: ({ params }) => readBooking({ data: { key: params.key } }),
  head: ({ match }) => unlisted(match.context.words.booking.plan.title),
  component: Guest,
});

function Guest() {
  const booking = Route.useLoaderData();
  const t = useWords().booking;
  return (
    <div className="page section stack">
      <GuestBooking link={Route.useParams().key} booking={booking} t={t} />
      {!booking.isOpen && isOffer(booking.offer) && (
        <Link className="button" to="/book/$offer" params={{ offer: booking.offer }}>
          {t.guest.again}
        </Link>
      )}
    </div>
  );
}
