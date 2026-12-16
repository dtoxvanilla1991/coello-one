import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import { act, render, screen, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import {
  cartItemsAtom,
  cartRevisionAtom,
  cartStorageStatusAtom,
  cartVariantId,
} from "@/store/cartStore";
import {
  bindStoredCheckoutAttempt,
  checkoutCartFingerprint,
  reuseCheckoutAttempt,
} from "@/utils/checkoutAttemptStorage";
import { getTestTranslations } from "@test-utils/translations";
import { ReturnOrderStatusClient } from "./ReturnOrderStatusClient";

const copy = getTestTranslations("checkout").returnPage;

describe("ReturnOrderStatusClient", () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    mock.restore();
  });

  it("clears only the unchanged bag associated with a confirmed payment", async () => {
    const store = createStore();
    const item = {
      id: cartVariantId({ productSlug: "top", fit: "male", color: "Gray", size: "M" }),
      productSlug: "top",
      name: "Top",
      image: "/top.png",
      price: 45,
      quantity: 1,
      size: "M",
      color: "Gray",
      fit: "male" as const,
    };
    store.set(cartItemsAtom, [item]);
    const key = reuseCheckoutAttempt(checkoutCartFingerprint([item], store.get(cartRevisionAtom)));
    bindStoredCheckoutAttempt(key, "cs_test_paid");
    render(
      <Provider store={store}>
        <ReturnOrderStatusClient
          sessionId="cs_test_paid"
          initialStatusKey="success"
          initialRefreshError={false}
          returnCopy={copy}
        />
      </Provider>,
    );
    await waitFor(() => expect(store.get(cartItemsAtom)).toHaveLength(0));
    expect(reuseCheckoutAttempt("new bag")).not.toBe(key);
  });

  it("preserves a bag changed after the confirmed payment", async () => {
    const store = createStore();
    const item = {
      id: cartVariantId({ productSlug: "top", fit: "male", color: "Gray", size: "M" }),
      productSlug: "top",
      name: "Top",
      image: "/top.png",
      price: 45,
      quantity: 1,
      size: "M",
      color: "Gray",
      fit: "male" as const,
    };
    store.set(cartItemsAtom, [item]);
    const key = reuseCheckoutAttempt(checkoutCartFingerprint([item], store.get(cartRevisionAtom)));
    bindStoredCheckoutAttempt(key, "cs_test_paid");
    store.set(cartItemsAtom, [{ ...item, quantity: 2 }]);
    render(
      <Provider store={store}>
        <ReturnOrderStatusClient
          sessionId="cs_test_paid"
          initialStatusKey="success"
          initialRefreshError={false}
          returnCopy={copy}
        />
      </Provider>,
    );
    await waitFor(() => expect(reuseCheckoutAttempt("new bag")).not.toBe(key));
    expect(store.get(cartItemsAtom)[0].quantity).toBe(2);
  });

  it("clears a paid bag after a reload and preserves a bag edited back to the same contents", async () => {
    const item = {
      id: cartVariantId({ productSlug: "top", fit: "male", color: "Gray", size: "M" }),
      productSlug: "top",
      name: "Top",
      image: "/top.png",
      price: 45,
      quantity: 1,
      size: "M",
      color: "Gray",
      fit: "male" as const,
    };
    const original = createStore();
    original.set(cartItemsAtom, [item]);
    const key = reuseCheckoutAttempt(
      checkoutCartFingerprint([item], original.get(cartRevisionAtom)),
    );
    bindStoredCheckoutAttempt(key, "cs_test_paid");
    const reloaded = createStore();
    const first = render(
      <Provider store={reloaded}>
        <ReturnOrderStatusClient
          sessionId="cs_test_paid"
          initialStatusKey="success"
          initialRefreshError={false}
          returnCopy={copy}
        />
      </Provider>,
    );
    await waitFor(() => expect(reloaded.get(cartStorageStatusAtom)).toBe("ready"));
    await waitFor(() => expect(reloaded.get(cartItemsAtom)).toHaveLength(0));
    first.unmount();

    original.set(cartItemsAtom, [item]);
    const secondKey = reuseCheckoutAttempt(
      checkoutCartFingerprint([item], original.get(cartRevisionAtom)),
    );
    bindStoredCheckoutAttempt(secondKey, "cs_test_second");
    original.set(cartItemsAtom, [{ ...item, quantity: 2 }]);
    original.set(cartItemsAtom, [item]);
    render(
      <Provider store={original}>
        <ReturnOrderStatusClient
          sessionId="cs_test_second"
          initialStatusKey="success"
          initialRefreshError={false}
          returnCopy={copy}
        />
      </Provider>,
    );
    await waitFor(() => expect(reuseCheckoutAttempt("new bag")).not.toBe(secondKey));
    expect(original.get(cartItemsAtom)).toEqual([item]);
  });

  it("retains the paid attempt and bag when persisting the cleared bag fails", async () => {
    const item = {
      id: cartVariantId({ productSlug: "top", fit: "male", color: "Gray", size: "M" }),
      productSlug: "top",
      name: "Top",
      image: "/top.png",
      price: 45,
      quantity: 1,
      size: "M",
      color: "Gray",
      fit: "male" as const,
    };
    const store = createStore();
    store.set(cartItemsAtom, [item]);
    const key = reuseCheckoutAttempt(checkoutCartFingerprint([item], store.get(cartRevisionAtom)));
    bindStoredCheckoutAttempt(key, "cs_test_paid");
    spyOn(console, "error").mockImplementation(() => {});
    const descriptor = Object.getOwnPropertyDescriptor(window, "sessionStorage");
    const storage = window.sessionStorage;
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      value: {
        getItem: storage.getItem.bind(storage),
        removeItem: storage.removeItem.bind(storage),
        setItem: () => {
          throw new Error("storage unavailable");
        },
      },
    });
    try {
      render(
        <Provider store={store}>
          <ReturnOrderStatusClient
            sessionId="cs_test_paid"
            initialStatusKey="success"
            initialRefreshError={false}
            returnCopy={copy}
          />
        </Provider>,
      );
      await waitFor(() => expect(store.get(cartStorageStatusAtom)).toBe("error"));
      expect(store.get(cartItemsAtom)).toEqual([item]);
      expect(reuseCheckoutAttempt("bag")).toBe(key);
      expect(screen.getByText(/your saved bag is unavailable/i)).toBeTruthy();
    } finally {
      if (descriptor) Object.defineProperty(window, "sessionStorage", descriptor);
    }
  });

  it("shows a server lookup failure while waiting for a refresh", () => {
    spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    render(
      <ReturnOrderStatusClient
        sessionId="cs_test_123"
        initialStatusKey="open"
        initialRefreshError
        returnCopy={copy}
      />,
    );
    expect(screen.getByText(copy.statusRefreshError)).toBeTruthy();
    expect(screen.getByRole("link", { name: "support@coelloone.com" }).getAttribute("href")).toBe(
      "mailto:support@coelloone.com",
    );
    expect(screen.queryByText(copy.success.badge)).toBeNull();
  });

  it("preserves processing status on an HTTP error and recovers when payment is confirmed", async () => {
    spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "unavailable" }), { status: 503 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            order: { status: "complete", paymentStatus: "paid", paymentFailed: false, events: [] },
          }),
          { status: 200 },
        ),
      );

    render(
      <ReturnOrderStatusClient
        sessionId="cs_test_123"
        initialStatusKey="processing"
        initialRefreshError={false}
        returnCopy={copy}
      />,
    );

    await screen.findByText(copy.statusRefreshError);
    expect(screen.getByText(copy.processing.badge)).toBeTruthy();
    expect(screen.queryByText(copy.open.badge)).toBeNull();
    await screen.findByText(copy.success.badge, {}, { timeout: 5000 });
    expect(screen.queryByText(copy.statusRefreshError)).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 2700));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  }, 10000);

  it("does not overlap status requests or update after unmount", async () => {
    let resolveRequest!: (response: Response) => void;
    const fetchMock = spyOn(globalThis, "fetch").mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );

    const { unmount } = render(
      <ReturnOrderStatusClient
        sessionId="cs_test_123"
        initialStatusKey="open"
        initialRefreshError={false}
        returnCopy={copy}
      />,
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 2700));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => {
      resolveRequest(
        new Response(
          JSON.stringify({
            order: { status: "complete", paymentStatus: "paid", paymentFailed: false, events: [] },
          }),
          { status: 200 },
        ),
      );
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  }, 8000);

  it("reports invalid response data without claiming a payment result", async () => {
    spyOn(console, "error").mockImplementation(() => {});
    spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    render(
      <ReturnOrderStatusClient
        sessionId="cs_test_123"
        initialStatusKey="open"
        initialRefreshError={false}
        returnCopy={copy}
      />,
    );
    await screen.findByText(copy.statusRefreshError);
    expect(screen.getByText(copy.open.badge)).toBeTruthy();
    expect(screen.queryByText(copy.success.badge)).toBeNull();
  });

  it("reports an asynchronous failure and keeps checking for a paid outcome", async () => {
    spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            order: {
              status: "complete",
              paymentStatus: "unpaid",
              paymentFailed: true,
              events: [{ type: "checkout.session.async_payment_failed", created: 1700000000 }],
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            order: { status: "complete", paymentStatus: "paid", paymentFailed: true, events: [] },
          }),
          { status: 200 },
        ),
      );
    render(
      <ReturnOrderStatusClient
        sessionId="cs_test_123"
        initialStatusKey="processing"
        initialRefreshError={false}
        returnCopy={copy}
      />,
    );

    await screen.findByText(copy.failed.body);
    expect(screen.getByRole("link", { name: "support@coelloone.com" })).toBeTruthy();
    expect(screen.queryByText("checkout.session.async_payment_failed")).toBeNull();
    await screen.findByText(copy.success.body, {}, { timeout: 5000 });
    expect(screen.queryByText(copy.failed.body)).toBeNull();
  }, 8000);
});
