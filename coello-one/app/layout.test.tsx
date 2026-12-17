import { render, screen } from "@testing-library/react";
import { beforeEach, describe, it, expect } from "bun:test";
import { resetRequestLocaleState } from "@test-utils/requestLocaleState";
import { useCurrentLocale } from "@/hooks/useCurrentLocale";

const { __TEST_LOCALE_LAYOUT__ } = await import("./layout");

beforeEach(() => {
  resetRequestLocaleState();
});

function LocaleProbe() {
  return <>{useCurrentLocale()}</>;
}

describe("RootLayout", () => {
  it("provides the request locale to its child content", async () => {
    const tree = await __TEST_LOCALE_LAYOUT__({ children: <LocaleProbe /> });
    render(tree);

    expect(screen.getByText("en-GB")).toBeTruthy();
  });
});
