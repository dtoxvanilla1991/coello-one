import { describe, expect, it } from "bun:test";
import { getTestTranslations } from "@test-utils/translations";
import { generateMetadata as privacy } from "@/[locale]/(infrastructure)/privacy-notice/page";
import { generateMetadata as terms } from "@/[locale]/(infrastructure)/terms-conditions/page";
import { generateMetadata as usage } from "@/[locale]/(infrastructure)/terms-of-use/page";
import { generateMetadata as cookies } from "@/[locale]/(infrastructure)/cookie-policy/page";
import { generateMetadata as help } from "@/[locale]/(infrastructure)/help/page";
import { generateMetadata as faq } from "@/[locale]/(infrastructure)/help/faq/page";
import { generateMetadata as kpi } from "@/[locale]/(infrastructure)/help/kpi-dashboard/page";
import { generateMetadata as hub } from "@/[locale]/(infrastructure)/(pages)/hub/page";
import { generateMetadata as sustainability } from "@/[locale]/(infrastructure)/(pages)/sustainability/page";
import { generateMetadata as discounts } from "@/[locale]/(infrastructure)/(pages)/discounts/page";
import { generateMetadata as about } from "@/[locale]/(infrastructure)/(pages)/about-us/page";

describe("localized page metadata", () => {
  it.each(["en-GB", "es-ES"] as const)("uses the %s route locale", async (locale) => {
    const args = { params: Promise.resolve({ locale }) };
    const legal = getTestTranslations("legal", locale);
    const pages = getTestTranslations("pages", locale);
    const cases = [
      [privacy, legal.privacyNotice.metadata],
      [terms, legal.termsConditions.metadata],
      [usage, legal.termsOfUse.metadata],
      [cookies, legal.cookiePolicy.metadata],
      [help, getTestTranslations("helpLanding", locale).metadata],
      [faq, getTestTranslations("helpFaq", locale).metadata],
      [kpi, getTestTranslations("helpKpi", locale).metadata],
      [hub, pages.educationHub.metadata],
      [sustainability, pages.sustainability.metadata],
      [discounts, pages.discounts.metadata],
      [about, pages.about.metadata],
    ] as const;

    for (const [generate, expected] of cases) {
      expect(await generate(args)).toEqual(expected);
    }
  });
});
