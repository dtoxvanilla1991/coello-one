import { atom } from "jotai";
import { z } from "zod";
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

const cartStorageKey = "coello.cart.v1";
const storedItemSchema = z.object({
  id: z.string().min(1),
  productSlug: z.string().min(1),
  name: z.string().min(1),
  image: z.string().min(1),
  price: z.number().finite().nonnegative(),
  quantity: z.number().int().min(1).max(MAX_CART_ITEM_QUANTITY),
  size: z.string().min(1),
  color: z.string().min(1),
  fit: z.enum(["male", "female", "unisex"]),
});
const storedItemsSchema = z.array(storedItemSchema).superRefine((items, context) => {
  const ids = new Set<string>();
  for (const item of items) {
    if (item.id !== cartVariantId(item) || ids.has(item.id)) {
      context.addIssue({ code: "custom", message: "Invalid cart variant identity." });
    }
    ids.add(item.id);
  }
});
const storedCartSchema = z.object({ items: storedItemsSchema, revision: z.uuid() });

type CartState = {
  items: CartItem[];
  revision: string;
  status: "loading" | "ready" | "error";
};

function readStoredCart(): CartState {
  if (typeof window === "undefined") return { items: [], revision: "", status: "loading" };
  try {
    const stored = window.sessionStorage.getItem(cartStorageKey);
    return {
      ...(stored === null
        ? { items: [], revision: crypto.randomUUID() }
        : storedCartSchema.parse(JSON.parse(stored))),
      status: "ready",
    };
  } catch (error) {
    console.error("Unable to restore the saved bag", error);
    return { items: [], revision: "", status: "error" };
  }
}

const cartStateAtom = atom<CartState>({ items: [], revision: "", status: "loading" });
cartStateAtom.onMount = (set) => {
  set((current) => (current.status === "loading" ? readStoredCart() : current));
};

const hydrateCartAtom = atom(null, (get, set) => {
  if (get(cartStateAtom).status === "loading") set(cartStateAtom, readStoredCart());
});

export const cartStorageStatusAtom = atom((get) => get(cartStateAtom).status);
export const cartRevisionAtom = atom((get) => get(cartStateAtom).revision);

export const cartItemsAtom = atom(
  (get) => get(cartStateAtom).items,
  (get, set, items: CartItem[]) => {
    set(hydrateCartAtom);
    const current = get(cartStateAtom);
    if (current.status !== "ready") throw new Error("Saved bag storage is unavailable.");
    const revision = crypto.randomUUID();
    try {
      window.sessionStorage.setItem(cartStorageKey, JSON.stringify({ items, revision }));
    } catch (error) {
      console.error("Unable to save the bag", error);
      set(cartStateAtom, { ...current, status: "error" });
      throw error;
    }
    set(cartStateAtom, { items, revision, status: "ready" });
  },
);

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
  set(hydrateCartAtom);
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

    set(hydrateCartAtom);
    const items = get(cartItemsAtom).map((current) =>
      current.id === id ? { ...current, quantity } : current,
    );

    set(cartItemsAtom, items);
  },
);

export const removeCartItemAtom = atom(null, (get, set, id: string) => {
  set(hydrateCartAtom);
  const filtered = get(cartItemsAtom).filter((item) => item.id !== id);
  set(cartItemsAtom, filtered);
});

export const clearCartAtom = atom(null, (_, set) => {
  set(cartItemsAtom, []);
});
