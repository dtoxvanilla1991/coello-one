import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getInventoryAvailability } from "@services/inventoryAvailability";

const variantSchema = z.object({
  product: z.string().min(1).max(255),
  fit: z.enum(["male", "female", "unisex"]),
  color: z.string().min(1).max(64),
  size: z.string().min(1).max(64),
});

export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const headers = { "Cache-Control": "no-store" };
  const keys = ["product", "fit", "color", "size"] as const;
  if (keys.some((key) => params.getAll(key).length !== 1)) {
    return NextResponse.json({ error: "Invalid variant." }, { status: 400, headers });
  }

  const result = variantSchema.safeParse(
    Object.fromEntries(keys.map((key) => [key, params.get(key)])),
  );
  if (!result.success) {
    return NextResponse.json({ error: "Invalid variant." }, { status: 400, headers });
  }

  try {
    const availability = await getInventoryAvailability(result.data);
    return NextResponse.json({ availability }, { headers });
  } catch (error) {
    console.error("Inventory availability lookup failed", error);
    return NextResponse.json(
      { error: "Availability is temporarily unavailable." },
      {
        status: 503,
        headers,
      },
    );
  }
}
