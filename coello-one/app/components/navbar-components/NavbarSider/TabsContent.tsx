import Image from "next/image";
import { Flex } from "antd";
import { ArrowRightOutlined } from "@ant-design/icons";
import { DataItem } from "./TabsComponent";
import type { FC } from "react";
import Link from "next/link";
import { useSetAtom } from "jotai";
import { siderCollapsedAtom } from "@/store/siderStore";

interface TabsContentProps {
  data: DataItem[];
}

const TabsContent: FC<TabsContentProps> = ({ data }) => {
  const setCollapsed = useSetAtom(siderCollapsedAtom);
  return (
    <Flex gap={16} className="hide-scrollbar snap-x snap-mandatory overflow-x-auto scroll-smooth">
      {data.map((item, index) => (
        <div
          className={`w-72 max-w-full shrink-0 rounded-sm ${
            item.image ? "relative h-56 overflow-hidden" : "bg-neutral-100 p-4"
          }`}
          key={index}
        >
          {item.image && (
            <Image
              alt={item.imageAlt}
              src={item.image}
              sizes="(max-width: 640px) 100vw, 640px"
              fill
              className="rounded-sm object-cover"
            />
          )}
          <Link
            href={item.href}
            className={`font-medium uppercase focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-black! ${
              item.image
                ? "absolute right-4 bottom-4 left-4 block! bg-white! px-4 py-3 text-center text-black!"
                : "flex! min-h-11 items-center justify-between gap-4 text-left text-sm text-black! hover:underline"
            }`}
            onClick={() => setCollapsed(true)}
          >
            {item.ctaLabel}
            {!item.image && <ArrowRightOutlined aria-hidden="true" />}
          </Link>
        </div>
      ))}
    </Flex>
  );
};

export default TabsContent;
