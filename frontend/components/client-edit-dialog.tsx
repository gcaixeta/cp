"use client"

import { useState } from "react"
import { Loader2, Pencil } from "lucide-react"
import { toast } from "sonner"
import { ClientAccessSection } from "@/components/client-access-section"
import { ClientForm } from "@/components/client-form"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { deleteClient, updateClient, type Client } from "@/lib/api"

export function ClientEditDialog({ client, onSuccess }: { client: Client; onSuccess: () => void }) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const formId = `client-${client.id}`

  const finish = (message: string) => {
    setOpen(false)
    toast(message)
    onSuccess()
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" title="Editar" aria-label={`Editar ${client.name}`}><Pencil /></Button>
      </DialogTrigger>
      <DialogContent className="gap-5 sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Dados do cliente</DialogTitle>
          <DialogDescription className="sr-only">Cadastro e acesso de {client.name}</DialogDescription>
        </DialogHeader>
        <ClientForm
          id={formId}
          client={client}
          onSavingChange={setSaving}
          onSave={async (data) => { await updateClient(client.id, { ...data, clearContractEndDate: !data.contractEndDate }); finish("Cliente atualizado") }}
        />
        <ClientAccessSection client={client} />
        <DialogFooter className="border-t pt-4">
          <ConfirmDialog
            trigger={<Button type="button" variant="ghost" className="text-destructive sm:mr-auto" disabled={saving}>Excluir</Button>}
            title={`Excluir ${client.name}?`}
            description="O cliente e todos os contratos e parcelas dele são apagados, e os boletos em aberto são cancelados no banco. Não dá para desfazer."
            confirmLabel="Excluir cliente"
            destructive
            onConfirm={async () => { await deleteClient(client.id); finish("Cliente excluído") }}
          />
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>Voltar</Button>
          <Button type="submit" form={formId} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
