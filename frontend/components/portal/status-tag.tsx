import { Badge } from "@/components/ui/badge";
import type { PortalPayment } from "@/lib/api";
import { cn } from "@/lib/utils";
import { isDueToday } from "./format";

const TAGS: Record<PortalPayment["status"], { label: string; className: string }> = {
  PENDING: { label: "Em aberto", className: "bg-[#E6E8F4] text-[#353C6B]" },
  OVERDUE: { label: "Em atraso", className: "bg-[#A93226] text-white" },
  PAID: { label: "Pago", className: "bg-[#DDF0E6] text-[#175C41]" },
  PAID_LATE: { label: "Pago com atraso", className: "bg-[#E9EAD2] text-[#55550F]" },
  RENEGOTIATED: { label: "Renegociado", className: "bg-[#EADFF3] text-[#5A3479]" },
  CANCELED: { label: "Cancelado", className: "bg-[#ECECEF] text-[#5B5D6B]" },
};

export function StatusTag({ payment }: { payment: PortalPayment }) {
  const { label, className } = isDueToday(payment)
    ? { label: "Vence hoje", className: "bg-gold text-gold-foreground" }
    : TAGS[payment.status];
  return (
    <Badge className={cn("rounded-full px-2.5 py-1.5 text-[13px] leading-none font-bold shadow-none", className)}>
      {label}
    </Badge>
  );
}
