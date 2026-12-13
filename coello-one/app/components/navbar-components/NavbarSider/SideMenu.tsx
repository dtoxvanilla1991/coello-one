"use client";

import { Flex } from "antd";
import Link from "next/link";
import { useSetAtom } from "jotai";
import { useLocalePath } from "@/hooks/useLocalePath";
import { useTranslations } from "@/localization/useTranslations";
import { siderCollapsedAtom } from "@/store/siderStore";

export default function SideMenu() {
  const withLocalePath = useLocalePath();
  const setCollapsed = useSetAtom(siderCollapsedAtom);
  const sections = useTranslations("navigation").sider.menu.sections;

  return (
    <Flex vertical gap={12}>
      <Link
        href={withLocalePath("/one-sleeve-classic")}
        onClick={() => setCollapsed(true)}
        className="py-2 font-medium text-black hover:underline"
      >
        {sections.products.items.classic}
      </Link>
      <Link
        href={withLocalePath("/one-sleeve-classic/resistance-bands")}
        onClick={() => setCollapsed(true)}
        className="py-2 font-medium text-black hover:underline"
      >
        {sections.accessories.items.resistanceBands}
      </Link>
    </Flex>
  );
}
