"use client";

import { useEffect, useRef, useState } from "react";
import { ReloadOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Flex, Spin, Typography } from "antd";
import { useAtomValue } from "jotai";
import { useRouter } from "next/navigation";
import { CheckoutForm } from "@/components/CheckoutForm";
import { CartStorageNotice } from "@/components/bag/CartStorageNotice";
import { DeliveryAddressForm } from "@/components/checkout/DeliveryAddressForm";
import { useTranslations } from "@/localization/useTranslations";
import { useLocalePath } from "@/hooks/useLocalePath";
import { useCartStorageStatus } from "@/hooks/useCartStorageStatus";
import {
  cartItemsAtom,
  cartRevisionAtom,
  cartShippingAtom,
  cartSubtotalAtom,
} from "@/store/cartStore";
import {
  bindStoredCheckoutAttempt,
  checkoutCartFingerprint,
  discardExpiredCheckoutAttempt,
  reuseCheckoutAttempt,
} from "@/utils/checkoutAttemptStorage";
import { buildLocaleRoute } from "@config/routes";
import type { DeliveryAddress } from "@config/deliveryAddress";

const { Title, Text } = Typography;

type SessionResponse = {
  clientSecret?: string;
  sessionId?: string;
  completedSessionId?: string;
  error?: string;
  code?: string;
};

class CheckoutBagChangedError extends Error {}
class CheckoutExpiredError extends Error {}

async function fetchClientSecret(
  body: string,
  idempotencyKey: string,
): Promise<{ clientSecret: string; sessionId: string } | { completedSessionId: string }> {
  const response = await fetch("/api/checkout/session", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body,
  });
  const payload = (await response.json().catch(() => ({}))) as SessionResponse;

  if (response.status === 409) {
    if (payload.code === "attempt_expired") throw new CheckoutExpiredError();
    throw new CheckoutBagChangedError();
  }
  if (!response.ok) {
    throw new Error(payload.error ?? `Request failed with status ${response.status}`);
  }

  if (typeof payload.completedSessionId === "string" && payload.completedSessionId.length > 0) {
    return { completedSessionId: payload.completedSessionId };
  }
  if (
    typeof payload.clientSecret !== "string" ||
    !payload.clientSecret ||
    typeof payload.sessionId !== "string" ||
    !payload.sessionId
  ) {
    throw new Error("Missing checkout session data in API response");
  }

  return { clientSecret: payload.clientSecret, sessionId: payload.sessionId };
}

