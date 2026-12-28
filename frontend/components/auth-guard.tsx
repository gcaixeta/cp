"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isAuthenticated, logout, refreshAuthToken } from "@/lib/auth";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    // Don't check auth on login page
    if (pathname === "/login") {
      setIsChecking(false);
      return;
    }

    let cancelled = false;

    // Valid session, or expired one that could be renewed
    const checkSession = async () => {
      const ok = isAuthenticated() || (await refreshAuthToken()) !== null;
      if (cancelled) return;
      if (ok) {
        setIsChecking(false);
      } else {
        logout();
      }
    };

    checkSession();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkSession();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [pathname]);

  // Show loading or nothing while checking
  if (isChecking && pathname !== "/login") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  return <>{children}</>;
}
