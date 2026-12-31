import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";

import { AuthLayoutWrapper } from "@/components/auth-layout-wrapper";
import { Toaster } from "@/components/ui/sonner";
import { ClientErrorListener } from "@/components/client-error-listener";

const montserrat = Montserrat({
  variable: "--font-montserrat",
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
    <html lang="pt-BR" translate="no" className={montserrat.variable}>
      <body
        className="min-h-screen bg-background font-sans antialiased">
        <ClientErrorListener />
        <AuthLayoutWrapper>{children}</AuthLayoutWrapper>
        <Toaster />
      </body>
    </html>
  );
}
