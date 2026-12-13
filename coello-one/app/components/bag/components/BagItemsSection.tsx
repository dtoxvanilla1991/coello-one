"use client";

import { Button, Flex } from "antd";
import type { RefObject } from "react";
import type { CartItem } from "@/store/cartStore";
import { useTranslations } from "@/localization/useTranslations";
import { BagItemCard } from "./BagItemCard";

type BagItemsSectionProps = {
  items: CartItem[];
  onQuantityChange: (id: string, quantity: number) => void;
  onRemove: (id: string, wasFocused: boolean) => void;
  registerRemoveButton: (id: string, button: HTMLElement | null) => void;
  continueButtonRef: RefObject<HTMLButtonElement | null>;
  onContinueShopping: () => void;
};

export function BagItemsSection({
  items,
  onQuantityChange,
  onRemove,
  registerRemoveButton,
  continueButtonRef,
  onContinueShopping,
}: BagItemsSectionProps) {
  const bagCopy = useTranslations("bag");
  return (
    <Flex vertical gap={16} className="min-w-0 flex-1">
      {items.map((item) => (
        <BagItemCard
          key={item.id}
          item={item}
          onQuantityChange={onQuantityChange}
          onRemove={onRemove}
          registerRemoveButton={registerRemoveButton}
        />
      ))}

      <Button ref={continueButtonRef} type="link" onClick={onContinueShopping}>
        {bagCopy.items.continueShopping}
      </Button>
    </Flex>
  );
}
