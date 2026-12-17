import { render, screen } from "@testing-library/react";
import { clickWithAct } from "@test-utils/clickWithAct";
import { describe, it, expect } from "bun:test";
import InfrastructureLayout from "./layout";

describe("InfrastructureLayout", () => {
  it("renders children and toggles navigation inertness", async () => {
    render(
      <InfrastructureLayout>
        <div>Child</div>
      </InfrastructureLayout>,
    );
    expect(await screen.findByText("Child")).toBeTruthy();
    expect(await screen.findByRole("banner")).toBeTruthy();
    expect(await screen.findByRole("contentinfo")).toBeTruthy();

    const main = await screen.findByRole("main");
    await clickWithAct(await screen.findByRole("button", { name: /toggle navigation menu/i }));
    expect(await screen.findByRole("navigation", { name: /navigation sidebar/i })).toBeTruthy();
    expect(main.closest("[inert]")).toBeTruthy();

    await clickWithAct(screen.getByRole("button", { name: /close navigation menu/i }));
    expect(main.closest("[inert]")).toBeNull();
  });
});
