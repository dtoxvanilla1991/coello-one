import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "bun:test";
import { resetNavigationMocks, routerMocks } from "@test-utils/navigation";
import { trackEventMock } from "@test-utils/trackEventMock";
import { DEFAULT_LOCALE } from "@config/i18n";
import { getTestTranslations } from "@test-utils/translations";

const SalesBlock = (await import("./SalesBlock")).default;

const copy = getTestTranslations("home").salesBlock;

const renderSalesBlock = () => {
  trackEventMock.mockReset();
  return render(<SalesBlock />);
};

beforeEach(() => {
  resetNavigationMocks();
});

describe("SalesBlock", () => {
  it("shows the delivery policy instead of an unsupported discount", () => {
    renderSalesBlock();
    expect(screen.getByRole("region", { name: copy.title })).toBeTruthy();
    expect(screen.getByText(copy.description)).toBeTruthy();
    expect(screen.queryByText(/extra10|10% off/i)).toBeNull();
  });

  it("should render the women and men buttons", () => {
    renderSalesBlock();
    expect(screen.getByRole("button", { name: copy.shopWomen })).toBeTruthy();
    expect(screen.getByRole("button", { name: copy.shopMen })).toBeTruthy();
  });

  it("navigates women CTA with normalized query", () => {
    renderSalesBlock();

    fireEvent.click(screen.getByRole("button", { name: copy.shopWomen }));

    expect(trackEventMock).toHaveBeenCalledWith("sales_block_cta_click", { audience: "women" });
    expect(routerMocks.push).toHaveBeenCalledWith(
      `/${DEFAULT_LOCALE}/one-sleeve-classic?gender=female&size=M&color=mild+red`,
    );
  });

  it("navigates men CTA with normalized query", () => {
    renderSalesBlock();

    fireEvent.click(screen.getByRole("button", { name: copy.shopMen }));

    expect(trackEventMock).toHaveBeenCalledWith("sales_block_cta_click", { audience: "men" });
    expect(routerMocks.push).toHaveBeenCalledWith(
      `/${DEFAULT_LOCALE}/one-sleeve-classic?gender=male&size=M&color=sea+blue`,
    );
  });
});
