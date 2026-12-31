"use client"

import { useMemo, type ReactNode } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { PortalShell } from "@/components/portal/portal-shell"
import { createPreviewApi } from "@/lib/api"

/** The client area exactly as the client sees it, opened from the CP's session */
export default function ClientPreviewLayout({ children }: { children: ReactNode }) {
  const clientId = Number(useParams<{ id: string }>().id)
  const api = useMemo(() => createPreviewApi(clientId), [clientId])

  return (
    <>
      <p className="flex flex-wrap items-center justify-center gap-x-4 bg-gold px-4 py-1 text-sm font-semibold text-gold-foreground">
        Você está vendo a área como o cliente vê.
        <Link href="/clients" className="inline-flex min-h-10 items-center font-bold underline underline-offset-4">Voltar ao sistema</Link>
      </p>
      <PortalShell api={api} basePath={`/clients/${clientId}/preview`}>{children}</PortalShell>
    </>
  )
}
