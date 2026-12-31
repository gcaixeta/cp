"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { ClientForm } from "@/components/client-form"
import { Page, PageHeader } from "@/components/page"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/api"

export default function NewClientPage() {
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  return (
    <Page className="max-w-[760px]">
      <PageHeader title="Novo cliente" back={{ href: "/clients", label: "Clientes" }} />
      <div className="flex flex-col gap-6 rounded-3xl bg-card p-5 sm:p-6">
        <ClientForm
          id="new-client"
          onSavingChange={setSaving}
          onSave={async (data) => { await createClient(data); toast("Cliente cadastrado"); router.push("/clients") }}
        />
        <div className="flex justify-end gap-2">
          <Button asChild variant="outline"><Link href="/clients">Voltar</Link></Button>
          <Button type="submit" form="new-client" disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            Cadastrar cliente
          </Button>
        </div>
      </div>
    </Page>
  )
}
