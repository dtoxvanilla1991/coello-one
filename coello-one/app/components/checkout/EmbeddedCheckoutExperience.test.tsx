import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { LocaleContext } from "@/localization/LocaleContext";
import { cartItemsAtom } from "@/store/cartStore";
import { reuseCheckoutAttempt } from "@/utils/checkoutAttemptStorage";
import { getTestTranslations } from "@test-utils/translations";
import { resetNavigationMocks, routerMocks } from "@test-utils/navigation";
import { clickWithAct } from "@test-utils/clickWithAct";

mock.module("@/components/CheckoutForm", () => ({
  CheckoutForm: ({ clientSecret }: { clientSecret: string }) => (
    <div data-testid="checkout-form">{clientSecret}</div>
  ),
}));

const { EmbeddedCheckoutExperience } = await import("./EmbeddedCheckoutExperience");

function checkoutStore() {
  const store = createStore();
  store.set(cartItemsAtom, [
    {
      id: "test",
      productSlug: "one-sleeve-classic",
      name: "Top",
      image: "/top.png",
      fit: "male",
      color: "Stone Gray",
      size: "M",
      price: 45,
      quantity: 1,
    },
  ]);
  return store;
}

async function reviewAddress(postcode = "SW1A 1AA") {
  for (const [label, value] of [
    ["Full name", "Test Customer"],
    ["Address line 1", "1 Test Street"],
    ["Town or city", "London"],
    ["Postcode", postcode],
  ]) {
    const input = screen.getByLabelText(label);
    fireEvent.focusIn(input);
    fireEvent.change(input, { target: { value } });
  }
  await clickWithAct(screen.getByRole("button", { name: "Review delivery address" }));
}

async function startCheckout() {
  await reviewAddress();
  await clickWithAct(await screen.findByRole("button", { name: "Continue to payment" }));
}

