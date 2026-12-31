"use client";

import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { AuthGuard } from "@/components/auth-guard";
import { isClientArea } from "@/lib/client-auth";

export function AuthLayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // The client area has its own session, header and login
  if (isClientArea(pathname)) return <>{children}</>;

  const isLoginPage = pathname === "/login";

  return (
    <AuthGuard>
      {!isLoginPage && <Sidebar />}
      {children}
    </AuthGuard>
  );
}
