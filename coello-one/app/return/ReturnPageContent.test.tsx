import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { getTestTranslations } from "@test-utils/translations";
import { ReturnPageContent } from "./ReturnPageContent";

const returnCopy = getTestTranslations("checkout").returnPage;

describe("ReturnPageContent", () => {
  it("explains a missing checkout session", () => {
    render(
      <ReturnPageContent
        returnCopy={returnCopy}
        initialStatusKey="error"
        initialRefreshError={false}
        amountDisplay={null}
        bagHref="/en-GB/bag"
        browseHref="/en-GB"
      />,
    );

    expect(screen.getByText(returnCopy.missingSession)).toBeTruthy();
  });

  it("shows a verified paid order status and amount", () => {
    render(
      <ReturnPageContent
        returnCopy={returnCopy}
        initialStatusKey="success"
        initialRefreshError={false}
        sessionId="cs_test_example"
        amountDisplay="£50.00"
        bagHref="/en-GB/bag"
        browseHref="/en-GB"
      />,
    );

    expect(screen.getByRole("heading", { name: "Payment status" })).toBeTruthy();
    expect(screen.getByText(returnCopy.success.body)).toBeTruthy();
    expect(screen.getByText(`${returnCopy.amountLabel}: £50.00`)).toBeTruthy();
  });
});
