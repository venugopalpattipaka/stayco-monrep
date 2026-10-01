import { Link, useLocation, useSearchParams } from "react-router-dom";

export function BookingResultPage({ outcome }: { outcome: "success" | "failed" }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const bookingId = params.get("bookingId");
  const error =
    typeof location.state === "object" && location.state && "error" in location.state
      ? String(location.state.error)
      : null;
  const isSuccess = outcome === "success";
  return (
    <section className="mx-auto max-w-xl px-4 py-10">
      <div className="rounded-[30px] border border-[var(--color-border)] bg-white p-5 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
          {isSuccess ? "Payment submitted" : "Payment not completed"}
        </p>
        <h1 className="mt-4 font-display text-4xl text-[var(--color-navy)]">
          {isSuccess ? "We are verifying your payment" : "Your booking is not confirmed"}
        </h1>
        <p className="mt-4 text-sm leading-7 text-[var(--color-muted-text)]">
          {isSuccess
            ? "StayCo confirms bookings only after receiving a verified Razorpay payment status."
            : (error ??
              "You can retry from your booking details if the payment window remains active.")}
        </p>
        <div className="mt-8">
          {bookingId ? (
            <Link
              to={`/booking/${bookingId}`}
              className="focus-ring inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white"
            >
              View verified booking status
            </Link>
          ) : (
            <Link
              to="/search"
              className="focus-ring inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white"
            >
              Return to stays
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
