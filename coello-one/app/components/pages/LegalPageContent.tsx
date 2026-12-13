"use client";

import { Card, Divider, Flex, Typography } from "antd";
import type { LegalPageCopy } from "@/types/legal";

const { Title, Paragraph, Text, Link } = Typography;

type LegalPageContentProps = {
  copy: LegalPageCopy;
};

export default function LegalPageContent({ copy }: LegalPageContentProps) {
  return (
    <Flex vertical className="mx-auto! w-full max-w-6xl px-4! py-8! sm:px-6! md:px-8! md:py-14!">
      <Flex vertical gap={20} className="rounded-2xl bg-gray-950 px-6! py-10! md:px-12! md:py-14!">
        <Flex vertical gap={12} className="max-w-3xl">
          <Text className="text-xs font-semibold tracking-[0.2em] text-gray-300! uppercase">
            {copy.hero.updated}
          </Text>
          <Title level={1} className="mb-0! text-4xl! leading-tight! text-white! md:text-5xl!">
            {copy.hero.title}
          </Title>
          <Paragraph className="mb-0! max-w-2xl text-base leading-7 text-gray-200! md:text-lg">
            {copy.hero.subtitle}
          </Paragraph>
        </Flex>
        <Flex vertical gap={10} className="border-t border-white/20 pt-6!" role="list">
          {copy.hero.summary.map((item) => (
            <div key={item} role="listitem">
              <Paragraph className="mb-0! text-sm leading-6 text-gray-200! md:text-base">
                {item}
              </Paragraph>
            </div>
          ))}
        </Flex>
      </Flex>

      <Flex vertical className="mt-4! md:mt-8!">
        {copy.sections.map((section) => (
          <Flex
            key={section.id}
            vertical
            gap={16}
            className="border-b border-gray-200 px-2! py-8! md:flex-row! md:gap-12 md:px-4! md:py-10!"
          >
            <Title
              level={2}
              className="mb-0! text-xl! leading-snug! md:w-1/3 md:shrink-0 md:text-2xl!"
            >
              {section.title}
            </Title>
            <Flex vertical gap={16} className="max-w-2xl min-w-0 flex-1">
              {section.paragraphs.map((paragraph) => (
                <Paragraph key={paragraph} className="mb-0! text-base leading-7 text-gray-700!">
                  {paragraph}
                </Paragraph>
              ))}
              {section.listItems && section.listItems.length > 0 ? (
                <Flex vertical gap={8}>
                  {section.listTitle ? (
                    <Text className="text-xs font-semibold tracking-[0.2em] text-gray-600! uppercase">
                      {section.listTitle}
                    </Text>
                  ) : null}
                  <Flex vertical className="rounded-xl bg-gray-50" role="list">
                    {section.listItems.map((item) => (
                      <div key={item.title} className="px-5 py-4" role="listitem">
                        <Flex vertical gap={4}>
                          <Text className="text-base font-semibold text-gray-900!">
                            {item.title}
                          </Text>
                          <Paragraph className="mb-0! text-sm leading-6 text-gray-700! md:text-base">
                            {item.description}
                          </Paragraph>
                        </Flex>
                      </div>
                    ))}
                  </Flex>
                </Flex>
              ) : null}
            </Flex>
          </Flex>
        ))}
      </Flex>

      <Card className="mt-8! border-gray-200 bg-gray-50 md:mt-10!">
        <Flex vertical gap={12} className="max-w-2xl">
          <Title level={2} className="mb-0! text-xl! md:text-2xl!">
            {copy.contact.title}
          </Title>
          <Paragraph className="mb-0! text-base leading-7 text-gray-700!">
            {copy.contact.description}
          </Paragraph>
          <Flex vertical role="list">
            {copy.contact.channels.map((channel, index) => (
              <div key={channel.label} role="listitem">
                <Flex vertical gap={4} className="w-full py-3!">
                  <Text className="text-xs font-semibold tracking-[0.2em] text-gray-600! uppercase">
                    {channel.label}
                  </Text>
                  {channel.href ? (
                    <Link href={channel.href} className="text-base font-semibold">
                      {channel.value}
                    </Link>
                  ) : (
                    <Text className="text-base font-semibold text-gray-900!">{channel.value}</Text>
                  )}
                </Flex>
                {index < copy.contact.channels.length - 1 && <Divider className="my-0" />}
              </div>
            ))}
          </Flex>
        </Flex>
      </Card>
    </Flex>
  );
}
