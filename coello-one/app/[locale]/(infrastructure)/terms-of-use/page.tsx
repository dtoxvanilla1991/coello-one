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
  const { metadata } = getNamespaceCopy((await params).locale, "legal").termsOfUse;
  return {
    title: metadata.title,
    description: metadata.description,
  };
}

export default async function TermsOfUsePage() {
  const locale = await getRequestLocale();
  const copy = getLocaleDictionary(normalizeLocale(locale)).legal.termsOfUse;
  return (
    <>
      <RequestMetadataMarker />
      <LegalPageContent copy={copy} />
    </>
  );
}
