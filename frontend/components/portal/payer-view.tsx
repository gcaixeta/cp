"use client";

import { useCallback } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError, type PortalPayment } from "@/lib/api";
import { formatDisplayCurrency } from "@/lib/format";
import { ContactList, Panel } from "./contact-list";
import { dayMonth, dueText, fullDate, graceDate, installmentLabel, isOpen, isPaid } from "./format";
import { Empty, LoadState } from "./load-state";
import { usePortal, usePortalData } from "./portal-context";
import { PageTitle, PortalMain, SectionTitle } from "./portal-shell";
import { StatusTag } from "./status-tag";

/** Everything about one contract: its installments and contacts */
export function PayerView({ contractId }: { contractId: number }) {
  const { api, basePath } = usePortal();
  const contract = usePortalData(useCallback(() => api.contract(contractId), [api, contractId]));
  const notFound = contract.error instanceof ApiError && [400, 404].includes(contract.error.status);

  return (
    <PortalMain>
      <Button asChild variant="link" className="-ml-1 h-11 gap-1 self-start px-0 text-base font-semibold has-[>svg]:px-0">
        <Link href={`${basePath}/cobrancas`}>
          <ChevronLeft aria-hidden className="size-5" />
          Cobranças
        </Link>
      </Button>
      {notFound ? (
        <Empty>Este contrato não foi encontrado.</Empty>
      ) : !contract.data ? (
        <LoadState of={contract} />
      ) : (
        <>
          <div>
            <PageTitle>{contract.data.payerName ?? contract.data.contractName}</PageTitle>
            <p className="text-muted-foreground">{contract.data.contractName}</p>
          </div>
          <div className="grid items-start gap-5 md:grid-cols-2">
            <Panel>
              <SectionTitle>Parcelas</SectionTitle>
              <ul>
                {[...contract.data.payments].reverse().map((payment) => (
                  <Installment key={payment.id} payment={payment} />
                ))}
              </ul>
            </Panel>
            <Panel>
              <SectionTitle>Contatos</SectionTitle>
              <ContactList contractId={contractId} />
            </Panel>
          </div>
        </>
      )}
    </PortalMain>
  );
}

function Installment({ payment }: { payment: PortalPayment }) {
  const grace = graceDate(payment);
  const text = isPaid(payment)
    ? `pago em ${fullDate(payment.paymentDate!)}`
    : isOpen(payment)
      ? dueText(payment, fullDate)
      : `vencimento em ${fullDate(payment.dueDate)}`;
  return (
    <li className="flex justify-between gap-3.5 border-t py-[13px]">
      <div className="text-sm">
        <b className="block text-base font-bold">{installmentLabel(payment)}</b>
        <p className="text-muted-foreground">{text}</p>
        {grace && <p className="text-muted-foreground">sem multa até {dayMonth(grace)}</p>}
        {payment.agreementDate && (
          <p className="text-muted-foreground">acordo de {fullDate(payment.agreementDate)}</p>
        )}
        {payment.expectedPaymentDate && (
          <p className="font-bold text-[#7A5600]">previsão {dayMonth(payment.expectedPaymentDate)}</p>
        )}
      </div>
      <div className="flex flex-col items-end gap-1.5 whitespace-nowrap">
        <b className="font-bold">{formatDisplayCurrency(payment.currentValue ?? payment.originalValue)}</b>
        <StatusTag payment={payment} />
      </div>
    </li>
  );
}
