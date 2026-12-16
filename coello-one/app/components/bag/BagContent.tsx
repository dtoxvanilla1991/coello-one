"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Flex } from "antd";
import { useAtomValue, useSetAtom } from "jotai";
import {
  cartItemsAtom,
  cartShippingAtom,
  cartSubtotalAtom,
  cartTotalAtom,
  FREE_SHIPPING_THRESHOLD,
  removeCartItemAtom,
  updateCartItemQuantityAtom,
} from "@/store/cartStore";
import { useRouter } from "next/navigation";
import { buildLocaleRoute } from "@config/routes";
import { useTranslations } from "@/localization/useTranslations";
import { formatMessage } from "@/localization/formatMessage";
import { useCurrentLocale } from "@/hooks/useCurrentLocale";
import { useLocalePath } from "@/hooks/useLocalePath";
import { trackEvent } from "@/utils/trackEvent";
import { formatPrice } from "./constants";
import type { ViewMode } from "./types";
import { BagHeader } from "./components/BagHeader";
import { BagShippingStatusCard } from "./components/BagShippingStatusCard";
import { BagReservationAlert } from "./components/BagReservationAlert";
import { BagItemsSection } from "./components/BagItemsSection";
import { BagSummaryColumn } from "./components/BagSummaryColumn";
import { BagEmptyState } from "./components/BagEmptyState";
import { WishlistCallout } from "./components/WishlistCallout";
import { CartStorageNotice } from "./CartStorageNotice";
import { useCartStorageStatus } from "@/hooks/useCartStorageStatus";

export function BagContent() {
  const items = useAtomValue(cartItemsAtom);
  const cartStorageStatus = useCartStorageStatus();
  const subtotal = useAtomValue(cartSubtotalAtom);
  const shipping = useAtomValue(cartShippingAtom);
  const total = useAtomValue(cartTotalAtom);
  const updateQuantity = useSetAtom(updateCartItemQuantityAtom);
  const removeItem = useSetAtom(removeCartItemAtom);
  const router = useRouter();
  const locale = useCurrentLocale();
  const withLocalePath = useLocalePath();
  const bagCopy = useTranslations("bag");
  const homeRoute = withLocalePath(buildLocaleRoute("home"));
  const checkoutRoute = withLocalePath(buildLocaleRoute("checkout"));

  const itemCount = useMemo(() => items.reduce((count, item) => count + item.quantity, 0), [items]);

  const [viewMode, setViewMode] = useState<ViewMode>("bag");
  const removeButtons = useRef(new Map<string, HTMLElement>());
  const continueButtonRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<{ id: string | null } | null>(null);

  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    const target = pendingFocus.current.id;
    pendingFocus.current = null;
    (target
      ? (removeButtons.current.get(target) ?? continueButtonRef.current)
      : continueButtonRef.current
    )?.focus();
  }, [items]);

  const hasItems = items.length > 0;

  const subtotalInPence = Math.round(subtotal * 100);
  const minimumFreeShippingInPence = FREE_SHIPPING_THRESHOLD * 100 + 1;
  const qualifiesForFreeShipping = hasItems && subtotalInPence >= minimumFreeShippingInPence;
  const shippingPercent = Math.min(
    qualifiesForFreeShipping ? 100 : 99,
    Math.floor((subtotalInPence / minimumFreeShippingInPence) * 100),
  );
  const remainingForShipping = Math.max(minimumFreeShippingInPence - subtotalInPence, 0) / 100;

  const shippingCopy = qualifiesForFreeShipping
    ? bagCopy.shippingStatus.qualifiedCopy
    : remainingForShipping < 1
      ? bagCopy.shippingStatus.nearThresholdCopy
      : formatMessage(bagCopy.shippingStatus.progressCopy, {
          amount: formatPrice.format(remainingForShipping),
        });

  const shippingTooltip = qualifiesForFreeShipping
    ? bagCopy.shippingStatus.qualifiedTooltip
    : bagCopy.shippingStatus.progressTooltip;

  const handleContinueShopping = () => {
    router.push(homeRoute);
  };

  const handleQuantityChange = (id: string, quantity: number) => {
    updateQuantity({
      id,
      quantity,
    });
  };

  const handleRemoveItem = (id: string, wasFocused: boolean) => {
    const index = items.findIndex((item) => item.id === id);
    if (wasFocused && index !== -1) {
      pendingFocus.current = { id: items[index + 1]?.id ?? items[index - 1]?.id ?? null };
    }
    removeItem(id);
  };

  const registerRemoveButton = (id: string, button: HTMLElement | null) => {
    if (button) removeButtons.current.set(id, button);
    else removeButtons.current.delete(id);
  };

  const handleCheckout = () => {
    if (items.length === 0) {
      return;
    }

    trackEvent(
      "bag_checkout_attempt",
      {
        subtotal,
        shipping,
        total,
        itemCount,
        items: items.map((item) => ({
          id: item.id,
          quantity: item.quantity,
          price: item.price,
          size: item.size,
          color: item.color,
          fit: item.fit,
        })),
      },
      {
        locale,
        translationKey: "bag.summary.checkoutCta",
        translationVariant: "primary",
      },
    );

    router.push(checkoutRoute);
  };

  if (cartStorageStatus !== "ready") {
    return (
      <Flex className="w-full px-4 pt-8 md:px-8">
        <CartStorageNotice />
      </Flex>
    );
  }

  return (
    <Flex vertical gap={24} className="w-full px-4 pt-8 pb-24 md:px-8">
      <BagHeader viewMode={viewMode} itemCount={itemCount} onViewModeChange={setViewMode} />
      {viewMode === "bag" ? (
        <Flex vertical gap={24} className="w-full">
          {hasItems ? (
            <>
              <BagShippingStatusCard
                qualifiesForFreeShipping={qualifiesForFreeShipping}
                shippingPercent={shippingPercent}
                shippingCopy={shippingCopy}
                shippingTooltip={shippingTooltip}
              />
              <BagReservationAlert />
              <Flex vertical gap={24} className="lg:flex-row" align="start" wrap>
                <BagItemsSection
                  items={items}
                  onQuantityChange={handleQuantityChange}
                  onRemove={handleRemoveItem}
                  registerRemoveButton={registerRemoveButton}
                  continueButtonRef={continueButtonRef}
                  onContinueShopping={handleContinueShopping}
                />
                <BagSummaryColumn
                  subtotal={subtotal}
                  shipping={shipping}
                  total={total}
                  onCheckout={handleCheckout}
                />
              </Flex>
            </>
          ) : (
            <BagEmptyState
              onContinueShopping={handleContinueShopping}
              continueButtonRef={continueButtonRef}
            />
          )}
        </Flex>
      ) : (
        <WishlistCallout />
      )}
    </Flex>
  );
}
