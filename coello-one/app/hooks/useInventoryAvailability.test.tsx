import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "bun:test";
import { useInventoryAvailability } from "./useInventoryAvailability";

describe("useInventoryAvailability", () => {
  it("ignores a late response for a previously selected variant", async () => {
    let resolveFirst: (response: Response) => void = () => {
      throw new Error("Initial request did not start.");
    };
    const first = new Promise<Response>((resolve) => {
      resolveFirst = resolve;
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockReturnValueOnce(first)
      .mockResolvedValueOnce(Response.json({ availability: "unavailable" }));

    try {
      const { result, rerender } = renderHook(
        ({ size }) =>
          useInventoryAvailability({ product: "classic", fit: "male", color: "Gray", size }),
        { initialProps: { size: "M" } },
      );
      await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
      rerender({ size: "L" });
      await waitFor(() => expect(result.current).toBe("unavailable"));

      await act(async () => resolveFirst(Response.json({ availability: "in_stock" })));
      expect(result.current).toBe("unavailable");
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("reports unknown and logs when availability cannot be loaded", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 503 }));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { result } = renderHook(() =>
        useInventoryAvailability({ product: "classic", fit: "male", color: "Gray", size: "M" }),
      );
      await waitFor(() => expect(log).toHaveBeenCalled());
      expect(result.current).toBe("unknown");
    } finally {
      fetchSpy.mockRestore();
      log.mockRestore();
    }
  });

  it("does not reuse an old result when a shopper returns to a previous size", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ availability: "in_stock" }))
      .mockReturnValue(new Promise(() => {}));
    try {
      const { result, rerender } = renderHook(
        ({ size }) =>
          useInventoryAvailability({ product: "classic", fit: "male", color: "Gray", size }),
        { initialProps: { size: "M" } },
      );
      await waitFor(() => expect(result.current).toBe("in_stock"));
      rerender({ size: "L" });
      expect(result.current).toBe("unknown");
      rerender({ size: "M" });
      expect(result.current).toBe("unknown");
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
