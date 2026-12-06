import type { SupportedLocale } from "./config";
import homeEnGb from "./messages/en-GB/home.json" with { type: "json" };
import bagEnGb from "./messages/en-GB/bag.json" with { type: "json" };
import checkoutEnGb from "./messages/en-GB/checkout.json" with { type: "json" };
import helpLandingEnGb from "./messages/en-GB/help-landing.json" with { type: "json" };
import helpFaqEnGb from "./messages/en-GB/help-faq.json" with { type: "json" };
import helpDeliveryEnGb from "./messages/en-GB/help-delivery.json" with { type: "json" };
import helpContactEnGb from "./messages/en-GB/help-contact.json" with { type: "json" };
import helpReturnsEnGb from "./messages/en-GB/help-returns.json" with { type: "json" };
import helpOrdersInternationalEnGb from "./messages/en-GB/help-orders-international.json" with { type: "json" };
import helpKpiEnGb from "./messages/en-GB/help-kpi.json" with { type: "json" };
import systemPagesEnGb from "./messages/en-GB/system-pages.json" with { type: "json" };
import accessoriesEnGb from "./messages/en-GB/accessories.json" with { type: "json" };
import welcomeEnGb from "./messages/en-GB/welcome.json" with { type: "json" };
import pagesEnGb from "./messages/en-GB/pages.json" with { type: "json" };
import legalEnGb from "./messages/en-GB/legal.json" with { type: "json" };
import navigationEnGb from "./messages/en-GB/navigation.json" with { type: "json" };
import productEnGb from "./messages/en-GB/product.json" with { type: "json" };
import homeEsEs from "./messages/es-ES/home.json" with { type: "json" };
import bagEsEs from "./messages/es-ES/bag.json" with { type: "json" };
import checkoutEsEs from "./messages/es-ES/checkout.json" with { type: "json" };
import helpLandingEsEs from "./messages/es-ES/help-landing.json" with { type: "json" };
import helpFaqEsEs from "./messages/es-ES/help-faq.json" with { type: "json" };
import helpDeliveryEsEs from "./messages/es-ES/help-delivery.json" with { type: "json" };
import helpContactEsEs from "./messages/es-ES/help-contact.json" with { type: "json" };
import helpReturnsEsEs from "./messages/es-ES/help-returns.json" with { type: "json" };
import helpOrdersInternationalEsEs from "./messages/es-ES/help-orders-international.json" with { type: "json" };
import helpKpiEsEs from "./messages/es-ES/help-kpi.json" with { type: "json" };
import systemPagesEsEs from "./messages/es-ES/system-pages.json" with { type: "json" };
import accessoriesEsEs from "./messages/es-ES/accessories.json" with { type: "json" };
import welcomeEsEs from "./messages/es-ES/welcome.json" with { type: "json" };
import pagesEsEs from "./messages/es-ES/pages.json" with { type: "json" };
import legalEsEs from "./messages/es-ES/legal.json" with { type: "json" };
import navigationEsEs from "./messages/es-ES/navigation.json" with { type: "json" };
import productEsEs from "./messages/es-ES/product.json" with { type: "json" };
import { DEFAULT_LOCALE, normalizeLocale } from "./config";
import { guardMissingKeys } from "./guardMissingKeys";

const translations = {
  "en-GB": {
    home: homeEnGb,
    bag: bagEnGb,
    checkout: checkoutEnGb,
    helpLanding: helpLandingEnGb,
    helpFaq: helpFaqEnGb,
    helpDelivery: helpDeliveryEnGb,
    helpContact: helpContactEnGb,
    helpReturns: helpReturnsEnGb,
    helpOrdersInternational: helpOrdersInternationalEnGb,
    helpKpi: helpKpiEnGb,
    systemPages: systemPagesEnGb,
    accessories: accessoriesEnGb,
    welcome: welcomeEnGb,
    pages: pagesEnGb,
    legal: legalEnGb,
    navigation: navigationEnGb,
    product: productEnGb,
  },
  "es-ES": {
    home: homeEsEs,
    bag: bagEsEs,
    checkout: checkoutEsEs,
    helpLanding: helpLandingEsEs,
    helpFaq: helpFaqEsEs,
    helpDelivery: helpDeliveryEsEs,
    helpContact: helpContactEsEs,
    helpReturns: helpReturnsEsEs,
    helpOrdersInternational: helpOrdersInternationalEsEs,
    helpKpi: helpKpiEsEs,
    systemPages: systemPagesEsEs,
    accessories: accessoriesEsEs,
    welcome: welcomeEsEs,
    pages: pagesEsEs,
    legal: legalEsEs,
    navigation: navigationEsEs,
    product: productEsEs,
  },
} as const;

export type TranslationNamespaces = (typeof translations)[typeof DEFAULT_LOCALE];
export type TranslationNamespace = keyof TranslationNamespaces;

export function getNamespaceCopy<N extends TranslationNamespace>(
  locale: string | undefined,
  namespace: N,
): TranslationNamespaces[N] {
  const normalized = normalizeLocale(locale);
  return guardMissingKeys(translations[normalized][namespace], namespace);
}

export function getLocaleDictionary(locale: SupportedLocale) {
  return translations[locale];
}

export function getAllDictionaries() {
  return translations;
}
