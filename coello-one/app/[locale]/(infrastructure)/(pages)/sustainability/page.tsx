import type { Metadata } from "next";
import { RequestMetadataMarker } from "@/components/common/RequestMetadataMarker";
import SustainabilityContent from "@/components/pages/SustainabilityContent";
import { getNamespaceCopy } from "@/localization/dictionary";
import { getRequestLocale } from "@/localization/getRequestLocale";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { metadata } = getNamespaceCopy((await params).locale, "pages").sustainability;
  return {
    title: metadata.title,
    description: metadata.description,
  };
}

// TEST-WAIVER: This server component only feeds localized data into covered UI components.
export default async function SustainabilityPage() {
  const locale = await getRequestLocale();
  const pageCopy = getNamespaceCopy(locale, "pages").sustainability;

  return (
    <>
      <RequestMetadataMarker />
      <SustainabilityContent copy={pageCopy} />
    </>
  );
}
