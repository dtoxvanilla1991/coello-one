"use client";

import { Card, Collapse, Empty, Flex, Input, Tag, Typography } from "antd";
import type { CollapseProps } from "antd";
import type { Key } from "react";
import { useMemo, useRef, useState } from "react";
import { z } from "zod";
import { useLocalePath } from "@/hooks/useLocalePath";
import { useCurrentLocale } from "@/hooks/useCurrentLocale";
import { useTranslations } from "@/localization/useTranslations";
import { trackEvent } from "@/utils/trackEvent";
import type { FAQCategory } from "./types";

const { Title, Paragraph, Text, Link } = Typography;

const searchSchema = z.string().trim().max(80);

type FAQContentProps = {
  categories?: FAQCategory[];
  initialQuery?: string;
};

function sanitizeQueryValue(value: string) {
  const parsed = searchSchema.safeParse(value);
  if (parsed.success) {
    return parsed.data.toLowerCase();
  }

  return value.slice(0, 80).trim().toLowerCase();
}

export default function FAQContent({ categories, initialQuery = "" }: FAQContentProps) {
  const [query, setQuery] = useState(() => sanitizeQueryValue(initialQuery));
  const viewedQuestionsRef = useRef(new Set<string>());
  const withLocalePath = useLocalePath();
  const locale = useCurrentLocale();
  const helpFaqCopy = useTranslations("helpFaq");
  const resolvedCategories = categories ?? helpFaqCopy.categories;

  const filteredCategories = useMemo(() => {
    if (!query) {
      return resolvedCategories;
    }

    return resolvedCategories
      .map((category) => {
        const entries = category.entries.filter((entry) => {
          const haystack = [entry.question, ...entry.answer, ...entry.tags].join(" ").toLowerCase();
          return haystack.includes(query);
        });

        return entries.length > 0 ? { ...category, entries } : undefined;
      })
      .filter((category): category is FAQCategory => Boolean(category));
  }, [resolvedCategories, query]);

  const handleCollapseChange: CollapseProps["onChange"] = (keys) => {
    const keysArray = Array.isArray(keys) ? keys : [keys];
    keysArray.forEach((rawKey: Key) => {
      const key = String(rawKey);
      if (!viewedQuestionsRef.current.has(key)) {
        viewedQuestionsRef.current.add(key);
        trackEvent(
          "help_faq_view_question",
          { questionId: key },
          { locale, translationKey: "helpFaq.categories", translationVariant: key },
        );
      }
    });
  };

  const handleSearchChange = (value: string) => {
    setQuery(sanitizeQueryValue(value));
  };

  const handleSearchSubmit = (value: string) => {
    const sanitized = sanitizeQueryValue(value);
    setQuery(sanitized);
    if (sanitized) {
      trackEvent(
        "help_faq_search",
        { query: sanitized },
        { locale, translationKey: "helpFaq.search" },
      );
    }
  };

  const renderCollapseItems = (category: FAQCategory): CollapseProps["items"] =>
    category.entries.map((entry) => ({
      key: entry.id,
      label: (
        <Flex align="center" justify="space-between" wrap>
          <Paragraph className="mb-0! text-base font-medium text-gray-900!">
            {entry.question}
          </Paragraph>
          <Flex gap={8} wrap>
            {entry.tags.map((tag) => (
              <Tag key={`${entry.id}-${tag}`} className="tracking-wide text-gray-700 uppercase">
                {tag}
              </Tag>
            ))}
          </Flex>
        </Flex>
      ),
      children: (
        <Flex vertical gap={12} className="pt-3">
          {entry.answer.map((answer, index) => (
            <Paragraph
              key={`${entry.id}-answer-${index}`}
              className="mb-0! leading-7 text-gray-700!"
            >
              {answer}
            </Paragraph>
          ))}
        </Flex>
      ),
    }));

  return (
    <Flex vertical gap={24}>
      <Card className="rounded-2xl! border-gray-950! bg-gray-950!">
        <Flex vertical gap={20} className="px-1! py-2! md:px-4! md:py-4!">
          <Flex vertical gap={8}>
            <Paragraph className="mb-0! text-xs font-semibold tracking-[0.2em] text-gray-300! uppercase">
              {helpFaqCopy.search.overline}
            </Paragraph>
            <Title level={2} className="mb-0! text-2xl! text-white! md:text-3xl!">
              {helpFaqCopy.search.title}
            </Title>
            <Paragraph className="mb-0! max-w-2xl text-base leading-7 text-gray-200!">
              {helpFaqCopy.search.description}
            </Paragraph>
          </Flex>
          <Input.Search
            placeholder={helpFaqCopy.search.placeholder}
            aria-label={helpFaqCopy.search.placeholder}
            size="large"
            allowClear
            onChange={(event) => handleSearchChange(event.target.value)}
            onSearch={handleSearchSubmit}
            value={query}
          />
          <Flex gap={8} wrap>
            {helpFaqCopy.trendingTopics.map((topic) => (
              <Link key={topic} href={withLocalePath(`search?query=${encodeURIComponent(topic)}`)}>
                <Tag className="cursor-pointer rounded-full! border-gray-600! bg-gray-800! px-3! py-1! text-gray-100!">
                  #{topic}
                </Tag>
              </Link>
            ))}
          </Flex>
        </Flex>
      </Card>

      {filteredCategories.length === 0 ? (
        <Card>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Text className="text-base text-gray-600">{helpFaqCopy.search.empty}</Text>
            }
          />
        </Card>
      ) : (
        filteredCategories.map((category) => (
          <Card key={category.id} className="rounded-2xl! border-gray-200">
            <Flex vertical gap={16}>
              <Flex vertical gap={4}>
                <Title level={2} className="mb-0! text-xl! font-semibold">
                  {category.title}
                </Title>
                <Paragraph className="mb-0! leading-7 text-gray-700!">{category.summary}</Paragraph>
              </Flex>
              <Collapse
                items={renderCollapseItems(category)}
                bordered={false}
                onChange={handleCollapseChange}
                expandIconPlacement="end"
              />
            </Flex>
          </Card>
        ))
      )}
    </Flex>
  );
}
