"use client";

import { useEffect, type ReactNode } from "react";
import { Drawer, Flex, Layout, Space, Typography } from "antd";
import { siderCollapsedAtom } from "@/store/siderStore";
import { useAtom, useAtomValue } from "jotai";
import LanguageSelect from "./LanguageSelect";
import { TabsComponent } from "./TabsComponent";
import Menu from "./SideMenu";
import SiderFooter from "./SiderFooter";
import { usePathname } from "next/navigation";
import { useTranslations } from "@/localization/useTranslations";

const { Text } = Typography;

export function NavigationBackground({ children }: { children: ReactNode }) {
  const collapsed = useAtomValue(siderCollapsedAtom);
  return <Layout inert={!collapsed}>{children}</Layout>;
}

export function NavbarSiderComponent() {
  const [collapsed, setCollapsed] = useAtom(siderCollapsedAtom);
  const pathname = usePathname();
  const navigationCopy = useTranslations("navigation");
  const siderCopy = navigationCopy.sider;

  useEffect(() => {
    setCollapsed(true);
  }, [pathname, setCollapsed]);

  return (
    <Drawer
      id="navbar-navigation"
      title={siderCopy.title}
      closable={{ "aria-label": siderCopy.closeMenu }}
      placement="left"
      size="100%"
      open={!collapsed}
      onClose={() => setCollapsed(true)}
      onKeyDown={(event) => {
        if (event.key !== "Tab" || event.defaultPrevented) return;
        const focusable = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            "a[href], button, input, select, textarea, [tabindex]",
          ),
        ).filter(
          (element) =>
            element.tabIndex >= 0 &&
            !element.matches(":disabled") &&
            !element.closest('[inert], [hidden], [aria-hidden="true"]') &&
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility !== "hidden",
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      focusable={{ trap: true, focusTriggerAfterClose: true }}
      destroyOnHidden
      styles={{ body: { padding: 0 } }}
    >
      <Flex
        role="navigation"
        aria-label={siderCopy.ariaLabel}
        className="w-full px-4! pt-4! pb-16!"
        vertical
        gap={15}
      >
        <Space size="large" align="center" className="w-full">
          <LanguageSelect />
          <Text className="uppercase" disabled>
            {siderCopy.helperPrompt ?? "How can we help you today?"}
          </Text>
        </Space>
        <TabsComponent />
        <Menu />
      </Flex>
      <SiderFooter />
    </Drawer>
  );
}
