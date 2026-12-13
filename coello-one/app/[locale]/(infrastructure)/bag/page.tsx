import type { Metadata } from "next";
import { BagContent } from "@/components/bag/BagContent";
import { RequestMetadataMarker } from "@/components/common/RequestMetadataMarker";
import { getNamespaceCopy } from "@/localization/dictionary";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const { metadata } = getNamespaceCopy(locale, "bag");
  return {
    title: metadata.title,
    description: metadata.description,
  };
}

export default function BagPage() {
  return (
    <>
      <RequestMetadataMarker />
      <BagContent />
    </>
  );
}
