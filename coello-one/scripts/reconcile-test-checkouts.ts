import { db } from "@config/db";
import { bindCheckoutAttempt } from "@services/checkoutAttempt";
import { findUnboundTestSession } from "@services/findUnboundTestSession";
import { reconcileCheckoutAttempt } from "@services/reconcileCheckoutAttempt";
import { getCheckoutReconciliationMode } from "@utils/checkoutReconciliationEnvironment";
import { getStripeClient } from "@utils/stripe";

const mode = getCheckoutReconciliationMode(process.env);

const stripe = getStripeClient();
// TEST-WAIVER: CLI options and batch boundaries are exercised by the isolated integration test.
const args = Bun.argv.slice(2);
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
let targetId: string | undefined;
let cursor = "";
let limit = 100;
let limitSpecified = false;
if (args.length === 1 && uuid.test(args[0])) {
  targetId = args[0];
} else {
  for (let index = 0; index < args.length; index += 2) {
    const option = args[index];
    const value = args[index + 1];
    if (option === "--after" && value && uuid.test(value) && cursor === "") {
      cursor = value.toLowerCase();
    } else if (option === "--limit" && value && /^\d+$/.test(value) && !limitSpecified) {
      limitSpecified = true;
      limit = Number(value);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
        throw new Error("The reconciliation limit must be between 1 and 100.");
      }
    } else {
      throw new Error("Provide one attempt UUID or optional --after UUID and --limit 1-100.");
    }
  }
}
let failures = 0;
let processed = 0;
let hasMore = false;
try {
  if (mode === "staging-test") {
    const [database] = await db<{ name: string | null }[]>`SELECT DATABASE() AS name`;
    if (database?.name !== "coello_staging") {
      throw new Error("Checkout reconciliation connected to an unexpected database.");
    }
  }

  const lockConnection = await db.reserve({ signal: AbortSignal.timeout(5000) });
  let acquired = false;
  try {
    const [lock] = await lockConnection<{ acquired: number | null }[]>`
      SELECT GET_LOCK('coello.checkout.reconciliation', 0) AS acquired
    `;
    if (Number(lock?.acquired) !== 1) {
      if (lock?.acquired === 0) throw new Error("Checkout reconciliation is already running.");
      throw new Error("Unable to acquire the checkout reconciliation lock.");
    }
    acquired = true;
    const attempts = await db<{ id: string }[]>`
      SELECT id FROM checkout_attempts
      WHERE state = 'held' AND id > ${cursor}
        AND (${targetId ?? ""} = '' OR id = ${targetId ?? ""})
      ORDER BY id LIMIT ${limit + 1}
    `;
    hasMore = attempts.length > limit;
    for (const { id } of attempts.slice(0, limit)) {
      const [lock] = await lockConnection<{ owned: number | null }[]>`
        SELECT IS_USED_LOCK('coello.checkout.reconciliation') = CONNECTION_ID() AS owned
      `;
      if (Number(lock?.owned) !== 1) {
        throw new Error("Checkout reconciliation lock was lost.");
      }
      processed += 1;
      try {
        let result = await reconcileCheckoutAttempt(id, (sessionId) =>
          stripe.checkout.sessions.retrieve(sessionId),
        );
        if (result === "unbound") {
          const found = await findUnboundTestSession(id, (startingAfter) =>
            stripe.checkout.sessions.list({
              limit: 100,
              ...(startingAfter ? { starting_after: startingAfter } : {}),
            }),
          );
          if (found.status === "found") {
            await bindCheckoutAttempt(id, found.sessionId);
            result = await reconcileCheckoutAttempt(id, (sessionId) =>
              stripe.checkout.sessions.retrieve(sessionId),
            );
          } else {
            console.error(`Checkout ${id}: unbound session search ${found.status}.`);
          }
        }
        console.info(`Checkout ${id}: ${result}`);
        if (result === "unbound" || result === "review") {
          failures += 1;
        }
      } catch (error) {
        failures += 1;
        console.error(`Checkout ${id}: reconciliation failed`, error);
      }
      cursor = id;
    }
  } finally {
    try {
      if (acquired) {
        const [released] = await lockConnection<{ released: number | null }[]>`
          SELECT RELEASE_LOCK('coello.checkout.reconciliation') AS released
        `;
        if (Number(released?.released) !== 1) {
          throw new Error("Checkout reconciliation lock could not be released.");
        }
      }
    } finally {
      await lockConnection.close();
    }
  }
} finally {
  await db.close();
}
if (targetId && processed === 0) {
  throw new Error("No held checkout attempt was found for the supplied UUID.");
}
if (failures > 0) {
  console.error(`${failures} checkout attempt(s) require investigation.`);
  process.exitCode = 1;
}
if (hasMore) {
  console.error(`Recovery batch incomplete. Continue with --after ${cursor}.`);
  process.exitCode = 1;
}
