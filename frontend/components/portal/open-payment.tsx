"use client";

import { useCallback, useId, useState } from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PortalPayment } from "@/lib/api";
import { formatDisplayCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ContactTimeline } from "./contact-timeline";
import { dayMonth, dueText, installmentLabel, plural } from "./format";
import { LoadState } from "./load-state";
import { usePortal, usePortalData } from "./portal-context";
import { StatusTag } from "./status-tag";

const LATEST = 5;

/** An installment not paid yet, with the contacts one tap away */
export function OpenPayment({ payment }: { payment: PortalPayment }) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const contactsLabel = plural(payment.contactCount, "contato", "contatos");

  return (
    <article className="flex flex-col gap-2 border-t py-4">
      <div className="flex justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-bold break-words">{payment.payerName}</h3>
          <p className="text-sm text-muted-foreground">
            {installmentLabel(payment)}, {dueText(payment)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5 whitespace-nowrap">
          <strong className="font-bold">{formatDisplayCurrency(payment.currentValue ?? 0)}</strong>
          <StatusTag payment={payment} />
        </div>
      </div>
      <p
        className={cn(
          "self-start text-sm",
          payment.expectedPaymentDate
            ? "rounded-[10px] bg-[#FCF1D3] px-3 py-2 font-bold text-[#5E4500]"
            : "text-muted-foreground"
        )}
      >
        {payment.expectedPaymentDate
          ? `Previsão de pagamento: ${dayMonth(payment.expectedPaymentDate)}`
          : "Sem previsão de pagamento informada"}
      </p>
      <Button
        variant="link"
        className="h-11 justify-start gap-2 self-start px-0 text-base font-bold has-[>svg]:px-0"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded(!expanded)}
      >
        <MessageCircle aria-hidden className="size-5" />
        {expanded ? "Fechar contatos" : payment.contactCount > 0 ? `Ver ${contactsLabel}` : "Sem contatos ainda"}
      </Button>
      <div id={panelId} hidden={!expanded}>
        {expanded && <Contacts payment={payment} />}
      </div>
    </article>
  );
}

function Contacts({ payment: { contractId } }: { payment: PortalPayment }) {
  const { api, basePath } = usePortal();
  const contacts = usePortalData(useCallback(() => api.contacts({ contractId }), [api, contractId]));

  if (!contacts.data) return <LoadState of={contacts} />;
  const { items, totalElements } = contacts.data;

  return (
    <div className="rounded-2xl bg-muted p-4">
      {items.length === 0 ? (
        <p className="pb-3.5 text-muted-foreground">Nenhum contato foi necessário ainda.</p>
      ) : (
        <ContactTimeline contacts={items.slice(0, LATEST)} />
      )}
      {totalElements > LATEST && (
        <p className="pb-3.5 text-sm text-muted-foreground">
          Estes são os {LATEST} mais recentes, de {totalElements}.
        </p>
      )}
      <Button asChild variant="link" className="h-11 px-0 font-bold">
        <Link href={`${basePath}/pagador/${contractId}`}>
          {totalElements > LATEST ? "Ver todos os contatos e parcelas" : "Ver todas as parcelas"}
        </Link>
      </Button>
    </div>
  );
}
