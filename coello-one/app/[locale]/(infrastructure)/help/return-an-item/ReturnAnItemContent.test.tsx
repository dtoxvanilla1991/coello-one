import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { getNamespaceCopy } from "@/localization/dictionary";
import ReturnAnItemContent from "./ReturnAnItemContent";

describe("ReturnAnItemContent", () => {
  for (const locale of ["en-GB", "es-ES"]) {
    it(`offers an honest email route in ${locale}`, () => {
      const copy = getNamespaceCopy(locale, "helpReturns");
      render(<ReturnAnItemContent copy={copy} />);

      expect(screen.getByText(copy.emailReminder)).toBeTruthy();
      expect(screen.getByRole("link", { name: "support@coelloone.com" }).getAttribute("href")).toBe(
        "mailto:support@coelloone.com",
      );
      expect(screen.queryByRole("button", { name: /generate return label/i })).toBeNull();
    });
  }
});
