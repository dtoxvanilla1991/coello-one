"use client";

import type { TabsProps } from "antd";
import { Tabs } from "antd";
import TabsContent from "./TabsContent";
import { useTranslations } from "@/localization/useTranslations";
import { useLocalePath } from "@/hooks/useLocalePath";

export type DataItem = {
  image: string | null;
  imageAlt: string;
  ctaLabel: string;
  href: string;
};

const TAB_MEDIA = {
  women: {
    image: null,
    href: "/one-sleeve-classic?gender=female&size=M&color=Mild+Red",
  },
  men: {
    image: "/athletes/vertical/coello_one_classic_blue_front.png",
    href: "/one-sleeve-classic?gender=male&size=M&color=Sea+Blue",
  },
  accessories: {
    image: "/accessories/resistance-bands.png",
    href: "/one-sleeve-classic/resistance-bands",
  },
} as const;

const TAB_KEYS = Object.keys(TAB_MEDIA) as Array<keyof typeof TAB_MEDIA>;

export const TabsComponent: React.FC = () => {
  const navigationCopy = useTranslations("navigation");
  const tabsCopy = navigationCopy.sider.tabs;
  const withLocalePath = useLocalePath();

  const items: TabsProps["items"] = TAB_KEYS.map((tabKey, index) => {
    const card = TAB_MEDIA[tabKey];
    const cards: DataItem[] = [
      {
        image: card.image,
        imageAlt: tabsCopy.cards[tabKey].imageAlt,
        ctaLabel: tabsCopy.cards[tabKey].cta,
        href: withLocalePath(card.href),
      },
    ];

    return {
      key: String(index + 1),
      label: tabsCopy.labels?.[tabKey] ?? tabKey.toUpperCase(),
      children: <TabsContent data={cards} />,
    };
  });

  return <Tabs defaultActiveKey="1" items={items} centered tabBarGutter={12} />;
};
