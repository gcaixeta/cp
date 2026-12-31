"use client"

import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { recalculateOverdueInterest } from "@/lib/api"
import { plural } from "@/lib/payments"

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const recalculate = async () => {
    const { paymentsMarkedOverdue, paymentsRecalculated } = await recalculateOverdueInterest()
    toast(
      `${plural(paymentsRecalculated, "valor recalculado", "valores recalculados")}, ` +
      `${plural(paymentsMarkedOverdue, "parcela nova em atraso", "parcelas novas em atraso")}`
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Configurações</DialogTitle>
          <DialogDescription className="sr-only">Ações sobre os dados do sistema</DialogDescription>
        </DialogHeader>
        <section className="space-y-3 rounded-lg bg-muted p-4">
          <h3 className="font-bold">Multa e juros das parcelas atrasadas</h3>
          <p className="text-muted-foreground">O sistema recalcula sozinho todos os dias. Use só se algum valor parecer desatualizado.</p>
          <ConfirmDialog
            trigger={<Button variant="outline">Recalcular agora</Button>}
            title="Recalcular multa e juros?"
            description="Marca como atrasadas as parcelas que já venceram e atualiza o valor de todas, igual ao cálculo diário."
            confirmLabel="Recalcular"
            onConfirm={recalculate}
          />
        </section>
      </DialogContent>
    </Dialog>
  )
}
