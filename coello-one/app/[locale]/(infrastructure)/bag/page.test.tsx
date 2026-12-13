import { describe, expect, it } from "bun:test";
import { getTestTranslations } from "@test-utils/translations";
import { generateMetadata } from "./page";

describe("bag page metadata", () => {
  it.each(["en-GB", "es-ES"] as const)("uses the %s route locale", async (locale) => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale }) });
    expect(metadata).toEqual(getTestTranslations("bag", locale).metadata);
  });
});
