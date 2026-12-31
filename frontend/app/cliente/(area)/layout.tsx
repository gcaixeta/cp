"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { portalApi } from "@/lib/api";
import { CLIENT_LOGIN_PATH, clientLogout, getClientToken } from "@/lib/client-auth";

const noSubscription = () => () => {};

export default function ClientAreaLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // null while rendering on the server, where the session can't be read
  const signedIn = useSyncExternalStore(noSubscription, () => getClientToken() !== null, () => null);

  useEffect(() => {
    if (signedIn === false) router.replace(CLIENT_LOGIN_PATH);
  }, [signedIn, router]);

  if (!signedIn) return null;
  return (
    <PortalShell api={portalApi} basePath="/cliente" onLogout={clientLogout}>
      {children}
    </PortalShell>
  );
}
