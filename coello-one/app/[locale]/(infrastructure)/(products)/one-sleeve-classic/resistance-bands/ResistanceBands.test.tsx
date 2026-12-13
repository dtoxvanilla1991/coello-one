import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "bun:test";
import { createStore, Provider } from "jotai";
import { LocaleContext } from "@/localization/LocaleContext";
import { formatMessage } from "@/localization/formatMessage";
import { addCartItemAtom, cartItemsAtom, updateCartItemQuantityAtom } from "@/store/cartStore";
import { getTestTranslations } from "@test-utils/translations";
import ResistanceBands from "./ResistanceBands";

describe("ResistanceBands", () => {
  it("uses Spanish copy and avoids unconfirmed product specifications", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    const copy = getTestTranslations("product", "es-ES").resistanceBands;
    try {
      render(
        <LocaleContext.Provider value="es-ES">
          <ResistanceBands />
        </LocaleContext.Provider>,
      );
      expect(screen.getByRole("heading", { name: copy.name })).toBeTruthy();
      expect(screen.getByText(copy.detailsPending)).toBeTruthy();
      expect(screen.getByRole("button", { name: copy.addToBag })).toBeTruthy();
      expect(screen.queryByText(/5-10 kg|Peach|Merlot/i)).toBeNull();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("adds the accessory catalog identity to the bag", () => {
    const store = createStore();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    try {
      render(
        <Provider store={store}>
          <ResistanceBands />
        </Provider>,
      );
      fireEvent.click(screen.getByRole("button", { name: /Add to bag/i }));
      expect(store.get(cartItemsAtom)).toMatchObject([
        {
          productSlug: "one-sleeve-classic/resistance-bands",
          fit: "unisex",
          color: "Trio (green, purple, blue)",
          size: "One Size",
        },
      ]);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("uses the accessory catalog identity and prevents adding unavailable stock", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ availability: "unavailable" }));
    try {
      render(<ResistanceBands />);
      expect(await screen.findByText("This selection is currently unavailable.")).toBeTruthy();
      expect(screen.getByRole("button", { name: /Add to bag/i }).hasAttribute("disabled")).toBe(
        true,
      );
      const requestUrl = String(fetchSpy.mock.calls[0][0]);
      const params = new URL(requestUrl, "http://localhost").searchParams;
      expect(params.get("product")).toBe("one-sleeve-classic/resistance-bands");
      expect(params.get("fit")).toBe("unisex");
      expect(params.get("color")).toBe("Trio (green, purple, blue)");
      expect(params.get("size")).toBe("One Size");
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("explains the bag limit and enables adding again after reducing the quantity", () => {
    const store = createStore();
    const copy = getTestTranslations("product", "es-ES");
    const limitMessage = formatMessage(copy.cartLimit, { quantity: 99 });
    store.set(addCartItemAtom, {
      productSlug: "one-sleeve-classic/resistance-bands",
      name: copy.resistanceBands.name,
      image: "/test.png",
      price: 20,
      fit: "unisex",
      color: "Trio (green, purple, blue)",
      size: "One Size",
      quantity: 99,
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    try {
      render(
        <LocaleContext.Provider value="es-ES">
          <Provider store={store}>
            <ResistanceBands />
          </Provider>
        </LocaleContext.Provider>,
      );
      const add = screen.getByRole("button", { name: copy.resistanceBands.addToBag });
      expect(screen.getByText(limitMessage)).toBeTruthy();
      expect(add.hasAttribute("disabled")).toBe(true);
      fireEvent.click(add);
      expect(store.get(cartItemsAtom)[0].quantity).toBe(99);
      act(() => {
        store.set(updateCartItemQuantityAtom, { id: store.get(cartItemsAtom)[0].id, quantity: 98 });
      });
      expect(screen.queryByText(limitMessage)).toBeNull();
      expect(add.hasAttribute("disabled")).toBe(false);
      fireEvent.click(add);
      expect(store.get(cartItemsAtom)[0].quantity).toBe(99);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
