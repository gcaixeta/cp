import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CP - Área do cliente",
  robots: { index: false },
};

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return children;
}
