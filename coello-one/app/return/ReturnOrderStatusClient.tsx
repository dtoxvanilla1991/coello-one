"use client";

import { useEffect, useMemo, useState } from "react";
import { Alert, Flex, Tag, Typography } from "antd";
import { useSetAtom, useStore } from "jotai";
import { z } from "zod";
import { cartItemsAtom, cartRevisionAtom, clearCartAtom } from "@/store/cartStore";
import { CartStorageNotice } from "@/components/bag/CartStorageNotice";
import { useCartStorageStatus } from "@/hooks/useCartStorageStatus";
import {
  checkoutCartFingerprint,
  finishStoredCheckoutAttempt,
} from "@/utils/checkoutAttemptStorage";
import { SUPPORT_EMAIL } from "@config/support";
import { getOrderDisplayState, type OrderDisplayState } from "./getCheckoutReturnState";

const { Link, Text } = Typography;

const STATUS_BADGE_COLOR: Record<OrderDisplayState, string> = {
  success: "green",
  processing: "gold",
  open: "blue",
  error: "red",
  failed: "red",
};

const orderResponseSchema = z.object({
  order: z
    .object({
      status: z.string().nullable(),
      paymentStatus: z.string().nullable(),
      paymentFailed: z.boolean(),
      events: z.array(z.object({ type: z.string(), created: z.number() })),
    })
    .nullable(),
});

type ReturnCopy = {
  title: string;
  amountLabel: string;
  customerLabel: string;
  orderLabel: string;
  statusRefreshError: string;
  missingSession: string;
  ctaPrimary: string;
  ctaSecondary: string;
  success: { badge: string; body: string };
  processing: { badge: string; body: string };
  open: { badge: string; body: string };
  error: { badge: string; body: string };
  failed: { badge: string; body: string };
};

export type ReturnOrderStatusClientProps = {
  sessionId: string;
  returnCopy: ReturnCopy;
  initialStatusKey: OrderDisplayState;
  initialRefreshError: boolean;
};

export function ReturnOrderStatusClient({
  sessionId,
  returnCopy,
  initialStatusKey,
  initialRefreshError,
}: ReturnOrderStatusClientProps) {
  const [statusKey, setStatusKey] = useState<OrderDisplayState>(initialStatusKey);
  const [refreshError, setRefreshError] = useState(initialRefreshError);
  const store = useStore();
  const cartStorageStatus = useCartStorageStatus();
  const clearCart = useSetAtom(clearCartAtom);

  const statusCopy = returnCopy[statusKey];
  const shouldPoll = useMemo(
    () => statusKey === "open" || statusKey === "processing" || statusKey === "failed",
    [statusKey],
  );

  useEffect(() => {
    if (statusKey !== "success" || cartStorageStatus !== "ready") return;
    try {
      finishStoredCheckoutAttempt(sessionId, (paidCart) => {
        const currentCart = checkoutCartFingerprint(
          store.get(cartItemsAtom),
          store.get(cartRevisionAtom),
        );
        if (paidCart === currentCart) clearCart();
      });
    } catch (error) {
      console.error("Unable to clear the completed checkout attempt", error);
    }
  }, [statusKey, sessionId, store, clearCart, cartStorageStatus]);

  useEffect(() => {
    if (!shouldPoll) {
      return;
    }

    let attempts = 0;
    const maxAttempts = 40;
    const intervalMs = 2500;
    let cancelled = false;
    let timer: number | null = null;
    let requestTimer: number | null = null;
    let controller: AbortController | null = null;

    const tick = async () => {
      attempts += 1;
      let continuePolling = true;
      controller = new AbortController();
      requestTimer = window.setTimeout(() => controller?.abort(), 10000);
      try {
        const response = await fetch(
          `/api/checkout/order?session_id=${encodeURIComponent(sessionId)}`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok) {
          throw new Error(`Order status request failed: ${response.status}`);
        }
        const payload = orderResponseSchema.parse(await response.json());

        if (cancelled) {
          return;
        }

        if (payload.order) {
          const nextStatus = getOrderDisplayState(payload.order);
          continuePolling = nextStatus !== "success" && nextStatus !== "error";
          setStatusKey(nextStatus);
        }
        setRefreshError(false);
      } catch (error) {
        if (!cancelled) {
          console.error("Unable to refresh checkout order status", error);
          setRefreshError(true);
        }
      } finally {
        if (requestTimer !== null) window.clearTimeout(requestTimer);
      }

      if (!cancelled && continuePolling) {
        if (attempts < maxAttempts) {
          timer = window.setTimeout(() => void tick(), intervalMs);
        } else {
          setRefreshError(true);
        }
      }
    };

    void tick();

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      if (requestTimer !== null) window.clearTimeout(requestTimer);
      controller?.abort();
    };
  }, [sessionId, shouldPoll]);

  return (
    <Flex vertical gap={12}>
      {statusKey === "success" && cartStorageStatus !== "ready" ? <CartStorageNotice /> : null}
      <Flex gap={12} align="center">
        <Tag color={STATUS_BADGE_COLOR[statusKey]}>{statusCopy.badge}</Tag>
        <Text className="text-xs text-gray-500">
          {returnCopy.orderLabel}: <strong>{sessionId}</strong>
        </Text>
      </Flex>

      <Text className="text-base text-gray-600">{statusCopy.body}</Text>

      {refreshError ? (
        <Alert type="warning" showIcon title={returnCopy.statusRefreshError} />
      ) : null}
      {refreshError || statusKey === "error" || statusKey === "failed" ? (
        <Link href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</Link>
      ) : null}
    </Flex>
  );
}
