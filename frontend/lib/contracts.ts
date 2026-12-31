import type { Tone } from "@/components/payment-status"
import type { PaymentGroupListItem } from "@/lib/api"
import { plural } from "@/lib/payments"

export function getContractStatus(contract: PaymentGroupListItem): { label: string; tone: Tone } {
  const { canceled, overdueInstallments: late, openInstallments, paidInstallments } = contract
  if (canceled) return { label: late > 0 ? `Cancelado, ${plural(late, "atrasada", "atrasadas")}` : "Cancelado", tone: "closed" }
  if (late > 0) return { label: plural(late, "parcela atrasada", "parcelas atrasadas"), tone: "danger" }
  if (openInstallments === 0) return { label: "Concluído", tone: "success" }
  return paidInstallments > 0 ? { label: "Em andamento", tone: "neutral" } : { label: "Novo", tone: "today" }
}
