import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { getNamespaceCopy } from "@/localization/dictionary";
import ContactPageContent from "./ContactPageContent";

describe("ContactPageContent", () => {
  for (const locale of ["en-GB", "es-ES"]) {
    it(`offers the support email and FAQ in ${locale}`, () => {
      const copy = getNamespaceCopy(locale, "helpContact");
      render(<ContactPageContent copy={copy} faqHref="/help/faq" />);

      expect(screen.getByRole("link", { name: "support@coelloone.com" }).getAttribute("href")).toBe(
        "mailto:support@coelloone.com",
      );
      expect(screen.getByRole("link", { name: copy.faqLink }).getAttribute("href")).toBe(
        "/help/faq",
      );
      expect(screen.queryByRole("button", { name: /send message/i })).toBeNull();
    });
  }
});
