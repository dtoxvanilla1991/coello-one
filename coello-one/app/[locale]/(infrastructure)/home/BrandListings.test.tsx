import { render, screen, within } from "@testing-library/react";
import { describe, it, expect } from "bun:test";
import BrandListings from "./BrandListings";

describe("BrandListings", () => {
  it("renders the women's line listing", () => {
    render(<BrandListings />);
    const womensHeading = screen.getByRole("heading", {
      level: 5,
      name: /^Women's line$/i,
    });
    const womensList = womensHeading.nextElementSibling as HTMLElement;
    expect(within(womensList).getByText("Women's Passion")).toBeTruthy();
  });

  it("renders the men's line listing", () => {
    render(<BrandListings />);
    const mensHeading = screen.getByRole("heading", {
      level: 5,
      name: /^Men's line$/i,
    });
    const mensList = mensHeading.nextElementSibling as HTMLElement;
    expect(within(mensList).getByText("Men's Passion")).toBeTruthy();
  });
});
