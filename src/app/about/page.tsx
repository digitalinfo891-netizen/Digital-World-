import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";
import LocalizedAboutPage from "@/components/LocalizedAboutPage";

export const instant = false;

export default function AboutPage() {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <LocalizedAboutPage />
    </NextIntlClientProvider>
  );
}