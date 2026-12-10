"use client";

import { Card, Flex, Typography } from "antd";
import type { TranslationNamespaces } from "@/localization/dictionary";
import { SUPPORT_EMAIL } from "@config/support";

const { Title, Paragraph, Link } = Typography;

type ContactPageContentProps = {
  copy: Pick<TranslationNamespaces["helpContact"], "emailTitle" | "emailDescription" | "faqLink">;
  faqHref: string;
};

export default function ContactPageContent({ copy, faqHref }: ContactPageContentProps) {
  return (
    <Flex vertical gap={24}>
      <Card className="border-gray-200">
        <Flex vertical gap={12}>
          <Title level={3} className="mb-0! text-2xl">
            {copy.emailTitle}
          </Title>
          <Paragraph className="mb-0! text-gray-600">{copy.emailDescription}</Paragraph>
          <Link href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</Link>
        </Flex>
      </Card>
      <Card className="border-gray-200">
        <Link href={faqHref}>{copy.faqLink}</Link>
      </Card>
    </Flex>
  );
}
