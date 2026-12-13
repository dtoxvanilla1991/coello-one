import "server-only";

import type { TransactionSQL } from "bun";
import type Stripe from "stripe";

// TEST-WAIVER: Webhook and recovery MySQL tests exercise the transactional upsert.
export async function upsertCheckoutOrderSnapshot(
  tx: TransactionSQL,
  session: Stripe.Checkout.Session,
): Promise<void> {
  const customerEmail = session.customer_details?.email ?? null;
  const currency = session.currency ?? null;
  const amountTotal = typeof session.amount_total === "number" ? session.amount_total : null;
  const status = session.status ?? null;
  const paymentStatus = session.payment_status ?? null;
  const locale = session.metadata?.locale ?? null;
  const metadataJson = JSON.stringify(session.metadata ?? {});

  await tx`
    INSERT INTO stripe_orders (
      session_id,
      status,
      payment_status,
      currency,
      amount_total,
      customer_email,
      locale,
      metadata_json
    )
    VALUES (
      ${session.id},
      ${status},
      ${paymentStatus},
      ${currency},
      ${amountTotal},
      ${customerEmail},
      ${locale},
      ${metadataJson}
    )
    ON DUPLICATE KEY UPDATE
      status = IF(payment_status = 'paid' AND COALESCE(VALUES(payment_status), '') <> 'paid', status, VALUES(status)),
      currency = IF(payment_status = 'paid' AND COALESCE(VALUES(payment_status), '') <> 'paid', currency, VALUES(currency)),
      amount_total = IF(payment_status = 'paid' AND COALESCE(VALUES(payment_status), '') <> 'paid', amount_total, VALUES(amount_total)),
      customer_email = IF(payment_status = 'paid' AND COALESCE(VALUES(payment_status), '') <> 'paid', customer_email, VALUES(customer_email)),
      locale = IF(payment_status = 'paid' AND COALESCE(VALUES(payment_status), '') <> 'paid', locale, VALUES(locale)),
      metadata_json = IF(payment_status = 'paid' AND COALESCE(VALUES(payment_status), '') <> 'paid', metadata_json, VALUES(metadata_json)),
      payment_status = IF(payment_status = 'paid', payment_status, VALUES(payment_status))
  `;
}
