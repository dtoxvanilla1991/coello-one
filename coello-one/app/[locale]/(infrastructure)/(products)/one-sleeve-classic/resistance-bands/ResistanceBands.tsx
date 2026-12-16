"use client";

import { useCallback, useMemo } from "react";
import Image from "next/image";
import { Button, Card, Flex, Space, Typography, Row, Col } from "antd";
import { useAtomValue, useSetAtom } from "jotai";
import { ProductDetailShell } from "@/components/product/ProductDetailShell";
import { useInventoryAvailability } from "@/hooks/useInventoryAvailability";
import { useTranslations } from "@/localization/useTranslations";
import { formatMessage } from "@/localization/formatMessage";
import { cartItemsAtom, cartVariantId, incrementCartAtom } from "@/store/cartStore";
import { CartStorageNotice } from "@/components/bag/CartStorageNotice";
import { useCartStorageStatus } from "@/hooks/useCartStorageStatus";
import { MAX_CART_ITEM_QUANTITY } from "@config/cart";
import { trackEvent } from "@/utils/trackEvent";
import {
  RESISTANCE_BANDS_DEFAULT_COLOR,
  RESISTANCE_BANDS_DEFAULT_SIZE,
  RESISTANCE_BANDS_IMAGE,
  RESISTANCE_BANDS_PRICE_GBP,
  RESISTANCE_BANDS_PRODUCT_ID,
  RESISTANCE_BANDS_SLUG,
} from "./constants";

const { Title, Text, Paragraph } = Typography;

const currencyFormatter = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});

export default function ResistanceBands() {
  const incrementCart = useSetAtom(incrementCartAtom);
  const cartItems = useAtomValue(cartItemsAtom);
  const cartStorageStatus = useCartStorageStatus();
  const formattedPrice = useMemo(() => currencyFormatter.format(RESISTANCE_BANDS_PRICE_GBP), []);
  const productCopy = useTranslations("product");
  const copy = productCopy.resistanceBands;
  const cartId = cartVariantId({
    productSlug: RESISTANCE_BANDS_SLUG,
    fit: "unisex",
    color: RESISTANCE_BANDS_DEFAULT_COLOR,
    size: RESISTANCE_BANDS_DEFAULT_SIZE,
  });
  const atCartLimit =
    cartStorageStatus === "ready" &&
    (cartItems.find((item) => item.id === cartId)?.quantity ?? 0) >= MAX_CART_ITEM_QUANTITY;
  const availability = useInventoryAvailability({
    product: RESISTANCE_BANDS_SLUG,
    fit: "unisex",
    color: RESISTANCE_BANDS_DEFAULT_COLOR,
    size: RESISTANCE_BANDS_DEFAULT_SIZE,
  });

  const handleAddToBag = useCallback(() => {
    const added = incrementCart({
      productSlug: RESISTANCE_BANDS_SLUG,
      name: copy.name,
      image: RESISTANCE_BANDS_IMAGE,
      price: RESISTANCE_BANDS_PRICE_GBP,
      size: RESISTANCE_BANDS_DEFAULT_SIZE,
      color: RESISTANCE_BANDS_DEFAULT_COLOR,
      fit: "unisex",
    });

    if (!added) return;
    trackEvent("resistance_bands_add_to_bag", {
      productId: RESISTANCE_BANDS_PRODUCT_ID,
      price: RESISTANCE_BANDS_PRICE_GBP,
    });
  }, [incrementCart, copy.name]);

  return (
    <ProductDetailShell>
      <Row gutter={[32, 32]}>
        <Col xs={24} md={12}>
          <Card
            variant="borderless"
            className="bg-gray-950!"
            cover={
              <Flex className="relative aspect-square w-full">
                <Image
                  src={RESISTANCE_BANDS_IMAGE}
                  alt={copy.name}
                  fill
                  className="rounded-md object-cover"
                  sizes="(max-width: 768px) 100vw, 50vw"
                  priority
                />
              </Flex>
            }
          />
        </Col>
        <Col xs={24} md={12}>
          <Space orientation="vertical" size={24} className="w-full px-4 md:px-0">
            <Space orientation="vertical" size={8}>
              <Title level={2} className="tracking-wide uppercase">
                {copy.name}
              </Title>
              <Text className="text-lg text-gray-600! uppercase">{copy.subtitle}</Text>
              <Text strong className="text-2xl">
                {formattedPrice}
              </Text>
            </Space>

            <Paragraph className="text-base text-gray-700!">{copy.description}</Paragraph>

            <Card variant="borderless" className="bg-gray-950!">
              <Space orientation="vertical" size={16} className="w-full">
                <Text strong className="text-xs text-gray-400! uppercase">
                  {copy.detailsTitle}
                </Text>
                <Text className="text-sm text-gray-200!">{copy.detailsPending}</Text>
              </Space>
            </Card>

            <Text type="secondary" aria-live="polite">
              {productCopy.availability[availability]}
            </Text>
            {atCartLimit && (
              <Text aria-live="polite">
                {formatMessage(productCopy.cartLimit, { quantity: MAX_CART_ITEM_QUANTITY })}
              </Text>
            )}
            <CartStorageNotice />
            <Button
              type="primary"
              size="large"
              className="w-full bg-black text-white uppercase hover:bg-gray-800"
              onClick={handleAddToBag}
              disabled={
                availability === "unavailable" || atCartLimit || cartStorageStatus !== "ready"
              }
              data-analytics-id="resistance-bands-add-to-bag"
            >
              {copy.addToBag}
            </Button>
          </Space>
        </Col>
      </Row>
    </ProductDetailShell>
  );
}
