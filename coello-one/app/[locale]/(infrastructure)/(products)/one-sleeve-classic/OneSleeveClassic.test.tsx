import { act, render, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, it, expect, vi } from "bun:test";
import { createStore, Provider } from "jotai";
import { resetNavigationMocks, setNavigationState } from "@test-utils/navigation";
import { cartItemsAtom, updateCartItemQuantityAtom } from "@/store/cartStore";
import { LocaleContext } from "@/localization/LocaleContext";
import { getTestTranslations } from "@test-utils/translations";
import { formatMessage } from "@/localization/formatMessage";
import OneSleeveClassic from "./OneSleeveClassic";

const happyDOM: { setURL: (url: string) => void } = Reflect.get(window, "happyDOM");

describe("OneSleeveClassic", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    resetNavigationMocks();
    happyDOM.setURL("http://localhost/products/one-sleeve-classic");
    setNavigationState({
      pathname: "/products/one-sleeve-classic",
      searchParams: new URLSearchParams(),
    });
  });

  afterEach(() => {
    happyDOM.setURL("about:blank");
    vi.restoreAllMocks();
  });

  it("renders the product name and price", () => {
    render(<OneSleeveClassic />);
    expect(screen.getByRole("heading", { level: 2, name: "One Sleeve Classic" })).toBeTruthy();
    expect(screen.getByText("£45.00")).toBeTruthy();
    const delivery = getTestTranslations("home").salesBlock;
    expect(screen.getByText(delivery.title)).toBeTruthy();
    expect(screen.getByText(delivery.description)).toBeTruthy();
  });

  it("hydrates defaults from configuration", () => {
    render(<OneSleeveClassic />);
    expect(screen.getByText(/COLOR:/).textContent).toMatch(/Gray/);
    const mediumSizeButton = screen.getByRole("radio", { name: "Size M" });
    expect(mediumSizeButton.getAttribute("aria-checked")).toBe("true");
  });

  it("changes the main image when a thumbnail is clicked", () => {
    render(<OneSleeveClassic />);
    const secondThumbnail = screen.getByAltText("One Sleeve Classic thumbnail 2");
    fireEvent.click(secondThumbnail);
    const mainImage = screen.getByAltText("One Sleeve Classic") as HTMLImageElement;
    expect(mainImage.getAttribute("src") || "").toContain("coello_one_classic_gray_back.png");
  });

  it("updates the selected color when a color radio button is clicked", () => {
    render(<OneSleeveClassic />);
    const seaBlueButton = screen.getByRole("radio", {
      name: "Color Sea Blue",
    });
    fireEvent.click(seaBlueButton);
    expect(screen.getByText(/COLOR:/).textContent).toMatch(/Sea Blue/);

    const mainImage = screen.getByAltText("One Sleeve Classic") as HTMLImageElement;
    expect(mainImage.getAttribute("src") || "").toContain("coello_one_classic_blue_front.png");

    const thumb1 = screen.getByAltText("One Sleeve Classic thumbnail 1") as HTMLImageElement;
    const thumb2 = screen.getByAltText("One Sleeve Classic thumbnail 2") as HTMLImageElement;
    const thumb3 = screen.getByAltText("One Sleeve Classic thumbnail 3") as HTMLImageElement;

    expect(thumb1.getAttribute("src") || "").toContain("coello_one_classic_blue_front.png");
    expect(thumb2.getAttribute("src") || "").toContain("coello_one_classic_blue_back.png");
    expect(thumb3.getAttribute("src") || "").toContain("coello_one_classic_blue_side.png");
  });

  it("updates the image gallery when Mild Red is selected", () => {
    render(<OneSleeveClassic />);
    const mildRedButton = screen.getByRole("radio", {
      name: "Color Mild Red",
    });
    fireEvent.click(mildRedButton);
    expect(screen.getByText(/COLOR:/).textContent).toMatch(/Mild Red/);

    const mainImage = screen.getByAltText("One Sleeve Classic") as HTMLImageElement;
    expect(mainImage.getAttribute("src") || "").toContain("coello_one_classic_red_front.png");

    const thumb1 = screen.getByAltText("One Sleeve Classic thumbnail 1") as HTMLImageElement;
    const thumb2 = screen.getByAltText("One Sleeve Classic thumbnail 2") as HTMLImageElement;
    const thumb3 = screen.getByAltText("One Sleeve Classic thumbnail 3") as HTMLImageElement;

    expect(thumb1.getAttribute("src") || "").toContain("coello_one_classic_red_front.png");
    expect(thumb2.getAttribute("src") || "").toContain("coello_one_classic_red_back.png");
    expect(thumb3.getAttribute("src") || "").toContain("coello_one_classic_red_side.png");
  });

  it("updates the selected size when a size radio button is clicked", () => {
    render(<OneSleeveClassic />);
    const largeSizeButton = screen.getByRole("radio", { name: "Size L" });
    fireEvent.click(largeSizeButton);
    expect(largeSizeButton.getAttribute("aria-checked")).toBe("true");
  });

  it("allows switching between male and female fits", () => {
    render(<OneSleeveClassic />);
    const femaleFitButton = screen.getByRole("radio", { name: /Female/ });
    fireEvent.click(femaleFitButton);
    expect(screen.getByRole("radio", { name: "Color Mild Red" })).toBeTruthy();
  });

  it("updates the selected variant when navigating to a different query", () => {
    window.history.replaceState(
      null,
      "",
      "/products/one-sleeve-classic?gender=female&color=Mild+Red&size=S",
    );
    setNavigationState({
      searchParams: new URLSearchParams("gender=female&color=Mild+Red&size=S"),
    });
    render(<OneSleeveClassic />);
    expect((screen.getByRole("radio", { name: /Female/ }) as HTMLInputElement).checked).toBe(true);
    act(() => {
      window.history.replaceState(
        null,
        "",
        "/products/one-sleeve-classic?gender=male&color=Sea+Blue&size=L",
      );
      setNavigationState({
        searchParams: new URLSearchParams("gender=male&color=Sea+Blue&size=L"),
      });
    });
    expect((screen.getByRole("radio", { name: /Male/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("radio", { name: "Color Sea Blue" }).getAttribute("aria-checked")).toBe(
      "true",
    );
    expect(screen.getByRole("radio", { name: "Size L" }).getAttribute("aria-checked")).toBe("true");
  });

  it("preserves unrelated URL parameters when changing a selection", () => {
    window.history.replaceState(null, "", "/products/one-sleeve-classic?campaign=summer");
    expect(window.location.search).toBe("?campaign=summer");
    setNavigationState({ searchParams: new URLSearchParams("campaign=summer") });
    render(<OneSleeveClassic />);
    fireEvent.click(screen.getByRole("radio", { name: "Color Sea Blue" }));
    fireEvent.click(screen.getByRole("radio", { name: "Size L" }));
    const params = new URLSearchParams(window.location.search);
    expect(params.get("campaign")).toBe("summer");
    expect(params.get("color")).toBe("Sea Blue");
    expect(params.get("size")).toBe("L");
  });

  it("preserves the selected image when navigation changes only the size", () => {
    render(<OneSleeveClassic />);
    fireEvent.click(screen.getByAltText("One Sleeve Classic thumbnail 2"));
    act(() => {
      window.history.replaceState(null, "", "/products/one-sleeve-classic?size=L");
      setNavigationState({ searchParams: new URLSearchParams("size=L") });
    });
    expect(screen.getByRole("radio", { name: "Size L" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByAltText("One Sleeve Classic").getAttribute("src")).toContain(
      "coello_one_classic_gray_back.png",
    );
  });

  it("uses configured defaults for invalid variant parameters", () => {
    window.history.replaceState(
      null,
      "",
      "/products/one-sleeve-classic?gender=invalid&color=invalid&size=invalid",
    );
    setNavigationState({ searchParams: new URLSearchParams(window.location.search) });
    render(<OneSleeveClassic />);
    expect((screen.getByRole("radio", { name: /Male/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("radio", { name: "Size M" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText(/COLOR:/).textContent).toMatch(/Gray/);
  });

  it("does not claim variant stock is known when changing fit, color or size", () => {
    render(<OneSleeveClassic />);
    fireEvent.click(screen.getByRole("radio", { name: /Female/ }));
    fireEvent.click(screen.getByRole("radio", { name: "Color Mild Red" }));
    fireEvent.click(screen.getByRole("radio", { name: "Size L" }));

    expect(screen.getByText("Availability is not currently confirmed.")).toBeTruthy();
    expect(screen.queryByText("In stock")).toBeNull();
    expect(screen.queryByText("Out of stock")).toBeNull();
  });

  it("adds the selected catalog identity to the bag", () => {
    const store = createStore();
    render(
      <Provider store={store}>
        <OneSleeveClassic />
      </Provider>,
    );
    fireEvent.click(screen.getByRole("radio", { name: /Female/ }));
    fireEvent.click(screen.getByRole("radio", { name: "Color Mild Red" }));
    fireEvent.click(screen.getByRole("radio", { name: "Size L" }));
    fireEvent.click(screen.getByRole("button", { name: /Add to Bag/i }));
    expect(store.get(cartItemsAtom)).toMatchObject([
      { productSlug: "one-sleeve-classic", fit: "female", color: "Mild Red", size: "L" },
    ]);
  });

  it("adds to the bag immediately without adding again when animation finishes", async () => {
    const store = createStore();
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    Object.defineProperty(motionPreference, "matches", { value: false });
    vi.spyOn(window, "matchMedia").mockReturnValue(motionPreference);
    render(
      <Provider store={store}>
        <button id="navbar-bag-button">Bag</button>
        <OneSleeveClassic />
      </Provider>,
    );

    const source = screen.getByAltText("One Sleeve Classic");
    const clone = document.createElement("img");
    let finishAnimation!: () => void;
    const finished = new Promise<void>((resolve) => {
      finishAnimation = resolve;
    });
    Object.defineProperty(clone, "animate", { value: () => ({ finished }) });
    vi.spyOn(source, "cloneNode").mockReturnValue(clone);

    fireEvent.click(screen.getByRole("button", { name: /Add to Bag/i }));
    expect(store.get(cartItemsAtom)[0]?.quantity).toBe(1);
    expect(document.body.contains(clone)).toBe(true);

    finishAnimation();
    await waitFor(() => expect(document.body.contains(clone)).toBe(false));
    expect(store.get(cartItemsAtom)[0]?.quantity).toBe(1);
  });

  it("adds without a fly-to-bag animation when reduced motion is requested", () => {
    const store = createStore();
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    Object.defineProperty(motionPreference, "matches", { value: true });
    vi.spyOn(window, "matchMedia").mockReturnValue(motionPreference);
    render(
      <Provider store={store}>
        <button id="navbar-bag-button">Bag</button>
        <OneSleeveClassic />
      </Provider>,
    );
    const clone = vi.spyOn(screen.getByAltText("One Sleeve Classic"), "cloneNode");

    fireEvent.click(screen.getByRole("button", { name: /Add to Bag/i }));

    expect(store.get(cartItemsAtom)[0]?.quantity).toBe(1);
    expect(clone).not.toHaveBeenCalled();
  });

  it("updates availability for the chosen size and prevents adding unavailable stock", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(
        async (input: RequestInfo | URL) =>
          Response.json({
            availability: String(input).includes("size=L") ? "unavailable" : "in_stock",
          }),
        { preconnect: globalThis.fetch.preconnect },
      ),
    );
    render(<OneSleeveClassic />);
    expect(
      await screen.findByText("Available now. Stock is not reserved in your bag."),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "Size L" }));

    expect(await screen.findByText("This selection is currently unavailable.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Add to Bag/i }).hasAttribute("disabled")).toBe(true);
  });

  it("shows the per-variant bag limit and allows adding a different size", () => {
    const store = createStore();
    const copy = getTestTranslations("product", "en-GB");
    render(
      <Provider store={store}>
        <OneSleeveClassic />
      </Provider>,
    );
    const add = screen.getByRole("button", { name: copy.classic.addToBag });
    fireEvent.click(add);
    act(() => {
      store.set(updateCartItemQuantityAtom, { id: store.get(cartItemsAtom)[0].id, quantity: 98 });
    });
    fireEvent.click(add);
    const limitMessage = formatMessage(copy.cartLimit, { quantity: 99 });
    expect(screen.getByText(limitMessage)).toBeTruthy();
    expect(add.hasAttribute("disabled")).toBe(true);
    expect(store.get(cartItemsAtom)[0].quantity).toBe(99);
    fireEvent.click(screen.getByRole("radio", { name: "Size L" }));
    expect(screen.queryByText(limitMessage)).toBeNull();
    expect(add.hasAttribute("disabled")).toBe(false);
    fireEvent.click(add);
    expect(store.get(cartItemsAtom).map((item) => item.quantity)).toEqual([99, 1]);
  });

  it("opens a size guide modal when requested", async () => {
    render(<OneSleeveClassic />);
    const sizeGuideTrigger = screen.getByRole("button", { name: /Size Guide/ });
    fireEvent.click(sizeGuideTrigger);

    await waitFor(() => {
      expect(screen.getByText(/Chest \(cm\)/)).toBeTruthy();
    });
  });

  it("supports product selection and the size guide in Spanish", async () => {
    const copy = getTestTranslations("product", "es-ES").classic;
    const store = createStore();
    render(
      <LocaleContext.Provider value="es-ES">
        <Provider store={store}>
          <OneSleeveClassic />
        </Provider>
      </LocaleContext.Provider>,
    );

    fireEvent.click(screen.getByRole("radio", { name: copy.female }));
    const delivery = getTestTranslations("home", "es-ES").salesBlock;
    expect(screen.getByText(delivery.title)).toBeTruthy();
    expect(screen.getByText(delivery.description)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Talla L" }));
    fireEvent.click(screen.getByRole("button", { name: copy.sizeGuide }));
    expect(await screen.findByText(copy.womensSizeGuide)).toBeTruthy();
    expect(screen.getByText(copy.chest)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: copy.closeSizeGuide }));
    fireEvent.click(screen.getByRole("button", { name: copy.addToBag }));
    expect(store.get(cartItemsAtom)[0]).toMatchObject({ fit: "female", size: "L" });
  });
});
