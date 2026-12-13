import { beforeEach, describe, expect, it } from "bun:test";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { FAQCategory } from "./types";
import { trackEventMock } from "@test-utils/trackEventMock";
import { getTestTranslations } from "@test-utils/translations";

const { default: FAQContent } = await import("./FAQContent");

const categoriesFixture: FAQCategory[] = [
  {
    id: "delivery",
    title: "Delivery",
    summary: "Shipping and speed queries",
    entries: [
      {
        id: "delivery-speed",
        question: "How fast do orders arrive?",
        answer: ["Most UK orders arrive in 1-3 days."],
        tags: ["speed"],
      },
    ],
  },
];

describe("FAQContent", () => {
  beforeEach(() => {
    trackEventMock.mockReset();
  });

  it("unit: filters categories based on the search query", () => {
    render(<FAQContent categories={categoriesFixture} initialQuery="returns" />);

    expect(
      screen.getByRole("searchbox", { name: getTestTranslations("helpFaq").search.placeholder }),
    ).toHaveProperty("value", "returns");
    expect(screen.queryByText(/Shipping and speed queries/i)).toBeNull();
    expect(screen.getByText(getTestTranslations("helpFaq").search.empty)).toBeTruthy();
  });

  it("integration: records a telemetry event when a question is opened", () => {
    render(<FAQContent categories={categoriesFixture} />);

    const collapseHeader = screen.getByRole("button", { name: /How fast do orders arrive/i });
    fireEvent.click(collapseHeader);

    const panel = collapseHeader.closest(".ant-collapse-item");
    expect(panel).toBeTruthy();
    if (panel) {
      expect(
        within(panel as HTMLElement).getByText(/Most UK orders arrive in 1-3 days./i),
      ).toBeTruthy();
    }
    expect(trackEventMock).toHaveBeenCalledWith(
      "help_faq_view_question",
      { questionId: "delivery-speed" },
      expect.objectContaining({
        locale: "en-GB",
        translationKey: "helpFaq.categories",
        translationVariant: "delivery-speed",
      }),
    );
  });
});
