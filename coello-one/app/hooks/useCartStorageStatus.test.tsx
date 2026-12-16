import { describe, expect, test } from "bun:test";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { createStore, Provider } from "jotai";
import { cartStorageStatusAtom } from "@/store/cartStore";
import { useCartStorageStatus } from "./useCartStorageStatus";

function Status() {
  return <span>{useCartStorageStatus()}</span>;
}

describe("useCartStorageStatus", () => {
  test("hydrates loading markup even when another subtree already restored the cart", async () => {
    const store = createStore();
    const unsubscribe = store.sub(cartStorageStatusAtom, () => {});
    expect(store.get(cartStorageStatusAtom)).toBe("ready");

    const app = (
      <Provider store={store}>
        <Status />
      </Provider>
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(app);
    expect(container.textContent).toBe("loading");

    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, app, {
        onRecoverableError: (error) => errors.push(error),
      });
    });
    expect(errors).toEqual([]);
    expect(container.textContent).toBe("ready");
    await act(async () => root.unmount());
    unsubscribe();
  });
});
