"use client";

import { Flex, Typography } from "antd";
import { useTranslations } from "@/localization/useTranslations";

const { Title, Paragraph, Link } = Typography;

type InternationalOrdersContentProps = {
  contactHref: string;
};

export default function InternationalOrdersContent({
  contactHref,
}: InternationalOrdersContentProps) {
  const copy = useTranslations("helpOrdersInternational");

  return (
    <Flex vertical className="mt-4 overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <Flex vertical gap={12} className="bg-gray-950 px-6 py-8 md:px-10 md:py-12">
        <Title level={2} className="mb-0! text-xl! font-semibold text-white! md:text-2xl!">
          {copy.heading}
        </Title>
        <Paragraph className="mb-0! max-w-2xl text-base leading-7 text-gray-200 md:text-lg">
          {copy.coverage}
        </Paragraph>
      </Flex>
      <Flex vertical gap={10} className="px-6 py-7 md:px-10 md:py-9">
        <Paragraph className="mb-0! text-base leading-7 text-gray-600">
          {copy.contactPrompt}
        </Paragraph>
        <Link className="w-fit font-semibold underline underline-offset-4" href={contactHref}>
          {copy.contactLabel}
        </Link>
      </Flex>
    </Flex>
  );
}
