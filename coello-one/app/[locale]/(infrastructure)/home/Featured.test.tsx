import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "bun:test";
import { LocaleProvider } from "@/localization/LocaleProvider";
import { getTestTranslations } from "@test-utils/translations";
import { Featured } from "./Featured";

describe("Featured", () => {
  it.each(["en-GB", "es-ES"] as const)("links to real products in %s", (locale) => {
    const home = getTestTranslations("home", locale);
    const cards = getTestTranslations("navigation", locale).sider.tabs.cards;
    render(
      <LocaleProvider value={locale}>
        <Featured />
      </LocaleProvider>,
    );

    expect(screen.getByRole("region", { name: home.featuredTitle })).toBeTruthy();
    expect(screen.getByRole("link", { name: cards.men.cta }).getAttribute("href")).toBe(
      `/${locale}/one-sleeve-classic?gender=male&size=M&color=Sea+Blue`,
    );
    expect(screen.getByRole("link", { name: cards.accessories.cta }).getAttribute("href")).toBe(
      `/${locale}/one-sleeve-classic/resistance-bands`,
    );
  });
});
