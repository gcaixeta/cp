import { Badge } from "@/components/ui/badge"
import type { PaymentResponse } from "@/lib/api"
import { getPaymentState, type PaymentState } from "@/lib/payments"
import { cn } from "@/lib/utils"

export type Tone = "neutral" | "today" | "danger" | "success" | "late" | "closed" | "agreement"

const TONES: Record<Tone, string> = {
  neutral: "bg-secondary text-secondary-foreground",
  today: "bg-gold text-gold-foreground",
  danger: "bg-destructive text-white",
  success: "bg-[#DDF0E6] text-[#175C41]",
  late: "bg-[#E9EAD2] text-[#55550F]",
  closed: "bg-[#ECECEF] text-[#5B5D6B]",
  agreement: "bg-[#EADFF3] text-[#5A3479]",
}

const STATES: Record<PaymentState, { label: string; tone: Tone }> = {
  PENDING: { label: "Pendente", tone: "neutral" },
  TODAY: { label: "Vence hoje", tone: "today" },
  OVERDUE: { label: "Atrasado", tone: "danger" },
  PAID: { label: "Pago", tone: "success" },
  PAID_LATE: { label: "Pago com atraso", tone: "late" },
  CANCELED: { label: "Cancelado", tone: "closed" },
  RENEGOTIATED: { label: "Renegociado", tone: "agreement" },
}

export function StatusTag({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <Badge className={cn("rounded-full border-0 px-2.5 py-1 text-[13px] font-bold whitespace-nowrap", TONES[tone], className)}>
      {children}
    </Badge>
  )
}

export function PaymentStatusTag({ payment }: { payment: PaymentResponse }) {
  const { label, tone } = STATES[getPaymentState(payment)]
  return <StatusTag tone={tone}>{label}</StatusTag>
}
