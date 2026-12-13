"use client";

import { Typography, Flex } from "antd";
import Image from "next/image";
import Link from "next/link";
import { useLocalePath } from "@/hooks/useLocalePath";
import { useTranslations } from "@/localization/useTranslations";

const { Text, Title } = Typography;

export function Featured() {
  const title = useTranslations("home").featuredTitle;
  const cards = useTranslations("navigation").sider.tabs.cards;
  const withLocalePath = useLocalePath();
  const products = [
    {
      href: "/one-sleeve-classic?gender=male&size=M&color=Sea+Blue",
      image: "/athletes/vertical/coello_one_classic_blue_front.png",
      label: cards.men.cta,
    },
    {
      href: "/one-sleeve-classic/resistance-bands",
      image: "/accessories/resistance-bands.png",
      label: cards.accessories.cta,
    },
  ];

  return (
    <Flex
      vertical
      className="mx-auto w-full max-w-6xl p-4! pb-8!"
      role="region"
      aria-labelledby="featured-section-title"
    >
      <Title level={4} className="my-2! uppercase" id="featured-section-title">
        {title}
      </Title>
      <Flex gap={12}>
        {products.map((product) => (
          <Link
            key={product.href}
            href={withLocalePath(product.href)}
            className="block! w-[calc(50%-6px)] text-black! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-black!"
          >
            <Flex className="relative aspect-square w-full overflow-hidden bg-neutral-100">
              <Image
                src={product.image}
                alt=""
                sizes="(max-width: 768px) 50vw, 576px"
                fill
                className="object-cover object-top"
              />
            </Flex>
            <Text className="block! pt-3! text-sm font-semibold text-black!">{product.label}</Text>
          </Link>
        ))}
      </Flex>
    </Flex>
  );
}
