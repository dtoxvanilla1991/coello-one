import { render, screen, within } from "@testing-library/react";
import { clickWithAct } from "@test-utils/clickWithAct";
import { trackEventMock } from "@test-utils/trackEventMock";
import { PromoSection } from "./PromoSection";
import { describe, it, expect } from "bun:test";

describe("PromoSection", () => {
  it("tracks the shop action when the CTA is activated", async () => {
    trackEventMock.mockClear();
    render(<PromoSection />);

    const region = screen.getByRole("region", { name: /Limited Time Offer/i });
    const shopButton = within(region).getByRole("button", { name: /Shop Now/i });
    await clickWithAct(shopButton);

    expect(trackEventMock).toHaveBeenCalledWith("promo_shop_now_click", {});
  });
});
