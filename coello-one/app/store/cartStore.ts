import { atom } from "jotai";
import { MAX_CART_ITEM_QUANTITY } from "@config/cart";
import { FREE_SHIPPING_ABOVE_PENCE, UK_SHIPPING_PENCE } from "@config/shipping";

export type CartFit = "male" | "female" | "unisex";

export interface CartItem {
  id: string;
  productSlug: string;
  name: string;
  image: string;
  price: number;
  quantity: number;
  size: string;
  color: string;
  fit: CartFit;
}

export type CartItemInput = Omit<CartItem, "id" | "quantity"> & { quantity?: number };

export function cartVariantId(item: Pick<CartItem, "productSlug" | "fit" | "color" | "size">) {
  return JSON.stringify([item.productSlug, item.fit, item.color, item.size]);
}

const initialCartItems: CartItem[] = [];

export const cartItemsAtom = atom<CartItem[]>(initialCartItems);

export const cartCountAtom = atom((get) =>
  get(cartItemsAtom).reduce((count, item) => count + item.quantity, 0),
);

export const cartSubtotalAtom = atom((get) =>
  get(cartItemsAtom).reduce((subtotal, item) => subtotal + item.price * item.quantity, 0),
);

export const FLAT_SHIPPING_RATE = UK_SHIPPING_PENCE / 100;
export const FREE_SHIPPING_THRESHOLD = FREE_SHIPPING_ABOVE_PENCE / 100;

export const cartShippingAtom = atom((get) => {
  const subtotal = get(cartSubtotalAtom);

  if (subtotal === 0) {
    return 0;
  }

  return Math.round(subtotal * 100) > FREE_SHIPPING_THRESHOLD * 100 ? 0 : FLAT_SHIPPING_RATE;
});

export const cartTotalAtom = atom((get) => get(cartSubtotalAtom) + get(cartShippingAtom));

export const addCartItemAtom = atom(null, (get, set, item: CartItemInput) => {
  const quantity = item.quantity ?? 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_CART_ITEM_QUANTITY) {
    throw new RangeError("Invalid cart item quantity.");
  }
  const items = get(cartItemsAtom);
  const id = cartVariantId(item);
  const existingIndex = items.findIndex((current) => current.id === id);

  if (existingIndex !== -1) {
    if (items[existingIndex].quantity + quantity > MAX_CART_ITEM_QUANTITY) {
      return false;
    }
    const updated = items.map((current, index) =>
      index === existingIndex ? { ...current, quantity: current.quantity + quantity } : current,
    );

    set(cartItemsAtom, updated);
    return true;
  }

  set(cartItemsAtom, [
    ...items,
    {
      ...item,
      id,
      quantity,
    },
  ]);
  return true;
});

export const incrementCartAtom = atom(null, (get, set, item: CartItemInput) =>
  set(addCartItemAtom, item),
);

export const updateCartItemQuantityAtom = atom(
  null,
  (get, set, { id, quantity }: { id: string; quantity: number }) => {
    if (quantity <= 0 || Number.isNaN(quantity)) {
      set(removeCartItemAtom, id);
      return;
    }
    if (!Number.isInteger(quantity) || quantity > MAX_CART_ITEM_QUANTITY) {
      throw new RangeError("Invalid cart item quantity.");
    }

    const items = get(cartItemsAtom).map((current) =>
      current.id === id ? { ...current, quantity } : current,
    );

    set(cartItemsAtom, items);
  },
);

export const removeCartItemAtom = atom(null, (get, set, id: string) => {
  const filtered = get(cartItemsAtom).filter((item) => item.id !== id);
  set(cartItemsAtom, filtered);
});

export const clearCartAtom = atom(null, (_, set) => {
  set(cartItemsAtom, []);
});
