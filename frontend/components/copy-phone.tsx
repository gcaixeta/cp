"use client"

import { MessageCircle } from "lucide-react"
import { copyText } from "@/lib/clipboard"
import { formatDisplayPhone } from "@/lib/format"

export function CopyPhone({ phone, name }: { phone: string | null; name: string }) {
  if (!phone) return <span className="text-sm text-muted-foreground">Sem telefone</span>
  const formatted = formatDisplayPhone(phone)
  return (
    <button
      type="button"
      aria-label={`Copiar telefone de ${name}, ${formatted}`}
      onClick={() => copyText(formatted, `Telefone de ${name} copiado: ${formatted}`)}
      className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-sm font-semibold whitespace-nowrap hover:bg-muted"
    >
      <MessageCircle className="size-[18px] text-primary" aria-hidden />
      {formatted}
    </button>
  )
}
