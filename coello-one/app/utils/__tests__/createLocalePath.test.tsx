import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import HelpPageShell from "@components/help/HelpPageShell";
import { createLocalePath } from "@/utils/createLocalePath";

const DummyContent = () => <div>hello shell</div>;

describe("createLocalePath", () => {
  it("prefixes paths with the chosen locale, including the root", () => {
    const withLocalePath = createLocalePath("es-ES");
    expect(withLocalePath("help")).toBe("/es-ES/help");
    expect(withLocalePath("")).toBe("/es-ES");
  });

  it("ensures a single leading slash without duplicating segments", () => {
    const withLocalePath = createLocalePath("en-GB");
    expect(withLocalePath("orders")).toBe("/en-GB/orders");
    expect(withLocalePath("/orders")).toBe("/en-GB/orders");
    expect(withLocalePath("/en-GB/orders")).toBe("/en-GB/orders");
    expect(withLocalePath("/es-ES/orders")).toBe("/en-GB/orders");
  });
});

describe("createLocalePath integration", () => {
  it("builds breadcrumb links that HelpPageShell renders correctly", () => {
    const withLocalePath = createLocalePath("es-ES");

    render(
      <HelpPageShell
        title="Test Shell"
        description="Testing breadcrumb integration"
        breadcrumb={[{ title: "Help Centre", href: withLocalePath("help") }]}
      >
        <DummyContent />
      </HelpPageShell>,
    );

    const helpLink = screen.getByRole("link", { name: /help centre/i });
    expect(helpLink.getAttribute("href")).toBe("/es-ES/help");
  });
});
