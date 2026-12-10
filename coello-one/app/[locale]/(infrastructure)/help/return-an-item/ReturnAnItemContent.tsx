"use client";

import { Card, Flex, Typography } from "antd";
import type { TranslationNamespaces } from "@/localization/dictionary";
import { SUPPORT_EMAIL } from "@config/support";

const { Title, Paragraph, Link } = Typography;

type ReturnAnItemContentProps = {
  copy: Pick<
    TranslationNamespaces["helpReturns"],
    "contactTitle" | "contactDescription" | "emailReminder"
  >;
};

export default function ReturnAnItemContent({ copy }: ReturnAnItemContentProps) {
  return (
    <Card className="border-gray-200">
      <Flex vertical gap={12}>
        <Title level={3} className="mb-0! text-2xl">
          {copy.contactTitle}
        </Title>
        <Paragraph className="mb-0! text-gray-600">{copy.contactDescription}</Paragraph>
        <Link href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</Link>
        <Paragraph className="mb-0! text-gray-600">{copy.emailReminder}</Paragraph>
      </Flex>
    </Card>
  );
}
