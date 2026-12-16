"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useStore } from "jotai";
import { cartStorageStatusAtom } from "@/store/cartStore";

const serverSnapshot = () => "loading" as const;

export function useCartStorageStatus() {
  const store = useStore();
  const subscribe = useCallback(
    (notify: () => void) => store.sub(cartStorageStatusAtom, notify),
    [store],
  );
  const getSnapshot = useCallback(() => store.get(cartStorageStatusAtom), [store]);
  return useSyncExternalStore(subscribe, getSnapshot, serverSnapshot);
}
