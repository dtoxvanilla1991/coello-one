import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import LegalPageContent from "./LegalPageContent";
import { getLocaleDictionary } from "@/localization/dictionary";

describe("LegalPageContent", () => {
  it("renders sales terms with a clear heading structure and support link", () => {
    const copy = getLocaleDictionary("en-GB").legal.termsConditions;
    render(<LegalPageContent copy={copy} />);

    expect(screen.getByRole("heading", { level: 1, name: copy.hero.title })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: copy.sections[0].title })).toBeTruthy();
    expect(screen.getByRole("link", { name: "support@coelloone.com" }).getAttribute("href")).toBe(
      "mailto:support@coelloone.com",
    );
  });

  it.each(["en-GB", "es-ES"] as const)(
    "renders the privacy review notice and contact route for %s",
    (locale) => {
      const copy = getLocaleDictionary(locale).legal.privacyNotice;
      render(<LegalPageContent copy={copy} />);

      expect(screen.getByText(copy.hero.updated)).toBeTruthy();
      expect(screen.getByText(copy.hero.summary[0])).toBeTruthy();
      expect(screen.getByRole("link", { name: "support@coelloone.com" }).getAttribute("href")).toBe(
        "mailto:support@coelloone.com",
      );
    },
  );
});
