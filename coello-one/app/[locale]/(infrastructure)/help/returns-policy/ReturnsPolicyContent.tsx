"use client";

import { Flex, Typography } from "antd";
import { SUPPORT_EMAIL } from "@config/support";
import { useTranslations } from "@/localization/useTranslations";

const { Title, Paragraph, Link } = Typography;

export default function ReturnsPolicyContent() {
  const copy = useTranslations("helpReturns").policy;

  return (
    <Flex vertical className="mt-4 overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <Flex vertical gap={12} className="bg-gray-950 px-6 py-8 md:px-10 md:py-12">
        <Title level={2} className="mb-0! text-xl! font-semibold text-white! md:text-2xl!">
          {copy.cancellationTitle}
        </Title>
        <Paragraph className="mb-0! max-w-2xl text-base leading-7 text-gray-200 md:text-lg">
          {copy.cancellation}
        </Paragraph>
      </Flex>
      <Flex vertical className="px-6 md:px-10">
        <Flex vertical gap={10} className="border-b border-gray-200 py-7 md:py-9">
          <Paragraph className="mb-0! max-w-2xl text-base leading-7 text-gray-600">
            {copy.contact}
          </Paragraph>
          <Link
            className="w-fit font-semibold underline underline-offset-4"
            href={`mailto:${SUPPORT_EMAIL}`}
          >
            {SUPPORT_EMAIL}
          </Link>
        </Flex>
        <Flex vertical gap={10} className="border-b border-gray-200 py-7 md:py-9">
          <Title level={2} className="mb-0! text-xl! font-semibold">
            {copy.postageTitle}
          </Title>
          <Paragraph className="mb-0! max-w-2xl text-base leading-7 text-gray-600">
            {copy.postage}
          </Paragraph>
          <Paragraph className="mb-0! max-w-2xl text-base leading-7 text-gray-600">
            {copy.refundTiming}
          </Paragraph>
        </Flex>
        <Flex vertical gap={8} className="py-7 md:py-9">
          <Title level={2} className="mb-0! text-xl! font-semibold">
            {copy.faultsTitle}
          </Title>
          <Paragraph className="mb-0! max-w-2xl text-base leading-7 text-gray-600">
            {copy.faults}
          </Paragraph>
        </Flex>
      </Flex>
    </Flex>
  );
}
