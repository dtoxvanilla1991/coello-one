import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { getTestTranslations } from "@test-utils/translations";
import { DeliveryInformationContent } from "./DeliveryInformationContent";

describe("DeliveryInformationContent", () => {
  it("explains UK coverage, rates and dispatch", () => {
    render(<DeliveryInformationContent />);

    const copy = getTestTranslations("helpDelivery");
    expect(screen.getByText(copy.coverage)).toBeTruthy();
    expect(screen.getByText(copy.rates)).toBeTruthy();
    expect(screen.getByText(copy.dispatch)).toBeTruthy();
  });
});
