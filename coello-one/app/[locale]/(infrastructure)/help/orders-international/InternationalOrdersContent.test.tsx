import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { getTestTranslations } from "@test-utils/translations";
import InternationalOrdersContent from "./InternationalOrdersContent";

describe("InternationalOrdersContent", () => {
  it("explains UK-only delivery and offers a contact link", () => {
    const contactHref = "/help/contact-us";

    render(<InternationalOrdersContent contactHref={contactHref} />);

    const copy = getTestTranslations("helpOrdersInternational");
    expect(screen.getByText(copy.coverage)).toBeTruthy();
    const contactLink = screen.getByRole("link", { name: copy.contactLabel });
    expect(contactLink.getAttribute("href")).toBe(contactHref);
  });
});
