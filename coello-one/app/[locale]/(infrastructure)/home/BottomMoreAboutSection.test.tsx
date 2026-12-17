import { render, screen, within } from "@testing-library/react";
import { describe, it, expect } from "bun:test";
import BottomMoreAboutSection from "./BottomMoreAboutSection";
import { clickWithAct } from "@test-utils/clickWithAct";
import { getTestTranslations } from "@test-utils/translations";

const HOME_COPY = getTestTranslations("home");
const BOTTOM_MORE_COPY = HOME_COPY.bottomMoreAbout;
const EMAIL_CARD_DESCRIPTION =
  BOTTOM_MORE_COPY.cards.find((card) => card.id === "email")?.description ?? "Email sign up";

describe("BottomMoreAboutSection", () => {
  it("exposes the editorial cards as a titled list", () => {
    render(<BottomMoreAboutSection />);
    expect(screen.getByRole("region", { name: BOTTOM_MORE_COPY.title })).toBeTruthy();

    const list = screen.getByRole("list", { name: BOTTOM_MORE_COPY.ariaLabel });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
  });

  it("opens the promo signup modal from the email card", async () => {
    render(<BottomMoreAboutSection />);

    const emailCardLabel = screen.getByText(EMAIL_CARD_DESCRIPTION);
    const interactiveCard = emailCardLabel.closest('[role="listitem"]');
    expect(interactiveCard).toBeTruthy();

    await clickWithAct(interactiveCard as HTMLElement);

    expect(await screen.findByRole("dialog", { name: /Reserve your future code/i })).toBeTruthy();
  });
});
