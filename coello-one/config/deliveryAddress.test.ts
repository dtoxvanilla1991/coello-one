import { describe, expect, it } from "bun:test";
import { deliveryAddressSchema } from "./deliveryAddress";

const address = {
  name: "Test Customer",
  line1: "1 Test Street",
  city: "London",
  postcode: "sw1a1aa",
  country: "GB",
};

describe("delivery address", () => {
  it("normalizes UK and Northern Ireland postcodes", () => {
    expect(deliveryAddressSchema.parse(address).postcode).toBe("SW1A 1AA");
    expect(deliveryAddressSchema.parse({ ...address, postcode: "bt1 5gs" }).postcode).toBe(
      "BT1 5GS",
    );
    expect(deliveryAddressSchema.parse({ ...address, postcode: "ZE1 0AA" }).postcode).toBe(
      "ZE1 0AA",
    );
  });

  it("rejects Crown Dependencies, overseas and malformed destinations", () => {
    for (const postcode of ["JE2 3AA", "GY1 1AA", "IM1 1AA", "BF1 0AA", "ZZ1 1ZZ", "SW1A"]) {
      expect(deliveryAddressSchema.safeParse({ ...address, postcode }).success).toBe(false);
    }
    expect(deliveryAddressSchema.safeParse({ ...address, country: "FR" }).success).toBe(false);
    expect(deliveryAddressSchema.safeParse({ ...address, line1: "   " }).success).toBe(false);
    expect(deliveryAddressSchema.safeParse({ ...address, city: "London\nParis" }).success).toBe(
      false,
    );
  });
});
