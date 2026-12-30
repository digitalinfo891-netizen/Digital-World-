
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import PublicHeaderGate from "@/components/PublicHeaderGate";
import FloatingWhatsApp from "@/components/FloatingWhatsApp";
import { getAuthenticatedUser } from "@/lib/auth";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Digital World | Learn Skill and Earn with Digital Knowledge",
    template: "%s | Digital World",
  },
  description:
    "Learn digital skills, build practical knowledge, and explore earning opportunities with Digital World.",
  applicationName: "Digital World",
  keywords: [
    "Digital World",
    "digital learning India",
    "digital skills",
    "online learning",
    "AI and technology skills",
    "digital learning platform",
  ],
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Digital World",
  },
};

export const viewport: Viewport = {
  themeColor: "#A52CCB",
  width: "device-width",
  initialScale: 1,
};

export const instant = false;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, messages, user] = await Promise.all([getLocale(), getMessages(), getAuthenticatedUser()]);

  return (
    <html
      lang={locale}
      dir={locale === "ar" || locale === "ur" ? "rtl" : "ltr"}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <NextIntlClientProvider messages={messages}>
            <Suspense fallback={null}>
              <PublicHeaderGate />
            </Suspense>
            <FloatingWhatsApp isAuthenticated={!!user} registerHref={`/${locale}/register`} />
            {children}
          </NextIntlClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
