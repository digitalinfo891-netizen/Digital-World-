import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
locales: ["en", "gu", "hi"],
  defaultLocale: "en",
  localePrefix: "always"
});
