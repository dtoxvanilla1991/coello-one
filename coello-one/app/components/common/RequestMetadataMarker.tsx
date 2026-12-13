import { connection } from "next/server";
import { Suspense } from "react";

// Locale-dependent metadata needs a request-time marker for Next.js partial prerendering.
async function RequestMarker() {
  await connection();
  return null;
}

export function RequestMetadataMarker() {
  return (
    <Suspense fallback={null}>
      <RequestMarker />
    </Suspense>
  );
}
