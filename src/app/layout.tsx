import type { Metadata } from "next";
import { Suspense } from 'react';
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import PublicHeaderGate from "@/components/PublicHeaderGate";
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
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <Suspense fallback={null}>
            <PublicHeaderGate />
          </Suspense>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}