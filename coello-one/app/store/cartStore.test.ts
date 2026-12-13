import { describe, expect, it } from "bun:test";
import { createStore } from "jotai";
import {
  addCartItemAtom,
  cartItemsAtom,
  removeCartItemAtom,
  updateCartItemQuantityAtom,
} from "./cartStore";

describe("cart variant identity", () => {
  it("merges the same selection and independently updates similar variant names", () => {
    const store = createStore();
    const base = {
      productSlug: "one-sleeve",
      name: "Test product",
      image: "/test.png",
      price: 20,
      fit: "male" as const,
      color: "black-M",
      size: "L",
    };
    const other = { ...base, color: "black", size: "M-L" };

    store.set(addCartItemAtom, base);
    store.set(addCartItemAtom, base);
    store.set(addCartItemAtom, other);
    const items = store.get(cartItemsAtom);
    expect(items).toHaveLength(2);
    expect(items.map((item) => item.quantity)).toEqual([2, 1]);
    expect(items[0].id).not.toBe(items[1].id);
    expect(items[0].productSlug).toBe("one-sleeve");

    store.set(updateCartItemQuantityAtom, { id: items[0].id, quantity: 3 });
    expect(store.get(cartItemsAtom).map((item) => item.quantity)).toEqual([3, 1]);
    store.set(removeCartItemAtom, items[0].id);
    expect(store.get(cartItemsAtom).map((item) => item.id)).toEqual([items[1].id]);
  });

  it("prevents a variant exceeding the checkout quantity limit", () => {
    const store = createStore();
    const item = {
      productSlug: "one-sleeve",
      name: "Test product",
      image: "/test.png",
      price: 20,
      fit: "male" as const,
      color: "black",
      size: "M",
    };

    expect(store.set(addCartItemAtom, { ...item, quantity: 99 })).toBe(true);
    expect(store.set(addCartItemAtom, item)).toBe(false);
    expect(store.get(cartItemsAtom)[0].quantity).toBe(99);
    expect(() => store.set(addCartItemAtom, { ...item, quantity: 100 })).toThrow(RangeError);
    const id = store.get(cartItemsAtom)[0].id;
    expect(() => store.set(updateCartItemQuantityAtom, { id, quantity: 100 })).toThrow(RangeError);
    expect(store.set(addCartItemAtom, { ...item, size: "L" })).toBe(true);
    store.set(updateCartItemQuantityAtom, { id, quantity: 98 });
    expect(store.set(addCartItemAtom, item)).toBe(true);
    expect(store.get(cartItemsAtom).map((current) => current.quantity)).toEqual([99, 1]);
  });
});
