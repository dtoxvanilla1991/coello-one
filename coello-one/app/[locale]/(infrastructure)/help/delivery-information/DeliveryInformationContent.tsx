"use client";

import { Flex, Typography } from "antd";
import { useTranslations } from "@/localization/useTranslations";

const { Title, Paragraph } = Typography;

export function DeliveryInformationContent() {
  const copy = useTranslations("helpDelivery");

  return (
    <Flex vertical className="mt-4 overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <Flex vertical gap={12} className="bg-gray-950 px-6 py-8 md:px-10 md:py-12">
        <Title level={2} className="mb-0! text-xl! font-semibold text-white! md:text-2xl!">
          {copy.ratesTitle}
        </Title>
        <Paragraph className="mb-0! max-w-2xl text-base leading-7 text-gray-200 md:text-lg">
          {copy.rates}
        </Paragraph>
      </Flex>
      <Flex vertical className="px-6 md:px-10">
        <Flex vertical gap={8} className="border-b border-gray-200 py-7 md:py-9">
          <Title level={2} className="mb-0! text-xl! font-semibold">
            {copy.coverageTitle}
          </Title>
          <Paragraph className="mb-0! max-w-2xl text-base leading-7 text-gray-600">
            {copy.coverage}
          </Paragraph>
        </Flex>
        <Flex vertical gap={8} className="py-7 md:py-9">
          <Title level={2} className="mb-0! text-xl! font-semibold">
            {copy.dispatchTitle}
          </Title>
          <Paragraph className="mb-0! max-w-2xl text-base leading-7 text-gray-600">
            {copy.dispatch}
          </Paragraph>
        </Flex>
      </Flex>
    </Flex>
  );
}
