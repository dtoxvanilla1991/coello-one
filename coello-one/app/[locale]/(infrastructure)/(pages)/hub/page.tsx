import type { Metadata } from "next";
import { RequestMetadataMarker } from "@/components/common/RequestMetadataMarker";
import EducationHubContent from "@/components/pages/EducationHubContent";
import { getNamespaceCopy } from "@/localization/dictionary";
import { getRequestLocale } from "@/localization/getRequestLocale";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { metadata } = getNamespaceCopy((await params).locale, "pages").educationHub;
  return {
    title: metadata.title,
    description: metadata.description,
  };
}

// TEST-WAIVER: Composition of localized copy into previously tested UI primitives.
export default async function EducationHubPage() {
  const locale = await getRequestLocale();
  const pageCopy = getNamespaceCopy(locale, "pages").educationHub;

  return (
    <>
      <RequestMetadataMarker />
      <EducationHubContent copy={pageCopy} />
    </>
  );
}
