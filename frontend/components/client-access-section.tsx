"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { StatusTag, type Tone } from "@/components/payment-status"
import { Button } from "@/components/ui/button"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  createClientAccess, fetchClientAccesses, getServerErrorMessage, renewClientInvite, setClientAccessBlocked,
  type Client, type ClientAccess, type ClientInvite,
} from "@/lib/api"
import { copyText } from "@/lib/clipboard"
import { formatInstant } from "@/lib/dates"
import { useLoad } from "@/lib/use-load"

const STATUS: Record<ClientAccess["status"], { label: string; tone: Tone }> = {
  INVITED: { label: "Convite enviado", tone: "today" },
  ACTIVE: { label: "Ativo", tone: "success" },
  BLOCKED: { label: "Bloqueado", tone: "closed" },
}

const formSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome de quem vai acessar").max(100, "Use no máximo 100 letras"),
})
type FormValues = z.infer<typeof formSchema>

// After the "#", so that the token never reaches a server log
const inviteMessage = (invite: ClientInvite) =>
  `Olá, ${invite.access.name}! Este é o seu acesso à área do cliente da Carolina Peres Assessoria e Cobrança. ` +
  `Abra o link para criar a senha: ${window.location.origin}/cliente/convite#${invite.inviteToken}`

function describeAccess(access: ClientAccess) {
  if (access.status === "BLOCKED") return "Não consegue entrar."
  if (access.status === "ACTIVE") {
    return access.lastLoginAt ? `Entrou pela última vez em ${formatInstant(access.lastLoginAt)}.` : "Ainda não entrou."
  }
  if (!access.inviteExpiresAt) return "Sem link válido. Gere um novo."
  return new Date(access.inviteExpiresAt) < new Date()
    ? "O link venceu. Gere um novo."
    : `Falta criar a senha. O link vale até ${formatInstant(access.inviteExpiresAt)}.`
}

/** Who in the client can enter the client area */
export function ClientAccessSection({ client }: { client: Client }) {
  const { data: accesses, failed, reload } = useLoad(`accesses ${client.id}`, () => fetchClientAccesses(client.id))
  const [invite, setInvite] = useState<ClientInvite | null>(null)
  const [busy, setBusy] = useState(false)
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: { name: "" } })

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
      await reload()
    } catch (error) {
      console.error("Failed to change client access:", error)
      toast.error(getServerErrorMessage(error, "Não deu certo. Tente de novo."))
    } finally {
      setBusy(false)
    }
  }

  const add = (values: FormValues) =>
    run(async () => {
      setInvite(await createClientAccess(client.id, values.name))
      form.reset()
    })

  return (
    <section className="space-y-3 border-t pt-5">
      <h3 className="font-bold">Acesso do cliente</h3>
      {failed && <p className="text-destructive">Não foi possível carregar os acessos.</p>}
      {accesses?.length === 0 && <p className="text-muted-foreground">Ninguém deste cliente entra no sistema ainda.</p>}

      <ul className="space-y-3">
        {accesses?.map((access) => (
          <li key={access.id} className="rounded-lg bg-muted p-4">
            <p className="flex flex-wrap items-center gap-2">
              <b>{access.name}</b>
              <StatusTag tone={STATUS[access.status].tone}>{STATUS[access.status].label}</StatusTag>
            </p>
            {access.email && <p className="text-sm break-all">{access.email}</p>}
            <p className="text-sm text-muted-foreground">{describeAccess(access)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {access.status === "BLOCKED" ? (
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => run(async () => { await setClientAccessBlocked(client.id, access.id, false) })}>
                  Desbloquear
                </Button>
              ) : (
                <>
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => run(async () => setInvite(await renewClientInvite(client.id, access.id)))}>
                    {access.status === "ACTIVE" ? "Link para nova senha" : "Gerar novo link"}
                  </Button>
                  <ConfirmDialog
                    trigger={<Button type="button" variant="ghost" size="sm" disabled={busy}>Bloquear</Button>}
                    title={`Bloquear ${access.name}?`}
                    description="A pessoa sai do sistema na hora e não consegue entrar até você desbloquear."
                    confirmLabel="Bloquear"
                    destructive
                    onConfirm={async () => {
                      await setClientAccessBlocked(client.id, access.id, true)
                      if (invite?.access.id === access.id) setInvite(null)
                      await reload()
                    }}
                  />
                </>
              )}
            </div>
            {invite?.access.id === access.id && (
              <div className="mt-3 rounded-lg border border-input bg-card p-3">
                <p className="text-sm font-semibold">Copie agora e envie pelo WhatsApp. Este link não aparece de novo.</p>
                <p className="my-2 text-sm wrap-anywhere">{inviteMessage(invite)}</p>
                <Button type="button" size="sm" onClick={() => copyText(inviteMessage(invite), "Mensagem copiada")}>Copiar mensagem</Button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(add)} className="flex flex-wrap items-end gap-2">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem className="min-w-52 flex-1">
                <FormLabel>Nome de quem vai acessar</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" variant="outline" disabled={busy}>Gerar convite</Button>
        </form>
      </Form>
    </section>
  )
}
