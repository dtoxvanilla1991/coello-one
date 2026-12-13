"use client";

import Image from "next/image";
import { Button, Card, Flex, InputNumber, Space, Typography } from "antd";
import { MinusOutlined, PlusOutlined } from "@ant-design/icons";
import { RESISTANCE_BANDS_SLUG } from "@/[locale]/(infrastructure)/(products)/one-sleeve-classic/resistance-bands/constants";
import type { CartItem } from "@/store/cartStore";
import { useTranslations } from "@/localization/useTranslations";
import { formatMessage } from "@/localization/formatMessage";
import { formatPrice } from "../constants";
import { MAX_CART_ITEM_QUANTITY } from "@config/cart";

const { Title, Text } = Typography;

type BagItemCardProps = {
  item: CartItem;
  onQuantityChange: (id: string, quantity: number) => void;
  onRemove: (id: string, wasFocused: boolean) => void;
  registerRemoveButton: (id: string, button: HTMLElement | null) => void;
};

export function BagItemCard({
  item,
  onQuantityChange,
  onRemove,
  registerRemoveButton,
}: BagItemCardProps) {
  const bagCopy = useTranslations("bag");
  const itemsCopy = bagCopy.items;
  const priceLabel = formatPrice.format(item.price * item.quantity);
  const fitCopy =
    item.fit === "male"
      ? itemsCopy.fitMale
      : item.fit === "female"
        ? itemsCopy.fitFemale
        : itemsCopy.fitUnisex;
  const variantLabel =
    item.productSlug === RESISTANCE_BANDS_SLUG
      ? itemsCopy.detailsPending
      : `${fitCopy} / ${item.color} / ${itemsCopy.sizeLabel} ${item.size}`;

  return (
    <Card
      key={item.id}
      variant="borderless"
      className="rounded-2xl! border border-gray-200! px-4 py-4 shadow-sm"
    >
      <Flex gap={16} wrap align="start">
        <Flex
          align="center"
          justify="center"
          className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl"
        >
          <Image src={item.image} alt="" fill className="object-cover" sizes="112px" />
        </Flex>
        <Flex vertical gap={12} justify="space-between" className="min-w-[180px] flex-1">
          <Flex vertical gap={4}>
            <Space size={8} align="center">
              <Title level={4} className="m-0! text-lg!">
                {item.name}
              </Title>
            </Space>
            <Text className="text-sm text-gray-500">{variantLabel}</Text>
          </Flex>
          <Flex justify="space-between" align="center" wrap className="gap-3">
            <Flex vertical gap={4}>
              <Text className="text-xs text-gray-500 uppercase">{itemsCopy.quantity}</Text>
              <Flex align="center" gap={4}>
                <Button
                  aria-label={formatMessage(itemsCopy.decreaseQuantity, {
                    item: `${item.name}, ${variantLabel}`,
                  })}
                  className="size-11!"
                  icon={<MinusOutlined />}
                  aria-disabled={item.quantity <= 1}
                  onClick={() => {
                    if (item.quantity > 1) onQuantityChange(item.id, item.quantity - 1);
                  }}
                />
                <InputNumber
                  min={1}
                  max={MAX_CART_ITEM_QUANTITY}
                  precision={0}
                  controls={false}
                  value={item.quantity}
                  aria-label={formatMessage(itemsCopy.quantityFor, {
                    item: `${item.name}, ${variantLabel}`,
                  })}
                  className="w-14!"
                  onChange={(value) => {
                    const nextValue = Number(value ?? item.quantity);
                    if (
                      Number.isInteger(nextValue) &&
                      nextValue >= 1 &&
                      nextValue <= MAX_CART_ITEM_QUANTITY
                    ) {
                      onQuantityChange(item.id, nextValue);
                    }
                  }}
                />
                <Button
                  aria-label={formatMessage(itemsCopy.increaseQuantity, {
                    item: `${item.name}, ${variantLabel}`,
                  })}
                  className="size-11!"
                  icon={<PlusOutlined />}
                  aria-disabled={item.quantity >= MAX_CART_ITEM_QUANTITY}
                  onClick={() => {
                    if (item.quantity < MAX_CART_ITEM_QUANTITY) {
                      onQuantityChange(item.id, item.quantity + 1);
                    }
                  }}
                />
              </Flex>
            </Flex>
            <Space align="center" size={16}>
              <Text className="text-lg font-semibold">{priceLabel}</Text>
              <Button
                type="link"
                danger
                aria-label={formatMessage(itemsCopy.removeItem, {
                  item: `${item.name}, ${variantLabel}`,
                })}
                ref={(button) => registerRemoveButton(item.id, button)}
                onClick={(event) =>
                  onRemove(item.id, document.activeElement === event.currentTarget)
                }
              >
                {itemsCopy.remove}
              </Button>
            </Space>
          </Flex>
        </Flex>
      </Flex>
    </Card>
  );
}
