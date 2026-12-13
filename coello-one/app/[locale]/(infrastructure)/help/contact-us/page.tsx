import type { Metadata } from "next";
import HelpPageShell from "@components/help/HelpPageShell";
import { routes } from "@config/routes";
import { getNamespaceCopy } from "@/localization/dictionary";
import { getRequestLocale } from "@/localization/getRequestLocale";
import { createLocalePath } from "@/utils/createLocalePath";
import ContactPageContent from "./ContactPageContent";

export async function generateMetadata(): Promise<Metadata> {
  const copy = getNamespaceCopy(await getRequestLocale(), "helpContact");
  return {
    title: copy.metadata.title,
    description: copy.metadata.description,
  };
}

// TEST-WAIVER: This Next.js route shell only composes a tested child component and localized content.
export default async function ContactPage() {
  const locale = await getRequestLocale();
  const copy = getNamespaceCopy(locale, "helpContact");
  const withLocalePath = createLocalePath(locale);
  const faqHref = withLocalePath(routes.helpFaq);

  return (
    <HelpPageShell
      title={copy.title}
      description={copy.description}
      breadcrumb={[
        { title: copy.breadcrumbLabel, href: withLocalePath(routes.help) },
        { title: copy.title },
      ]}
    >
      <ContactPageContent
        copy={{
          emailTitle: copy.emailTitle,
          emailDescription: copy.emailDescription,
          faqLink: copy.faqLink,
        }}
        faqHref={faqHref}
      />
    </HelpPageShell>
  );
}
