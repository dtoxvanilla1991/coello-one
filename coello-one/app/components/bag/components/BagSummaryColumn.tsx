"use client";

import { Button, Card, Divider, Flex, Space, Typography } from "antd";
import { useTranslations } from "@/localization/useTranslations";
import { formatPrice } from "../constants";

const { Text } = Typography;

type BagSummaryColumnProps = {
  subtotal: number;
  shipping: number;
  total: number;
  onCheckout: () => void;
};

export function BagSummaryColumn({ subtotal, shipping, total, onCheckout }: BagSummaryColumnProps) {
  const bagCopy = useTranslations("bag");
  const summaryCopy = bagCopy.summary;
  return (
    <Flex vertical gap={16} className="w-full lg:max-w-sm">
      <Card
        title={summaryCopy.title}
        className="rounded-2xl! border border-gray-200!"
        classNames={{
          header: "uppercase tracking-wide text-sm!",
        }}
      >
        <Flex vertical gap={12} className="text-sm">
          <Flex justify="space-between">
            <Text className="text-gray-500">{summaryCopy.subtotal}</Text>
            <Text className="font-semibold">{formatPrice.format(subtotal)}</Text>
          </Flex>
          <Flex justify="space-between">
            <Text className="text-gray-500">{summaryCopy.shipping}</Text>
            <Text className="font-semibold">
              {shipping === 0 ? summaryCopy.shippingFree : formatPrice.format(shipping)}
            </Text>
          </Flex>
          <Divider className="my-2" />
          <Flex justify="space-between" align="center">
            <Text className="text-base font-semibold uppercase">{summaryCopy.total}</Text>
            <Space orientation="vertical" size={0} className="text-right">
              <Text className="text-lg font-semibold">{formatPrice.format(total)}</Text>
              <Text className="text-xs text-gray-500">{summaryCopy.taxes}</Text>
            </Space>
          </Flex>
          <Button
            type="primary"
            size="large"
            block
            className="mt-2 rounded-full! py-5 text-base! tracking-wide! uppercase"
            onClick={onCheckout}
          >
            {summaryCopy.checkoutCta}
          </Button>
        </Flex>
      </Card>
    </Flex>
  );
}
