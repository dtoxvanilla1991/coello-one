import { afterEach, describe, expect, it, mock, vi } from "bun:test";
import { NextRequest } from "next/server";

const lookup = vi.fn();
mock.module("@services/inventoryAvailability", () => ({
  getInventoryAvailability: lookup,
}));

const { GET } = await import("./route");
const validUrl =
  "http://localhost:3000/api/inventory/availability?product=classic&fit=male&color=Stone%20Gray&size=M";

describe("GET /api/inventory/availability", () => {
  afterEach(() => lookup.mockReset());

  it("returns uncached availability for the selected variant", async () => {
    lookup.mockResolvedValue("in_stock");
    const response = await GET(new NextRequest(validUrl));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ availability: "in_stock" });
    expect(lookup).toHaveBeenCalledWith({
      product: "classic",
      fit: "male",
      color: "Stone Gray",
      size: "M",
    });
  });

  it("rejects malformed or repeated variant fields before querying", async () => {
    for (const url of [
      validUrl.replace("fit=male", "fit=invalid"),
      validUrl.replace("size=M", "size="),
      `${validUrl}&size=L`,
    ]) {
      const response = await GET(new NextRequest(url));
      expect(response.status).toBe(400);
      expect(lookup).not.toHaveBeenCalled();
    }
  });

  it("returns a retryable error when the database lookup fails", async () => {
    lookup.mockRejectedValue(new Error("database unavailable"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await GET(new NextRequest(validUrl));
      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});
