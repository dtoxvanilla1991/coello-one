import { beforeEach, describe, expect, it } from "bun:test";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { CartItem } from "@/store/cartStore";
import { cartItemsAtom } from "@/store/cartStore";
import { resetNavigationMocks, routerMocks } from "@test-utils/navigation";
import { trackEventMock } from "@test-utils/trackEventMock";
import { clickWithAct } from "@test-utils/clickWithAct";
import { DEFAULT_LOCALE } from "@config/i18n";
import { LocaleContext } from "@/localization/LocaleContext";

const { BagContent } = await import("./BagContent");

const renderWithCart = (items: CartItem[] = []) => {
  const store = createStore();
  store.set(cartItemsAtom, items);

  return render(
    <Provider store={store}>
      <BagContent />
    </Provider>,
  );
};

describe("BagContent", () => {
  beforeEach(() => {
    resetNavigationMocks();
    trackEventMock.mockReset();
  });

  it("shows an empty state when the cart has no items", () => {
    renderWithCart();

    const bagHeadings = screen.getAllByRole("heading", { name: /your bag/i });
    expect(bagHeadings.length).toBeGreaterThan(0);
    expect(screen.getByText(/your bag is empty/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /continue shopping/i })).toBeTruthy();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByText(/free express shipping/i)).toBeNull();
  });

  it("renders order details with correct totals for active items", () => {
    const items: CartItem[] = [
      {
        id: "osc-men-gray-m",
        productSlug: "one-sleeve-classic",
        name: "One Sleeve Classic",
        image: "/athletes/vertical/coello_one_classic_gray_front.png",
        price: 45,
        quantity: 2,
        size: "M",
        color: "Gray",
        fit: "male",
      },
      {
        id: "osc-women-sea-l",
        productSlug: "one-sleeve-classic",
        name: "One Sleeve Classic",
        image: "/athletes/vertical/coello_one_classic_gray_back.png",
        price: 45,
        quantity: 1,
        size: "L",
        color: "Sea Blue",
        fit: "female",
      },
    ];

    renderWithCart(items);

    expect(screen.queryByText("Diffuse Sweat Headband")).toBeNull();
    expect(screen.queryByText("Recovery Grip Gloves")).toBeNull();
    expect(screen.queryByText("Cool Down Bottle")).toBeNull();
    expect(screen.queryByRole("textbox", { name: /code/i })).toBeNull();

    const summaryLabel = screen.getByText(/order summary/i);
    const summaryCard = summaryLabel.closest(".ant-card");
    expect(summaryCard).toBeTruthy();
    const summaryRegion = summaryCard ? within(summaryCard as HTMLElement) : screen;

    const subtotalRow = summaryRegion.getByText("Subtotal").parentElement;
    expect(subtotalRow).toBeTruthy();
    expect(within(subtotalRow as HTMLElement).getByText("£135.00")).toBeTruthy();

    const shippingRow = summaryRegion.getByText("Standard delivery").parentElement;
    expect(shippingRow).toBeTruthy();
    expect(within(shippingRow as HTMLElement).getByText("Free")).toBeTruthy();

    const totalRow = summaryRegion.getByText("Total").closest(".ant-flex");
    expect(totalRow).toBeTruthy();
    expect(within(totalRow as HTMLElement).getByText("£135.00")).toBeTruthy();
  });

  it("does not describe unverified accessory details as a women's fit", () => {
    renderWithCart([
      {
        id: "bands",
        productSlug: "one-sleeve-classic/resistance-bands",
        name: "Coello Resistance Bands",
        image: "/accessories/resistance-bands.png",
        price: 20,
        quantity: 1,
        fit: "unisex",
        color: "Trio (green, purple, blue)",
        size: "One Size",
      },
    ]);
    expect(screen.getByText("Product details to be confirmed")).toBeTruthy();
    expect(screen.queryByText(/Women's \/ Trio/)).toBeNull();
  });

  it("distinguishes and removes the intended product variant", () => {
    const item: CartItem = {
      id: "gray-m",
      productSlug: "one-sleeve-classic",
      name: "One Sleeve Classic",
      image: "/test.png",
      price: 45,
      quantity: 1,
      size: "M",
      color: "Gray",
      fit: "male",
    };
    renderWithCart([
      item,
      { ...item, id: "blue-l", color: "Blue", size: "L" },
      { ...item, id: "red-s", color: "Red", size: "S" },
    ]);
    const removeBlue = screen.getByRole("button", {
      name: "Remove One Sleeve Classic, Men's / Blue / Size L",
    });
    removeBlue.focus();
    fireEvent.click(removeBlue);
    expect(screen.queryByText("Men's / Blue / Size L")).toBeNull();
    expect(screen.getByText("Men's / Gray / Size M")).toBeTruthy();
    const removeRed = screen.getByRole("button", {
      name: "Remove One Sleeve Classic, Men's / Red / Size S",
    });
    expect(document.activeElement).toBe(removeRed);
    fireEvent.click(removeRed);
    const removeGray = screen.getByRole("button", {
      name: "Remove One Sleeve Classic, Men's / Gray / Size M",
    });

    expect(document.activeElement).toBe(removeGray);
    fireEvent.click(removeGray);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Continue shopping" }));
  });

  it("does not move focus when removal was not activated from the focused button", () => {
    renderWithCart([
      {
        id: "gray-m",
        productSlug: "one-sleeve-classic",
        name: "One Sleeve Classic",
        image: "/test.png",
        price: 45,
        quantity: 1,
        size: "M",
        color: "Gray",
        fit: "male",
      },
    ]);
    const wishlist = screen.getByRole("radio", { name: /wishlist/i });
    act(() => wishlist.focus());
    fireEvent.click(
      screen.getByRole("button", { name: "Remove One Sleeve Classic, Men's / Gray / Size M" }),
    );
    expect(screen.getByText("Your bag is empty")).toBeTruthy();
    expect(document.activeElement).toBe(wishlist);
  });

  it("names removal controls in Spanish", () => {
    const store = createStore();
    store.set(cartItemsAtom, [
      {
        id: "gray-m",
        productSlug: "one-sleeve-classic",
        name: "One Sleeve Classic",
        image: "/test.png",
        price: 45,
        quantity: 1,
        size: "M",
        color: "Gray",
        fit: "male",
      },
    ]);
    render(
      <LocaleContext.Provider value="es-ES">
        <Provider store={store}>
          <BagContent />
        </Provider>
      </LocaleContext.Provider>,
    );
    expect(
      screen.getByRole("button", {
        name: "Quitar One Sleeve Classic, Corte hombre / Gray / Talla M",
      }),
    ).toBeTruthy();
  });

  it("charges £5 at £45 and describes the threshold without asking for a penny", () => {
    renderWithCart([
      {
        id: "osc-men-gray-m",
        productSlug: "one-sleeve-classic",
        name: "One Sleeve Classic",
        image: "/athletes/vertical/coello_one_classic_gray_front.png",
        price: 45,
        quantity: 1,
        size: "M",
        color: "Gray",
        fit: "male",
      },
    ]);

    expect(
      screen.getByText("Add another item — free standard delivery on orders over £45"),
    ).toBeTruthy();
    const row = screen.getByText("Standard delivery").parentElement;
    expect(row).toBeTruthy();
    expect(within(row as HTMLElement).getByText("£5.00")).toBeTruthy();
  });

  it("uses the Spanish threshold message when less than £1 remains", () => {
    const store = createStore();
    store.set(cartItemsAtom, [
      {
        id: "threshold-item",
        productSlug: "one-sleeve-classic",
        name: "One Sleeve Classic",
        image: "/athletes/vertical/coello_one_classic_gray_front.png",
        price: 44.5,
        quantity: 1,
        size: "M",
        color: "Gray",
        fit: "male",
      },
    ]);
    render(
      <LocaleContext.Provider value="es-ES">
        <Provider store={store}>
          <BagContent />
        </Provider>
      </LocaleContext.Provider>,
    );
    expect(
      screen.getByText("Añade otro artículo: envío estándar gratis en pedidos superiores a 45 £"),
    ).toBeTruthy();
  });

  it("shows the amount when exactly £1 remains for free delivery", () => {
    renderWithCart([
      {
        id: "threshold-item",
        productSlug: "one-sleeve-classic",
        name: "One Sleeve Classic",
        image: "/test.png",
        price: 44.01,
        quantity: 1,
        size: "M",
        color: "Gray",
        fit: "male",
      },
    ]);

    expect(screen.getByText("Add £1.00 more for free standard delivery")).toBeTruthy();
  });

  it("updates quantity and delivery when the quantity buttons are used", async () => {
    renderWithCart([
      {
        id: "osc-men-gray-m",
        productSlug: "one-sleeve-classic",
        name: "One Sleeve Classic",
        image: "/athletes/vertical/coello_one_classic_gray_front.png",
        price: 45,
        quantity: 1,
        size: "M",
        color: "Gray",
        fit: "male",
      },
    ]);

    const decrease = screen.getByRole("button", { name: /decrease quantity for one sleeve/i });
    const increase = screen.getByRole("button", { name: /increase quantity for one sleeve/i });
    expect(decrease.getAttribute("aria-disabled")).toBe("true");
    await clickWithAct(decrease);
    expect(
      screen
        .getByRole("spinbutton", { name: /quantity for one sleeve/i })
        .getAttribute("aria-valuenow"),
    ).toBe("1");

    await clickWithAct(increase);
    expect(
      screen
        .getByRole("spinbutton", { name: /quantity for one sleeve/i })
        .getAttribute("aria-valuenow"),
    ).toBe("2");
    const delivery = screen.getByText("Standard delivery").parentElement as HTMLElement;
    expect(within(delivery).getByText("Free")).toBeTruthy();

    await clickWithAct(decrease);
    expect(within(delivery).getByText("£5.00")).toBeTruthy();
  });

  it("does not increase a quantity beyond the checkout limit", async () => {
    renderWithCart([
      {
        id: "osc-men-gray-m",
        productSlug: "one-sleeve-classic",
        name: "One Sleeve Classic",
        image: "/athletes/vertical/coello_one_classic_gray_front.png",
        price: 45,
        quantity: 99,
        size: "M",
        color: "Gray",
        fit: "male",
      },
    ]);

    const increase = screen.getByRole("button", { name: /increase quantity for one sleeve/i });
    expect(increase.getAttribute("aria-disabled")).toBe("true");
    await clickWithAct(increase);
    expect(
      screen
        .getByRole("spinbutton", { name: /quantity for one sleeve/i })
        .getAttribute("aria-valuenow"),
    ).toBe("99");
  });

  it("offers free standard delivery at £45.01", () => {
    renderWithCart([
      {
        id: "osc-men-gray-m",
        productSlug: "one-sleeve-classic",
        name: "One Sleeve Classic",
        image: "/athletes/vertical/coello_one_classic_gray_front.png",
        price: 45.01,
        quantity: 1,
        size: "M",
        color: "Gray",
        fit: "male",
      },
    ]);

    expect(screen.getByText("You have qualified for free standard delivery")).toBeTruthy();
    const row = screen.getByText("Standard delivery").parentElement;
    expect(row).toBeTruthy();
    expect(within(row as HTMLElement).getByText("Free")).toBeTruthy();
  });

  it("navigates back to the home route when Continue shopping is pressed", () => {
    renderWithCart();

    fireEvent.click(screen.getByRole("button", { name: /continue shopping/i }));

    expect(routerMocks.push).toHaveBeenCalledWith(`/${DEFAULT_LOCALE}`);
  });

  it("tracks checkout attempts with the aggregated totals", () => {
    const items: CartItem[] = [
      {
        id: "osc-men-gray-m",
        productSlug: "one-sleeve-classic",
        name: "One Sleeve Classic",
        image: "/athletes/vertical/coello_one_classic_gray_front.png",
        price: 45,
        quantity: 2,
        size: "M",
        color: "Gray",
        fit: "male",
      },
    ];

    renderWithCart(items);

    fireEvent.click(screen.getByRole("button", { name: /checkout securely/i }));

    expect(trackEventMock).toHaveBeenCalledTimes(1);
    const [, payload] = trackEventMock.mock.calls[0];

    expect(payload).toMatchObject({
      subtotal: 90,
      shipping: 0,
      total: 90,
      itemCount: 2,
    });
    expect(routerMocks.push).toHaveBeenCalledWith(`/${DEFAULT_LOCALE}/checkout`);
  });
});
