import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { getTestTranslations } from "@test-utils/translations";
import ReturnsPolicyContent from "./ReturnsPolicyContent";

describe("ReturnsPolicyContent", () => {
  it("explains cancellation, return postage and refunds", () => {
    render(<ReturnsPolicyContent />);

    const copy = getTestTranslations("helpReturns").policy;
    expect(screen.getByText(copy.cancellation)).toBeTruthy();
    expect(screen.getByText(copy.postage)).toBeTruthy();
    expect(screen.getByText(copy.refundTiming)).toBeTruthy();
    expect(screen.getByText(copy.faults)).toBeTruthy();
    expect(screen.getByRole("link", { name: "support@coelloone.com" }).getAttribute("href")).toBe(
      "mailto:support@coelloone.com",
    );
  });
});
