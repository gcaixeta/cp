"use client";

import { useCallback } from "react";
import Link from "next/link";
import type { PortalSummary, PortalTotal } from "@/lib/api";
import { formatDisplayCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { addMonths, isOpen, monthName, plural } from "./format";
import { Empty, LoadState } from "./load-state";
import { OpenPayment } from "./open-payment";
import { usePortal, usePortalData } from "./portal-context";
import { PortalMain, SectionTitle } from "./portal-shell";

export function HomeView() {
  const { summary } = usePortal();
  return (
    <PortalMain plain>
      <h1 className="sr-only">Início</h1>
      {summary.data ? <Statement summary={summary.data} /> : <LoadState of={summary} />}
    </PortalMain>
  );
}

function Statement({ summary }: { summary: PortalSummary }) {
  const { api } = usePortal();
  // The server says which month is the current one
  const month = `${summary.year}-${String(summary.month).padStart(2, "0")}`;
  const nextMonth = addMonths(month, 1);
  const payments = usePortalData(useCallback(() => api.payments(month, "DUE"), [api, month]));
  const open = payments.data?.filter(isOpen);

  const { received, receivable, overdue } = summary;
  const expected = received.value + receivable.value;
  const progress = expected > 0 ? Math.round((received.value / expected) * 100) : 0;

  return (
    <div className="grid items-start gap-8 md:grid-cols-2">
      <section aria-label={`Resumo de ${monthName(month)}`} className="grid">
        <p>
          <span className="text-[17px] font-semibold text-muted-foreground">Recebido em {monthName(month)}</span>
          <strong className="block text-[clamp(32px,11vw,42px)] leading-[1.1] font-bold tracking-[-0.04em] md:text-[46px]">
            {formatDisplayCurrency(received.value)}
          </strong>
          <small className="text-sm text-muted-foreground">
            {plural(received.count, "pagamento", "pagamentos")}
          </small>
        </p>
        <div aria-hidden className="mt-[18px] mb-2.5 h-3.5 overflow-hidden rounded-full bg-gold">
          {progress > 0 && (
            <div
              className={cn("h-full bg-primary", progress < 100 && "border-r-[3px] border-white")}
              style={{ width: `${progress}%` }}
            />
          )}
        </div>
        <Receivable
          month={month}
          total={receivable}
          detail={plural(receivable.count, "parcela em aberto", "parcelas em aberto")}
          late={overdue}
        />
        <Receivable
          month={nextMonth}
          total={summary.nextMonth}
          detail={plural(summary.nextMonth.count, "parcela", "parcelas")}
        />
      </section>
      <section>
        <SectionTitle>Em aberto em {monthName(month)}</SectionTitle>
        {!open ? (
          <LoadState of={payments} />
        ) : open.length > 0 ? (
          open.map((payment) => <OpenPayment key={payment.id} payment={payment} />)
        ) : (
          <Empty>Nada em aberto neste mês.</Empty>
        )}
      </section>
    </div>
  );
}

function Receivable({ month, total, detail, late }: {
  month: string;
  total: PortalTotal;
  detail: string;
  late?: PortalTotal;
}) {
  const { basePath } = usePortal();
  return (
    <Link
      href={`${basePath}/cobrancas?mes=${month}`}
      className="group flex items-center justify-between gap-3 py-3.5 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring [&+a]:border-t"
    >
      <span>
        A receber em {monthName(month)}
        <small className="block text-sm font-medium text-muted-foreground">{detail}</small>
        {late && late.count > 0 && (
          <span className="block text-sm font-bold text-destructive">
            {formatDisplayCurrency(late.value)} em atraso
          </span>
        )}
      </span>
      <b className="text-[22px] font-bold tracking-[-0.02em] whitespace-nowrap group-hover:underline">
        {formatDisplayCurrency(total.value)}
      </b>
    </Link>
  );
}
