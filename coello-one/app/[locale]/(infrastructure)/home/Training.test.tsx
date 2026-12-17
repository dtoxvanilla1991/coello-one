import { render, screen, within } from "@testing-library/react";
import Training from "./Training";
import { describe, it, expect } from "bun:test";
import { getTestTranslations } from "@test-utils/translations";

const HOME_COPY = getTestTranslations("home");
const TRAINING_COPY = HOME_COPY.training;

describe("Training", () => {
  it("shows the training cards as unavailable until launch", () => {
    render(<Training />);
    expect(screen.getByRole("region", { name: TRAINING_COPY.title })).toBeTruthy();

    const list = screen.getByRole("list", { name: TRAINING_COPY.ariaLabel });
    const cards = list.querySelectorAll(':scope > [role="listitem"]');
    expect(cards).toHaveLength(3);

    const buttons = within(list).getAllByRole("button", { name: TRAINING_COPY.buttonLabel });
    expect(buttons).toHaveLength(3);
    for (const button of buttons) {
      expect(button.hasAttribute("disabled")).toBe(true);
    }
  });
});
