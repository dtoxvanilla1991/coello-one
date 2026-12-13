import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect } from "bun:test";
import InfrastructureLayout from "./layout";

describe("InfrastructureLayout", () => {
  it("should render its children", async () => {
    render(
      <InfrastructureLayout>
        <div>Child Component</div>
      </InfrastructureLayout>,
    );
    expect(await screen.findByText("Child Component")).toBeTruthy();
  });

  it("should render the Navbar, NavbarSider, and Footer components", async () => {
    render(
      <InfrastructureLayout>
        <div>Child</div>
      </InfrastructureLayout>,
    );
    expect(await screen.findByRole("banner")).toBeTruthy();
    expect(await screen.findByRole("contentinfo")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: /toggle navigation menu/i }));
    expect(await screen.findByRole("navigation", { name: /navigation sidebar/i })).toBeTruthy();
    const main = await screen.findByRole("main");
    expect(main.closest("[inert]")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /close navigation menu/i }));
    expect(main.closest("[inert]")).toBeNull();
  });

  it("should provide a main content region", async () => {
    render(
      <InfrastructureLayout>
        <div>Child</div>
      </InfrastructureLayout>,
    );
    expect(await screen.findByRole("main")).toBeTruthy();
  });
});
