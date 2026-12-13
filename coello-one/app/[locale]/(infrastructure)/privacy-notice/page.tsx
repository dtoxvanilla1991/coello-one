import type { Metadata } from "next";
import LegalPageContent from "@/components/pages/LegalPageContent";
import { RequestMetadataMarker } from "@/components/common/RequestMetadataMarker";
import { getLocaleDictionary, getNamespaceCopy } from "@/localization/dictionary";
import { normalizeLocale } from "@/localization/config";
import { getRequestLocale } from "@/localization/getRequestLocale";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { metadata } = getNamespaceCopy((await params).locale, "legal").privacyNotice;
  return {
    title: metadata.title,
    description: metadata.description,
  };
}

export default async function PrivacyNoticePage() {
  const locale = await getRequestLocale();
  const copy = getLocaleDictionary(normalizeLocale(locale)).legal.privacyNotice;
  return (
    <>
      <RequestMetadataMarker />
      <LegalPageContent copy={copy} />
    </>
  );
}
