"use client";

import { Col, Flex, Row } from "antd";
import Link from "next/link";
import { useTranslations } from "@/localization/useTranslations";
import { useLocalePath } from "@/hooks/useLocalePath";

export default function LegalLinks() {
  const legalCopy = useTranslations("legal");
  const withLocalePath = useLocalePath();

  return (
    <Row className="px-4 pb-2" justify="center">
      <Col span={24}>
        <Flex gap={8} justify="center" wrap aria-label={legalCopy.navigation.ariaLabel} role="list">
          {legalCopy.navigation.links.map((item) => (
            <div key={item.id} className="p-1" role="listitem">
              <Link
                href={withLocalePath(item.href)}
                className="mx-auto text-xs font-semibold text-gray-600 hover:text-black focus-visible:text-black focus-visible:underline! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-black!"
              >
                {item.label}
              </Link>
            </div>
          ))}
        </Flex>
      </Col>
    </Row>
  );
}