export function EmbeddedCheckoutExperience() {
  const checkoutCopy = useTranslations("checkout");
  const { embedded } = checkoutCopy;
  const router = useRouter();
  const withLocalePath = useLocalePath();
  const items = useAtomValue(cartItemsAtom);
  const cartRevision = useAtomValue(cartRevisionAtom);
  const cartStorageStatus = useCartStorageStatus();
  const subtotal = useAtomValue(cartSubtotalAtom);
  const shipping = useAtomValue(cartShippingAtom);
  const [deliveryAddress, setDeliveryAddress] = useState<DeliveryAddress | null>(null);
  const [reviewingAddress, setReviewingAddress] = useState(false);
  const [checkoutRequest, setCheckoutRequest] = useState<{ body: string; key: string } | null>(
    null,
  );
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const requestBody = JSON.stringify({
    items: items.map((item) => ({
      productSlug: item.productSlug,
      fit: item.fit,
      color: item.color,
      size: item.size,
      quantity: item.quantity,
      reviewedUnitAmount: Math.round(item.price * 100),
    })),
    reviewedSubtotal: Math.round(subtotal * 100),
    reviewedShipping: Math.round(shipping * 100),
    deliveryAddress,
  });
  const paymentStarted = checkoutRequest !== null;
  const bagChangedAfterStart = checkoutRequest !== null && checkoutRequest.body !== requestBody;
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [closeError, setCloseError] = useState(false);
  const mounted = useRef(false);
  const [errorKind, setErrorKind] = useState<"changed" | "expired" | "generic" | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!checkoutRequest || bagChangedAfterStart || items.length === 0) return;
    let cancelled = false;
    let redirecting = false;

    queueMicrotask(() => {
      if (cancelled) return;

      setIsLoading(true);
      setIsRedirecting(false);
      setErrorKind(null);
      setClientSecret(null);

      void fetchClientSecret(checkoutRequest.body, checkoutRequest.key)
        .then((result) => {
          if (cancelled) return;
          bindStoredCheckoutAttempt(
            checkoutRequest.key,
            "completedSessionId" in result ? result.completedSessionId : result.sessionId,
          );
          if ("completedSessionId" in result) {
            const params = new URLSearchParams({ session_id: result.completedSessionId });
            router.replace(`/return?${params.toString()}`);
            redirecting = true;
            setIsRedirecting(true);
            return;
          }
          setSessionId(result.sessionId);
          setClientSecret(result.clientSecret);
        })
        .catch((error) => {
          if (cancelled) return;
          if (process.env.NODE_ENV !== "test") {
            console.error("Failed to bootstrap embedded checkout", error);
          }
          setClientSecret(null);
          if (error instanceof CheckoutExpiredError) {
            setSessionId(null);
            try {
              discardExpiredCheckoutAttempt(checkoutRequest.key);
              setErrorKind("expired");
            } catch (storageFailure) {
              console.error("Unable to clear the expired checkout attempt", storageFailure);
              setErrorKind("generic");
            }
          } else {
            setErrorKind(error instanceof CheckoutBagChangedError ? "changed" : "generic");
          }
        })
        .finally(() => {
          if (!cancelled && !redirecting) {
            setIsLoading(false);
          }
        });
    });

    return () => {
      cancelled = true;
    };
  }, [checkoutRequest, retryCount, router, bagChangedAfterStart, items.length]);

  useEffect(() => {
    if (reviewingAddress && !paymentStarted) reviewHeading.current?.focus();
  }, [reviewingAddress, paymentStarted]);

  const handleRetry = () => {
    setRetryCount((count) => count + 1);
  };

  const handleStartPayment = () => {
    try {
      const key = reuseCheckoutAttempt(checkoutCartFingerprint(items, cartRevision));
      setStorageError(false);
      setCheckoutRequest((current) => current ?? { body: requestBody, key });
    } catch (error) {
      console.error("Unable to preserve the checkout attempt", error);
      setStorageError(true);
    }
  };

  const handleEditAfterPayment = async () => {
    if (!checkoutRequest || !sessionId || isClosing) return;
    setIsClosing(true);
    setCloseError(false);
    setClientSecret(null);
    try {
      const response = await fetch("/api/checkout/session/cancel", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "Idempotency-Key": checkoutRequest.key },
        body: JSON.stringify({ sessionId }),
      });
      const result: unknown = await response.json();
      if (!response.ok || !result || typeof result !== "object" || !("status" in result)) {
        throw new Error("Unable to safely close the checkout session.");
      }
      if (!mounted.current) return;
      if (result.status === "paid" && "sessionId" in result && result.sessionId === sessionId) {
        setIsRedirecting(true);
        setIsLoading(true);
        router.replace(`/return?${new URLSearchParams({ session_id: sessionId }).toString()}`);
        return;
      }
      if (result.status !== "released") {
        throw new Error("Checkout session has not been safely released.");
      }
      discardExpiredCheckoutAttempt(checkoutRequest.key);
      setCheckoutRequest(null);
      setSessionId(null);
      setReviewingAddress(false);
    } catch (error) {
      console.error("Unable to change the checkout delivery address", error);
      if (mounted.current) setCloseError(true);
    } finally {
      if (mounted.current) setIsClosing(false);
    }
  };

  const errorMessage =
    errorKind === "expired"
      ? embedded.expired
      : errorKind === "changed"
        ? embedded.bagChanged
        : embedded.error;
  const shouldRenderCheckout = Boolean(clientSecret && !isLoading && !errorKind);

  if (cartStorageStatus !== "ready") {
    return (
      <Flex className="min-h-screen bg-white px-4! py-8! md:px-10!">
        <CartStorageNotice />
      </Flex>
    );
  }

  if (items.length === 0) {
    return (
      <Flex vertical gap={16} className="min-h-screen bg-white px-4! py-8! md:px-10!">
        <Alert type="warning" showIcon title={embedded.bagChanged} />
        <Button onClick={() => router.push(withLocalePath(buildLocaleRoute("bag")))}>
          {embedded.reviewBag}
        </Button>
      </Flex>
    );
  }

  return (
    <Flex vertical gap={24} className="min-h-screen bg-white px-4! py-8! md:px-10!">
      <Flex vertical gap={8} className="max-w-3xl">
        <Title level={2} className="m-0! tracking-wide uppercase">
          {embedded.title}
        </Title>
        <Text className="text-base text-gray-500">{embedded.subtitle}</Text>
      </Flex>

      {!reviewingAddress ? (
        <DeliveryAddressForm
          initialAddress={deliveryAddress}
          onReview={(address) => {
            setDeliveryAddress(address);
            setReviewingAddress(true);
          }}
        />
      ) : deliveryAddress ? (
        <Flex vertical gap={8} className="w-full max-w-xl">
          <Title ref={reviewHeading} tabIndex={-1} level={3} className="m-0!">
            {embedded.delivery.reviewTitle}
          </Title>
          <Text>{deliveryAddress.name}</Text>
          <Text>{deliveryAddress.line1}</Text>
          {deliveryAddress.line2 ? <Text>{deliveryAddress.line2}</Text> : null}
          <Text>{deliveryAddress.city}</Text>
          <Text>{deliveryAddress.postcode}</Text>
          <Text>{embedded.delivery.country}</Text>
          {paymentStarted && errorKind === "expired" ? null : paymentStarted ? (
            <Flex vertical gap={12}>
              <Text>{embedded.delivery.locked}</Text>
              {sessionId && !isLoading && !isRedirecting ? (
                <Button
                  size="large"
                  loading={isClosing}
                  aria-label={embedded.delivery.editPayment}
                  className="w-full sm:w-auto sm:self-start"
                  onClick={handleEditAfterPayment}
                >
                  {embedded.delivery.editPayment}
                </Button>
              ) : null}
              {closeError ? (
                <Alert type="error" showIcon title={embedded.delivery.closeError} />
              ) : null}
            </Flex>
          ) : (
            <Flex gap={12} wrap>
              <Button size="large" onClick={() => setReviewingAddress(false)}>
                {embedded.delivery.edit}
              </Button>
              <Button type="primary" size="large" onClick={handleStartPayment}>
                {embedded.delivery.continue}
              </Button>
            </Flex>
          )}
        </Flex>
      ) : null}

      {storageError ? <Alert type="error" showIcon title={embedded.storageUnavailable} /> : null}

      {paymentStarted ? (
        <Card
          styles={{ body: { padding: 0 } }}
          className="w-full rounded-none! border-0! bg-white! shadow-none! sm:rounded-2xl! sm:border! sm:border-gray-200! sm:shadow-sm!"
        >
          {bagChangedAfterStart ? (
            <Flex vertical gap={16} align="center" className="w-full py-10">
              <Alert
                type="warning"
                showIcon
                title={embedded.bagChangedDuringPayment}
                className="w-full max-w-lg"
              />
              <Button onClick={() => router.push(withLocalePath(buildLocaleRoute("bag")))}>
                {embedded.reviewBag}
              </Button>
            </Flex>
          ) : isLoading || isClosing ? (
            <Flex vertical gap={16} align="center" justify="center" className="min-h-105 w-full">
              <Spin size="large" />
              <Text className="text-sm text-gray-500">
                {isRedirecting ? embedded.checkingOrder : embedded.loading}
              </Text>
            </Flex>
          ) : errorKind ? (
            <Flex vertical gap={16} align="center" className="w-full py-10">
              <Alert type="error" showIcon title={errorMessage} className="w-full max-w-lg" />
              {errorKind === "expired" ? (
                <Button size="large" onClick={() => setCheckoutRequest(null)}>
                  {embedded.restart}
                </Button>
              ) : (
                <Button
                  icon={<ReloadOutlined aria-hidden="true" />}
                  size="large"
                  onClick={handleRetry}
                >
                  {embedded.retry}
                </Button>
              )}
              <Button onClick={() => router.push(withLocalePath(buildLocaleRoute("bag")))}>
                {embedded.reviewBag}
              </Button>
            </Flex>
          ) : !closeError && shouldRenderCheckout && clientSecret ? (
            <CheckoutForm clientSecret={clientSecret} />
          ) : null}
        </Card>
      ) : null}

      <Alert
        type="info"
        showIcon
        title={embedded.secureNote}
        description={embedded.secureDescription}
        className="w-full rounded-2xl! border border-gray-200!"
      />
    </Flex>
  );
}