describe("EmbeddedCheckoutExperience", () => {
  beforeEach(() => {
    resetNavigationMocks();
    sessionStorage.clear();
  });

  afterEach(() => {
    mock.restore();
  });

  it("reviews the delivery address before requesting a client secret", async () => {
    const fetchMock = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ clientSecret: "cs_test", sessionId: "cs_test_session" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );

    expect(fetchMock).not.toHaveBeenCalled();
    await startCheckout();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("checkout-form").textContent).toContain("cs_test");
    const options = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(options.body))).toEqual({
      items: [
        {
          productSlug: "one-sleeve-classic",
          fit: "male",
          color: "Stone Gray",
          size: "M",
          quantity: 1,
          reviewedUnitAmount: 4500,
        },
      ],
      reviewedSubtotal: 4500,
      reviewedShipping: 500,
      deliveryAddress: {
        name: "Test Customer",
        line1: "1 Test Street",
        line2: "",
        city: "London",
        postcode: "SW1A 1AA",
        country: "GB",
      },
    });
  });

  it("rejects a Crown Dependency postcode without creating a checkout", async () => {
    const fetchMock = spyOn(globalThis, "fetch");
    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await reviewAddress("JE2 3AA");
    await screen.findByText("Enter a UK delivery postcode.");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Continue to payment" })).toBeNull();
  });

  it("does not ask for an address or create a session when the bag is empty", () => {
    const fetchMock = spyOn(globalThis, "fetch");
    render(
      <Provider store={createStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    expect(screen.getByText(/your bag or item availability has changed/i)).toBeTruthy();
    expect(screen.queryByLabelText("Full name")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("allows corrections before the address is confirmed for payment", async () => {
    const fetchMock = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ clientSecret: "cs_test", sessionId: "cs_test_session" }), {
        status: 200,
      }),
    );
    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await reviewAddress();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Delivering to" }));
    await clickWithAct(await screen.findByRole("button", { name: "Edit address" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Full name"));
    const postcode = screen.getByLabelText("Postcode");
    fireEvent.focusIn(postcode);
    fireEvent.change(postcode, { target: { value: "bt1 5gs" } });
    await clickWithAct(screen.getByRole("button", { name: "Review delivery address" }));
    await screen.findByText("BT1 5GS");
    expect(fetchMock).not.toHaveBeenCalled();
    await clickWithAct(screen.getByRole("button", { name: "Continue to payment" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).deliveryAddress.postcode).toBe(
      "BT1 5GS",
    );
    expect(screen.queryByRole("button", { name: "Edit address" })).toBeNull();
  });

  it("only lets the customer edit after the existing checkout is safely released", async () => {
    const fetchMock = spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ clientSecret: "secret", sessionId: "cs_test_session" })),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: "released" })));
    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    await screen.findByTestId("checkout-form");
    const key = new Headers(fetchMock.mock.calls[0][1]?.headers).get("Idempotency-Key");
    await clickWithAct(screen.getByRole("button", { name: "Change address and restart payment" }));
    await screen.findByLabelText("Full name");
    expect(document.activeElement).toBe(screen.getByLabelText("Full name"));
    expect(fetchMock.mock.calls[1][0]).toBe("/api/checkout/session/cancel");
    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get("Idempotency-Key")).toBe(key);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      sessionId: "cs_test_session",
    });
    expect(sessionStorage.getItem("coello.checkout.attempt")).toBeNull();
    expect(screen.queryByTestId("checkout-form")).toBeNull();
  });

  it("keeps the existing attempt locked when the session cannot be safely closed", async () => {
    const errorLog = spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ clientSecret: "secret", sessionId: "cs_test_session" })),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "Pending" }), { status: 409 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: "released" })));
    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    await screen.findByTestId("checkout-form");
    await clickWithAct(screen.getByRole("button", { name: "Change address and restart payment" }));
    await screen.findByText(/couldn't safely close this payment session/i);
    expect(errorLog).toHaveBeenCalled();
    expect(screen.queryByLabelText("Full name")).toBeNull();
    expect(screen.queryByTestId("checkout-form")).toBeNull();
    expect(sessionStorage.getItem("coello.checkout.attempt")).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await clickWithAct(screen.getByRole("button", { name: "Change address and restart payment" }));
    await screen.findByLabelText("Full name");
    expect(fetchMock.mock.calls[2][1]?.headers).toEqual(fetchMock.mock.calls[1][1]?.headers);
    expect(sessionStorage.getItem("coello.checkout.attempt")).toBeNull();
  });

  it("opens the order rather than allowing an address change if payment completed", async () => {
    spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ clientSecret: "secret", sessionId: "cs_test_session" })),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "paid", sessionId: "cs_test_session" })),
      );
    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    await screen.findByTestId("checkout-form");
    await clickWithAct(screen.getByRole("button", { name: "Change address and restart payment" }));
    await waitFor(() =>
      expect(routerMocks.replace).toHaveBeenCalledWith("/return?session_id=cs_test_session"),
    );
    expect(screen.queryByLabelText("Full name")).toBeNull();
    expect(sessionStorage.getItem("coello.checkout.attempt")).not.toBeNull();
  });

  it("surfaces an error when the API call fails", async () => {
    const fetchMock = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "Server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );

    await startCheckout();
    await waitFor(() =>
      expect(screen.getByText(/unable to load the secure checkout experience/i)).toBeTruthy(),
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: /retry checkout/i })).toBeTruthy();
  });

  it("opens the order status instead of mounting another payment form for a completed session", async () => {
    const fetchMock = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ completedSessionId: "cs_test_completed" }), {
        status: 200,
      }),
    );
    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );

    await startCheckout();
    await waitFor(() =>
      expect(routerMocks.replace).toHaveBeenCalledWith("/return?session_id=cs_test_completed"),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("checkout-form")).toBeNull();
    expect(screen.getByText(getTestTranslations("checkout").embedded.checkingOrder)).toBeTruthy();
  });

  it("explains a changed bag and reuses the idempotency key on retry", async () => {
    const fetchMock = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "changed" }), { status: 409 }),
    );
    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    await screen.findByText(/your bag or item availability has changed/i);
    expect(screen.getByRole("button", { name: /review bag/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /retry checkout/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const first = fetchMock.mock.calls[0][1] as RequestInit;
    const second = fetchMock.mock.calls[1][1] as RequestInit;
    expect(first.headers).toEqual(second.headers);
    expect(first.body).toBe(second.body);
  });

  it("keeps the same request when the language changes without remounting", async () => {
    let resolveInitialRequest!: (response: Response) => void;
    const initialRequest = new Promise<Response>((resolve) => {
      resolveInitialRequest = resolve;
    });
    const fetchMock = spyOn(globalThis, "fetch")
      .mockReturnValueOnce(initialRequest)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ clientSecret: "cs_test_retry", sessionId: "cs_test_session" }),
          { status: 200 },
        ),
      );

    const store = checkoutStore();
    const { rerender } = render(
      <Provider store={store}>
        <LocaleContext.Provider value="en-GB">
          <EmbeddedCheckoutExperience />
        </LocaleContext.Provider>
      </Provider>,
    );

    await startCheckout();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    rerender(
      <Provider store={store}>
        <LocaleContext.Provider value="es-ES">
          <EmbeddedCheckoutExperience />
        </LocaleContext.Provider>
      </Provider>,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    resolveInitialRequest(new Response(JSON.stringify({ error: "Server error" }), { status: 500 }));
    const spanish = getTestTranslations("checkout", "es-ES").embedded;
    await screen.findByText(spanish.error);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: spanish.retry }));
    await waitFor(() =>
      expect(screen.getByTestId("checkout-form").textContent).toContain("cs_test_retry"),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toEqual(
      (fetchMock.mock.calls[1][1] as RequestInit).headers,
    );
  });

  it("reuses the same attempt after navigating away and returning", async () => {
    const fetchMock = spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ clientSecret: "cs_test", sessionId: "cs_test_session" })),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ clientSecret: "cs_test", sessionId: "cs_test_session" })),
      );
    const store = checkoutStore();
    const first = render(
      <Provider store={store}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    await screen.findByTestId("checkout-form");
    first.unmount();
    render(
      <Provider store={store}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    await screen.findByTestId("checkout-form");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toEqual(
      (fetchMock.mock.calls[1][1] as RequestInit).headers,
    );
    expect((fetchMock.mock.calls[0][1] as RequestInit).body).toBe(
      (fetchMock.mock.calls[1][1] as RequestInit).body,
    );
  });

  it("offers a new attempt only after the server confirms the old one expired", async () => {
    const fetchMock = spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "attempt_expired" }), { status: 409 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ clientSecret: "cs_test_new", sessionId: "cs_test_new" })),
      );
    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    await clickWithAct(await screen.findByRole("button", { name: "Start a new checkout" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await clickWithAct(screen.getByRole("button", { name: "Continue to payment" }));
    await screen.findByTestId("checkout-form");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).not.toEqual(
      (fetchMock.mock.calls[1][1] as RequestInit).headers,
    );
  });

  it("allows restart when the confirmed expired attempt was already cleared", async () => {
    let resolveRequest!: (response: Response) => void;
    spyOn(globalThis, "fetch").mockReturnValueOnce(
      new Promise((resolve) => (resolveRequest = resolve)),
    );
    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    sessionStorage.removeItem("coello.checkout.attempt");
    await act(async () => {
      resolveRequest(new Response(JSON.stringify({ code: "attempt_expired" }), { status: 409 }));
    });
    expect(await screen.findByRole("button", { name: "Start a new checkout" })).toBeTruthy();
  });

  it("does not discard a newer attempt when an older session expires", async () => {
    let resolveRequest!: (response: Response) => void;
    spyOn(globalThis, "fetch").mockReturnValueOnce(
      new Promise((resolve) => (resolveRequest = resolve)),
    );
    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    sessionStorage.removeItem("coello.checkout.attempt");
    const newKey = reuseCheckoutAttempt("new bag");
    await act(async () => {
      resolveRequest(new Response(JSON.stringify({ code: "attempt_expired" }), { status: 409 }));
    });
    expect(await screen.findByRole("button", { name: "Start a new checkout" })).toBeTruthy();
    expect(reuseCheckoutAttempt("new bag")).toBe(newKey);
  });

  it("does not create a checkout when stored attempt data is invalid", async () => {
    const fetchMock = spyOn(globalThis, "fetch");
    spyOn(console, "error").mockImplementation(() => {});
    sessionStorage.setItem("coello.checkout.attempt", "invalid");
    render(
      <Provider store={checkoutStore()}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    expect(
      screen.getByText(getTestTranslations("checkout").embedded.storageUnavailable),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not create another attempt when the bag changes during initialization", async () => {
    let resolveOld!: (response: Response) => void;
    const fetchMock = spyOn(globalThis, "fetch")
      .mockReturnValueOnce(new Promise((resolve) => (resolveOld = resolve)))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ completedSessionId: "cs_test_old" }), { status: 200 }),
      );
    const store = checkoutStore();
    render(
      <Provider store={store}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    act(() => {
      store.set(
        cartItemsAtom,
        store.get(cartItemsAtom).map((item) => ({ ...item, quantity: 2 })),
      );
    });
    expect(screen.getByText(/restore the original bag/i)).toBeTruthy();
    expect(screen.queryByTestId("checkout-form")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveOld(
        new Response(JSON.stringify({ completedSessionId: "cs_test_old" }), { status: 200 }),
      );
    });
    expect(routerMocks.replace).not.toHaveBeenCalled();
    act(() => {
      store.set(
        cartItemsAtom,
        store.get(cartItemsAtom).map((item) => ({ ...item, quantity: 1 })),
      );
    });
    await waitFor(() =>
      expect(routerMocks.replace).toHaveBeenCalledWith("/return?session_id=cs_test_old"),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toEqual(
      (fetchMock.mock.calls[1][1] as RequestInit).headers,
    );
    expect((fetchMock.mock.calls[0][1] as RequestInit).body).toBe(
      (fetchMock.mock.calls[1][1] as RequestInit).body,
    );
  });

  it("hides an already mounted payment form when the bag changes", async () => {
    const fetchMock = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ clientSecret: "cs_test", sessionId: "cs_test_session" }), {
        status: 200,
      }),
    );
    const store = checkoutStore();
    render(
      <Provider store={store}>
        <EmbeddedCheckoutExperience />
      </Provider>,
    );
    await startCheckout();
    await screen.findByTestId("checkout-form");
    act(() => {
      store.set(
        cartItemsAtom,
        store.get(cartItemsAtom).map((item) => ({ ...item, quantity: 2 })),
      );
    });
    expect(screen.queryByTestId("checkout-form")).toBeNull();
    expect(screen.getByText(/restore the original bag/i)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
