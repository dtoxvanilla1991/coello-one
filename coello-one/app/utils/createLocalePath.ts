import { addLocaleToPathname, type SupportedLocale } from "@config/i18n";

export function createLocalePath(locale: SupportedLocale) {
  return (path: string) => addLocaleToPathname(locale, path);
}
