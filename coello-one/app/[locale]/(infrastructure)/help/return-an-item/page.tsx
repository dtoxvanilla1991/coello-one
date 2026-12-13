import type { Metadata } from "next";
import HelpPageShell from "@components/help/HelpPageShell";
import { routes } from "@config/routes";
import { getNamespaceCopy } from "@/localization/dictionary";
import { getRequestLocale } from "@/localization/getRequestLocale";
import { createLocalePath } from "@/utils/createLocalePath";
import ReturnAnItemContent from "./ReturnAnItemContent";

export async function generateMetadata(): Promise<Metadata> {
  const copy = getNamespaceCopy(await getRequestLocale(), "helpReturns");
  return { title: copy.metadata.title, description: copy.metadata.description };
}

// TEST-WAIVER: This Next.js route shell only composes a tested child component and localized content.
export default async function ReturnAnItemPage() {
  const locale = await getRequestLocale();
  const copy = getNamespaceCopy(locale, "helpReturns");
  const withLocalePath = createLocalePath(locale);

  return (
    <HelpPageShell
      title={copy.title}
      description={copy.description}
      breadcrumb={[
        { title: copy.breadcrumbLabel, href: withLocalePath(routes.help) },
        { title: copy.title },
      ]}
    >
      <ReturnAnItemContent
        copy={{
          contactTitle: copy.contactTitle,
          contactDescription: copy.contactDescription,
          emailReminder: copy.emailReminder,
        }}
      />
    </HelpPageShell>
  );
}
