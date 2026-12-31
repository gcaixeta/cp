"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleDollarSign, House, LogOut, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";
import type { PortalApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import { PortalContext, usePortalData } from "./portal-context";

const TABS = [
  { path: "", label: "Início", icon: House },
  { path: "/cobrancas", label: "Cobranças", icon: CircleDollarSign },
  { path: "/contatos", label: "Contatos", icon: MessageCircle },
];

interface PortalShellProps {
  api: PortalApi;
  basePath: string;
  onLogout?: () => void;
  children: React.ReactNode;
}

/** Header, navigation and data source of the client area. `api` must be stable between renders. */
export function PortalShell({ api, basePath, onLogout, children }: PortalShellProps) {
  const pathname = usePathname();
  const { data, error, reload } = usePortalData(useCallback(() => api.summary(), [api]));
  const context = useMemo(
    () => ({ api, basePath, summary: { data, error, reload } }),
    // reload only calls state setters, so an older one works the same
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api, basePath, data, error]
  );

  const current = pathname.slice(basePath.length);
  // A payer's page is reached from the collections
  const activeTab = current.startsWith("/pagador/") ? "/cobrancas" : current;

  return (
    <PortalContext.Provider value={context}>
      <div className="min-h-screen bg-background pb-[calc(70px+env(safe-area-inset-bottom))] text-base md:pb-0">
        <header className="bg-primary text-primary-foreground">
          <div className="mx-auto flex max-w-[1080px] items-center gap-4 px-5 py-3.5">
            <Logo className="size-11" />
            <strong className="min-w-0 flex-1 text-[17px] leading-tight font-bold break-words">
              {data?.clientName}
            </strong>
            <nav
              aria-label="Área do cliente"
              className="fixed inset-x-0 bottom-0 z-20 flex justify-around bg-card p-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] text-foreground shadow-[0_-1px_0_var(--input)] md:static md:gap-1 md:bg-transparent md:p-0 md:text-inherit md:shadow-none"
            >
              {TABS.map(({ path, label, icon: Icon }) => (
                <Link
                  key={path}
                  href={`${basePath}${path}`}
                  aria-current={activeTab === path ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[14px] px-3.5 py-1.5 text-[13px] font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring md:flex-row md:gap-2 md:rounded-full md:text-base",
                    activeTab === path ? "bg-gold text-gold-foreground" : "md:hover:bg-white/10"
                  )}
                >
                  <Icon aria-hidden className="size-5" />
                  {label}
                </Link>
              ))}
            </nav>
            {onLogout && (
              <Button
                variant="ghost"
                className="size-11 rounded-full hover:bg-white/10 hover:text-inherit"
                aria-label="Sair"
                title="Sair"
                onClick={onLogout}
              >
                <LogOut aria-hidden className="size-5" />
              </Button>
            )}
          </div>
        </header>
        {children}
      </div>
    </PortalContext.Provider>
  );
}

/** Content area of a screen. `plain` is the white page used by the statement-like screens. */
export function PortalMain({ plain, children }: { plain?: boolean; children: React.ReactNode }) {
  return (
    <main className={cn("min-h-[calc(100vh-72px)]", plain && "bg-card")}>
      <div className="mx-auto flex max-w-[1080px] flex-col gap-5 px-4 pt-[18px] pb-10 md:px-5 md:pt-5 md:pb-15">
        {children}
      </div>
    </main>
  );
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] break-words md:text-[34px]">{children}</h1>;
}

/** Section heading with an optional total on the right */
export function SectionTitle({ total, children }: { total?: string; children: React.ReactNode }) {
  return (
    <h2 className="mb-3 flex flex-wrap justify-between gap-x-3 text-xl leading-tight font-bold">
      <span>{children}</span>
      {total && <span>{total}</span>}
    </h2>
  );
}
