import { render, screen } from "@testing-library/react";
import { beforeEach, describe, it, expect, vi } from "bun:test";
import { resetNavigationMocks, setNavigationState } from "@test-utils/navigation";
import OneSleeveClassic from "./OneSleeveClassic";

describe("OneSleeveClassicPage", () => {
  beforeEach(() => {
    resetNavigationMocks();
    setNavigationState({
      pathname: "/products/one-sleeve-classic",
      searchParams: new URLSearchParams(),
    });
  });

  it("renders the OneSleeveClassic component", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    try {
      render(<OneSleeveClassic />);
      expect(screen.getByText(/One Sleeve Classic/i)).toBeTruthy();
      expect(screen.getByText("£45.00")).toBeTruthy();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
