import { getRequestLocale } from "@/localization/getRequestLocale";
import { getLocaleDictionary } from "@/localization/dictionary";
import { addLocaleToPathname } from "@config/i18n";
import { buildLocaleRoute } from "@config/routes";
import { getCheckoutOrderSnapshot } from "../api/stripe/webhook/persistStripeEvent";
import { ReturnPageContent } from "./ReturnPageContent";
import { getOrderDisplayState, type OrderDisplayState } from "./getCheckoutReturnState";

type ReturnPageProps = {
  searchParams: Promise<{
    session_id?: string | string[];
  }>;
};

export default async function ReturnPage({ searchParams }: ReturnPageProps) {
  const locale = await getRequestLocale();
  const checkoutCopy = getLocaleDictionary(locale).checkout;
  const { returnPage } = checkoutCopy;
  const sessionParam = (await searchParams).session_id;
  const sessionId = typeof sessionParam === "string" ? sessionParam : undefined;
  const bagHref = addLocaleToPathname(locale, buildLocaleRoute("bag"));
  const browseHref = addLocaleToPathname(locale, buildLocaleRoute("home"));

  let order: Awaited<ReturnType<typeof getCheckoutOrderSnapshot>> = null;
  let initialRefreshError = false;
  if (sessionId) {
    try {
      order = await getCheckoutOrderSnapshot(sessionId);
    } catch (error) {
      console.error("Unable to load checkout order status", error);
      initialRefreshError = true;
    }
  }

  const initialStatusKey: OrderDisplayState = sessionId ? getOrderDisplayState(order) : "error";

  const amountDisplay = formatAmount(locale, order?.currency, order?.amountTotal);

  return (
    <ReturnPageContent
      returnCopy={returnPage}
      sessionId={sessionId}
      initialStatusKey={initialStatusKey}
      initialRefreshError={initialRefreshError}
      amountDisplay={amountDisplay}
      customerEmail={order?.customerEmail}
      bagHref={bagHref}
      browseHref={browseHref}
    />
  );
}

function formatAmount(locale: string, currency?: string | null, amount?: number | null) {
  if (amount == null || currency == null) {
    return null;
  }

  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
  });

  return formatter.format(amount / 100);
}
