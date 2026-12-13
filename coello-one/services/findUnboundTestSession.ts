import type Stripe from "stripe";

type Session = Pick<Stripe.Checkout.Session, "id" | "livemode" | "metadata">;
type Page = { data: Session[]; has_more: boolean };
type Result =
  { status: "found"; sessionId: string } | { status: "not_found" | "ambiguous" | "limit" };

export async function findUnboundTestSession(
  attemptId: string,
  listPage: (startingAfter?: string) => Promise<Page>,
): Promise<Result> {
  let cursor: string | undefined;
  let match: string | null = null;
  for (let pageNumber = 0; pageNumber < 20; pageNumber += 1) {
    const page = await listPage(cursor);
    for (const session of page.data) {
      if (!session.id) throw new Error("Stripe returned a session without an ID.");
      if (session.livemode !== false) {
        throw new Error("Cannot search live Stripe sessions during test reconciliation.");
      }
      if (session.metadata?.checkoutAttemptId === attemptId) {
        if (match !== null) return { status: "ambiguous" };
        match = session.id;
      }
    }
    if (!page.has_more) {
      return match ? { status: "found", sessionId: match } : { status: "not_found" };
    }
    const next = page.data.at(-1)?.id;
    if (!next || next === cursor) {
      throw new Error("Stripe session pagination did not advance.");
    }
    cursor = next;
  }
  return { status: "limit" };
}
