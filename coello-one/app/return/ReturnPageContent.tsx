"use client";

import { Alert, Button, Card, Flex, Typography } from "antd";
import {
  ReturnOrderStatusClient,
  type ReturnOrderStatusClientProps,
} from "./ReturnOrderStatusClient";

const { Title, Text } = Typography;

type Props = {
  returnCopy: ReturnOrderStatusClientProps["returnCopy"];
  initialStatusKey: ReturnOrderStatusClientProps["initialStatusKey"];
  initialRefreshError: boolean;
  sessionId?: string;
  amountDisplay: string | null;
  customerEmail?: string | null;
  bagHref: string;
  browseHref: string;
};

export function ReturnPageContent({
  returnCopy,
  initialStatusKey,
  initialRefreshError,
  sessionId,
  amountDisplay,
  customerEmail,
  bagHref,
  browseHref,
}: Props) {
  return (
    <Flex vertical justify="center" align="center" className="min-h-screen bg-white px-4! py-16!">
      <Card className="w-full max-w-2xl rounded-2xl! border border-gray-200! shadow-sm">
        <Flex vertical gap={16}>
          <Title level={2} className="m-0!">
            {returnCopy.title}
          </Title>
          {sessionId ? (
            <ReturnOrderStatusClient
              sessionId={sessionId}
              returnCopy={returnCopy}
              initialStatusKey={initialStatusKey}
              initialRefreshError={initialRefreshError}
            />
          ) : (
            <Text className="text-base text-gray-600">{returnCopy.missingSession}</Text>
          )}
          {amountDisplay ? (
            <Alert
              type="success"
              showIcon
              title={`${returnCopy.amountLabel}: ${amountDisplay}`}
              className="rounded-xl! border border-emerald-200!"
            />
          ) : null}
          {customerEmail ? (
            <Alert
              type="info"
              showIcon
              title={`${returnCopy.customerLabel}: ${customerEmail}`}
              className="rounded-xl! border border-blue-200!"
            />
          ) : null}
          <Flex gap={12} wrap>
            <Button type="primary" size="large" href={bagHref} className="rounded-full! px-8">
              {returnCopy.ctaPrimary}
            </Button>
            <Button size="large" href={browseHref} className="rounded-full! px-8">
              {returnCopy.ctaSecondary}
            </Button>
          </Flex>
        </Flex>
      </Card>
    </Flex>
  );
}
