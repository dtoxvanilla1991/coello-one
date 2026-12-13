import type { Metadata } from "next";
import { RequestMetadataMarker } from "@/components/common/RequestMetadataMarker";
import DiscountsContent from "@/components/pages/DiscountsContent";
import { getNamespaceCopy } from "@/localization/dictionary";
import { getRequestLocale } from "@/localization/getRequestLocale";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { metadata } = getNamespaceCopy((await params).locale, "pages").discounts;
  return {
    title: metadata.title,
    description: metadata.description,
  };
}

// TEST-WAIVER: Route-level component only passes localized data into tested presentation layers.
export default async function DiscountsPage() {
  const locale = await getRequestLocale();
  const pageCopy = getNamespaceCopy(locale, "pages").discounts;

  return (
    <>
      <RequestMetadataMarker />
      <DiscountsContent copy={pageCopy} />
    </>
  );
}
