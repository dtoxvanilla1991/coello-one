import { render, screen, within } from "@testing-library/react";
import StoryBlock from "./StoryBlock";
import { describe, it, expect } from "bun:test";
import { getTestTranslations } from "@test-utils/translations";

const STORY_BLOCK_COPY = getTestTranslations("home").storyBlock;

describe("StoryBlock", () => {
  it("renders the three brand pillars in a named list", () => {
    render(<StoryBlock />);
    const list = screen.getByRole("list", { name: STORY_BLOCK_COPY.ariaLabel });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);

    for (const title of [
      STORY_BLOCK_COPY.ideaTitle,
      STORY_BLOCK_COPY.spiritTitle,
      STORY_BLOCK_COPY.focusTitle,
    ]) {
      expect(within(list).getByText(title)).toBeTruthy();
    }
  });
});
