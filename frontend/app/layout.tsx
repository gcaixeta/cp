import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";

import { AuthLayoutWrapper } from "@/components/auth-layout-wrapper";
import { ClientErrorListener } from "@/components/client-error-listener";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CP - Assessoria e Cobrança",
  description: "Carolina Peres Assessoria e Cobrança",
  other: { google: "notranslate" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Browser translation rewrites text nodes that React controls and crashes the page
    <html lang="pt-BR" translate="no">
      <body
        className={cn(
          "min-h-screen bg-background font-sans antialiased",
          geistSans.className
        )}>
        <ClientErrorListener />
        <AuthLayoutWrapper>{children}</AuthLayoutWrapper>
      </body>
    </html>
  );
}
