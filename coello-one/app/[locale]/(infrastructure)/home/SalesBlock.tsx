"use client";
import type { FC } from "react";
import { useRouter } from "next/navigation";
import { Typography, Button, Space, Flex } from "antd";
import { useLocalePath } from "@/hooks/useLocalePath";
import { useTranslations } from "@/localization/useTranslations";
import { trackEvent } from "@/utils/trackEvent";

const { Title, Text } = Typography;

const SalesBlock: FC = () => {
  const router = useRouter();
  const localePath = useLocalePath();
  const copy = useTranslations("home").salesBlock;

  const handleWomenClick = () => {
    trackEvent("sales_block_cta_click", { audience: "women" });
    const searchParams = new URLSearchParams({
      gender: "female",
      size: "M",
      color: "mild red",
    });
    router.push(localePath(`/one-sleeve-classic?${searchParams.toString()}`));
  };

  const handleMenClick = () => {
    trackEvent("sales_block_cta_click", { audience: "men" });
    const searchParams = new URLSearchParams({
      gender: "male",
      size: "M",
      color: "sea blue",
    });
    router.push(localePath(`/one-sleeve-classic?${searchParams.toString()}`));
  };

  return (
    <Flex
      className="bg-black p-4! text-center"
      vertical
      justify="center"
      align="center"
      role="region"
      aria-labelledby="sales-block-title"
    >
      <Title className="text-white!" level={3} id="sales-block-title">
        {copy.title}
      </Title>
      <Text className="mb-5 text-base text-white!">{copy.description}</Text>
      <Space orientation="vertical" className="w-1/2">
        <Button
          className="w-full uppercase hover:bg-white! hover:text-black!"
          size="large"
          data-analytics-id="sales-block-shop-women"
          onClick={handleWomenClick}
        >
          {copy.shopWomen}
        </Button>
        <Button
          className="w-full uppercase hover:bg-white! hover:text-black!"
          size="large"
          data-analytics-id="sales-block-shop-men"
          onClick={handleMenClick}
        >
          {copy.shopMen}
        </Button>
      </Space>
    </Flex>
  );
};

export default SalesBlock;
