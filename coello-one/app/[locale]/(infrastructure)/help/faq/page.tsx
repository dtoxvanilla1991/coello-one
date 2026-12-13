import type { Metadata } from "next";
import HelpPageShell from "@components/help/HelpPageShell";
import { RequestMetadataMarker } from "@/components/common/RequestMetadataMarker";
import { getNamespaceCopy } from "@/localization/dictionary";
import { getRequestLocale } from "@/localization/getRequestLocale";
import { createLocalePath } from "@/utils/createLocalePath";
import FAQContent from "./FAQContent";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const copy = getNamespaceCopy((await params).locale, "helpFaq");
  return {
    title: copy.metadata.title,
    description: copy.metadata.description,
  };
}

// TEST-WAIVER: Route shell composes localized copy into the tested FAQContent.
export default async function FAQPage() {
  const locale = await getRequestLocale();
  const withLocalePath = createLocalePath(locale);
  const faqCopy = getNamespaceCopy(locale, "helpFaq");

  return (
    <>
      <RequestMetadataMarker />
      <HelpPageShell
        title={faqCopy.title}
        description={faqCopy.description}
        breadcrumb={[
          { title: faqCopy.breadcrumbLabel, href: withLocalePath("help") },
          { title: faqCopy.title },
        ]}
      >
        <FAQContent />
      </HelpPageShell>
    </>
  );
}
