import type { Metadata } from "next";
import HelpPageShell from "@components/help/HelpPageShell";
import { getNamespaceCopy } from "@/localization/dictionary";
import { getRequestLocale } from "@/localization/getRequestLocale";
import { createLocalePath } from "@/utils/createLocalePath";
import ReturnsPolicyContent from "./ReturnsPolicyContent";

export async function generateMetadata(): Promise<Metadata> {
  const copy = getNamespaceCopy(await getRequestLocale(), "helpReturns").policy;
  return { title: copy.metadata.title, description: copy.metadata.description };
}

// TEST-WAIVER: Route shell stitches together static policy content; deeper behavior lives in dedicated forms.
export default async function ReturnsPolicyPage() {
  const locale = await getRequestLocale();
  const copy = getNamespaceCopy(locale, "helpReturns");
  const withLocalePath = createLocalePath(locale);

  return (
    <HelpPageShell
      title={copy.policy.title}
      description={copy.policy.description}
      breadcrumb={[
        { title: copy.breadcrumbLabel, href: withLocalePath("help") },
        { title: copy.policy.title },
      ]}
    >
      <ReturnsPolicyContent />
    </HelpPageShell>
  );
}
