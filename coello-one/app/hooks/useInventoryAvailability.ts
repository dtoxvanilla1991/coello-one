"use client";

import { useEffect, useState } from "react";
import type { InventoryAvailability, InventoryVariant } from "@services/inventoryAvailability";

export function useInventoryAvailability({
  product,
  fit,
  color,
  size,
}: InventoryVariant): InventoryAvailability {
  const key = JSON.stringify([product, fit, color, size]);
  const [result, setResult] = useState<{ key: string; availability: InventoryAvailability }>({
    key,
    availability: "unknown",
  });
  if (result.key !== key) {
    setResult({ key, availability: "unknown" });
  }

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ product, fit, color, size });

    async function loadAvailability() {
      try {
        const response = await fetch(`/api/inventory/availability?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Availability request failed (${response.status}).`);
        const payload: unknown = await response.json();
        if (
          !payload ||
          typeof payload !== "object" ||
          !("availability" in payload) ||
          (payload.availability !== "in_stock" &&
            payload.availability !== "unavailable" &&
            payload.availability !== "unknown")
        ) {
          throw new Error("Availability response is invalid.");
        }
        if (!controller.signal.aborted) {
          setResult({ key, availability: payload.availability });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Inventory availability could not be loaded", error);
          setResult({ key, availability: "unknown" });
        }
      }
    }

    void loadAvailability();
    return () => controller.abort();
  }, [product, fit, color, size, key]);

  return result.key === key ? result.availability : "unknown";
}
