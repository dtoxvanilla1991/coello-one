import { beforeEach, describe, expect, it } from "bun:test";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { CartItem } from "@/store/cartStore";
import { cartItemsAtom } from "@/store/cartStore";
import { resetNavigationMocks, routerMocks } from "@test-utils/navigation";
import { trackEventMock } from "@test-utils/trackEventMock";
import { DEFAULT_LOCALE } from "@config/i18n";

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

  it("charges £5 at £45 and shows the remaining penny", () => {
    renderWithCart([
      {
        id: "osc-men-gray-m",
        name: "One Sleeve Classic",
        image: "/athletes/vertical/coello_one_classic_gray_front.png",
        price: 45,
        quantity: 1,
        size: "M",
        color: "Gray",
        fit: "male",
      },
    ]);

    expect(screen.getByText("Add £0.01 more for free standard delivery")).toBeTruthy();
    const row = screen.getByText("Standard delivery").parentElement;
    expect(row).toBeTruthy();
    expect(within(row as HTMLElement).getByText("£5.00")).toBeTruthy();
  });

  it("offers free standard delivery at £45.01", () => {
    renderWithCart([
      {
        id: "osc-men-gray-m",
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
