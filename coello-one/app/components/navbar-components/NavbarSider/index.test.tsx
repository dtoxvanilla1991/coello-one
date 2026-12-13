import { beforeEach, describe, expect, it } from "bun:test";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { siderCollapsedAtom } from "@/store/siderStore";
import { LocaleProvider } from "@/localization/LocaleProvider";
import { resetNavigationMocks } from "@test-utils/navigation";
import type { SupportedLocale } from "@config/i18n";

const { NavbarSiderComponent } = await import("./index");

function renderSider(collapsed: boolean, locale: SupportedLocale = "en-GB") {
  const store = createStore();
  store.set(siderCollapsedAtom, collapsed);

  const renderResult = render(
    <Provider store={store}>
      <LocaleProvider value={locale}>
        <button id="navbar-menu-button">Menu</button>
        <NavbarSiderComponent />
      </LocaleProvider>
    </Provider>,
  );

  return { store, renderResult };
}

describe("NavbarSiderComponent", () => {
  beforeEach(() => {
    resetNavigationMocks();
  });

  it("opens navigation as a named modal dialog", () => {
    const { store } = renderSider(true);

    act(() => {
      store.set(siderCollapsedAtom, false);
    });

    const dialog = screen.getByRole("dialog", { name: "Menu" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByRole("navigation", { name: /navigation sidebar/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /close navigation menu/i })).toBeTruthy();
  });

  it("excludes the closed menu and closes using its labelled control", () => {
    const { store } = renderSider(true);
    const toggle = screen.getByRole("button", { name: "Menu" });
    toggle.focus();
    expect(screen.queryByRole("dialog") === null).toBe(true);

    act(() => {
      store.set(siderCollapsedAtom, false);
    });
    fireEvent.click(screen.getByRole("button", { name: /close navigation menu/i }));
    expect(store.get(siderCollapsedAtom)).toBe(true);
  });

  it("wraps keyboard focus at the dialog boundaries", () => {
    const { store } = renderSider(true);
    act(() => {
      store.set(siderCollapsedAtom, false);
    });
    const first = screen.getByRole("button", { name: /close navigation menu/i });
    const last = screen.getByRole("link", { name: "Help" });
    for (const element of [first, last]) {
      Object.defineProperty(element, "getClientRects", {
        value: () => [new DOMRect(0, 0, 10, 10)],
      });
    }

    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement === first).toBe(true);
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement === last).toBe(true);
  });

  it("links each shopping tab and catalog entry to an existing localized product route", () => {
    const { store } = renderSider(true);
    act(() => {
      store.set(siderCollapsedAtom, false);
    });

    const womensLink = screen.getByRole("link", { name: /shop women's one sleeve classic/i });
    expect(womensLink.getAttribute("href")).toBe(
      "/en-GB/one-sleeve-classic?gender=female&size=M&color=Mild+Red",
    );
    expect(womensLink.parentElement?.querySelector("img") == null).toBe(true);
    fireEvent.click(screen.getByRole("tab", { name: "MEN" }));
    expect(
      screen.getByRole("link", { name: /shop men's one sleeve classic/i }).getAttribute("href"),
    ).toBe("/en-GB/one-sleeve-classic?gender=male&size=M&color=Sea+Blue");
    fireEvent.click(screen.getByRole("tab", { name: "ACCESSORIES" }));
    expect(screen.getByRole("link", { name: /shop resistance bands/i }).getAttribute("href")).toBe(
      "/en-GB/one-sleeve-classic/resistance-bands",
    );
    expect(screen.getByRole("link", { name: "One Sleeve Classic" }).getAttribute("href")).toBe(
      "/en-GB/one-sleeve-classic",
    );
    expect(screen.getByRole("link", { name: "Resistance Bands" }).getAttribute("href")).toBe(
      "/en-GB/one-sleeve-classic/resistance-bands",
    );
  });

  it("uses the active locale and closes after a product link is selected", () => {
    const { store } = renderSider(true, "es-ES");
    act(() => {
      store.set(siderCollapsedAtom, false);
    });
    const link = screen.getByRole("link", { name: "Ver One Sleeve Classic para mujer" });
    expect(link.getAttribute("href")).toBe(
      "/es-ES/one-sleeve-classic?gender=female&size=M&color=Mild+Red",
    );
    fireEvent.click(link);
    expect(store.get(siderCollapsedAtom)).toBe(true);
  });
});
