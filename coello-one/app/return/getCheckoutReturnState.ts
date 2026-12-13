import type Stripe from "stripe";

export type CheckoutRedirectState = "success" | "processing" | "open" | "error";

export type OrderDisplayState = CheckoutRedirectState | "failed";

export function getOrderDisplayState(
  order: { status: string | null; paymentStatus: string | null; paymentFailed: boolean } | null,
): OrderDisplayState {
  if (!order) return "open";
  if (order.status === "complete") {
    if (order.paymentStatus === "paid") return "success";
    return order.paymentFailed ? "failed" : "processing";
  }
  return order.status === "open" ? "open" : "error";
}

export function getCheckoutReturnState(
  session?: Stripe.Checkout.Session | null,
): CheckoutRedirectState {
  if (!session) {
    return "error";
  }

  if (session.status === "complete") {
    return session.payment_status === "paid" ? "success" : "processing";
  }

  if (session.status === "open") {
    return "open";
  }

  return "error";
}
