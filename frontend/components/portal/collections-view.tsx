"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PortalPayment } from "@/lib/api";
import { formatDisplayCurrency } from "@/lib/format";
import { addMonths, currentMonth, dayMonth, installmentLabel, isDueToday, isOpen, monthName } from "./format";
import { Empty, LoadState } from "./load-state";
import { OpenPayment } from "./open-payment";
import { usePortal, usePortalData } from "./portal-context";
import { PageTitle, PortalMain, SectionTitle } from "./portal-shell";
import { StatusTag } from "./status-tag";

const simplify = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const sumValues = (payments: PortalPayment[]) =>
  formatDisplayCurrency(payments.reduce((sum, p) => sum + (p.currentValue ?? 0), 0));

/** Late, due today and then the others, each by due date */
const urgency = (p: PortalPayment) => (p.status === "OVERDUE" ? 0 : isDueToday(p) ? 1 : 2);

/** Reads the month from `?mes=AAAA-MM`: render it inside a Suspense boundary. */
export function CollectionsView() {
  const { api, basePath } = usePortal();
  const router = useRouter();
  const requested = useSearchParams().get("mes") ?? "";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(requested) ? requested : currentMonth();
  const [search, setSearch] = useState("");

  const payments = usePortalData(
    useCallback(async () => {
      const [due, paid] = await Promise.all([api.payments(month, "DUE"), api.payments(month, "PAID")]);
      return { due, paid };
    }, [api, month])
  );

  const goTo = (amount: number) =>
    router.replace(`${basePath}/cobrancas?mes=${addMonths(month, amount)}`, { scroll: false });
  const matches = (p: PortalPayment) => simplify(p.payerName).includes(simplify(search.trim()));

  const open = payments.data?.due
    .filter((p) => isOpen(p) && matches(p))
    .sort((a, b) => urgency(a) - urgency(b) || a.dueDate.localeCompare(b.dueDate));
  const paid = payments.data?.paid
    .filter(matches)
    .sort((a, b) => (b.paymentDate ?? "").localeCompare(a.paymentDate ?? ""));
  const closed = payments.data?.due.filter((p) => p.closedAt && matches(p));

  return (
    <PortalMain plain>
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <PageTitle>Cobranças</PageTitle>
        <div className="inline-flex items-center gap-1">
          <Button variant="ghost" className="size-11 rounded-full" aria-label="Mês anterior" onClick={() => goTo(-1)}>
            <ChevronLeft aria-hidden className="size-5" />
          </Button>
          <strong aria-live="polite" className="min-w-[142px] text-center font-bold">
            <span className="inline-block first-letter:uppercase">{monthName(month)}</span> {month.slice(0, 4)}
          </strong>
          <Button variant="ghost" className="size-11 rounded-full" aria-label="Próximo mês" onClick={() => goTo(1)}>
            <ChevronRight aria-hidden className="size-5" />
          </Button>
        </div>
      </div>
      <div className="relative">
        <Search aria-hidden className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Buscar pagador"
          placeholder="Buscar pagador"
          className="h-[46px] rounded-full border-[1.5px] pl-11 shadow-none md:text-base"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {!open || !paid || !closed ? (
        <LoadState of={payments} />
      ) : (
        <>
          <section>
            <SectionTitle total={sumValues(open)}>Em aberto</SectionTitle>
            {open.length > 0 ? (
              open.map((payment) => <OpenPayment key={payment.id} payment={payment} />)
            ) : (
              <Empty>{search ? "Nenhum pagador encontrado em aberto." : "Nada em aberto neste mês."}</Empty>
            )}
          </section>
          <section>
            <SectionTitle total={sumValues(paid)}>Pagas</SectionTitle>
            {paid.length > 0 ? (
              paid.map((payment) => (
                <PayerLink key={payment.id} payment={payment}>
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#DDF0E6] text-[#175C41]">
                    <Check aria-hidden className="size-4" strokeWidth={3} />
                  </span>
                  <PayerText payment={payment} detail={`pago em ${dayMonth(payment.paymentDate!)}`} />
                  <b className="font-bold whitespace-nowrap">{formatDisplayCurrency(payment.currentValue ?? 0)}</b>
                </PayerLink>
              ))
            ) : (
              <Empty>
                {search ? "Nenhum pagador encontrado entre as pagas." : "Nenhum pagamento neste mês até agora."}
              </Empty>
            )}
          </section>
          {closed.length > 0 && (
            <section>
              <SectionTitle>Renegociadas ou canceladas</SectionTitle>
              {closed.map((payment) => (
                <PayerLink key={payment.id} payment={payment}>
                  <PayerText payment={payment} detail={`vencimento em ${dayMonth(payment.dueDate)}`} />
                  <StatusTag payment={payment} />
                </PayerLink>
              ))}
            </section>
          )}
        </>
      )}
    </PortalMain>
  );
}

function PayerLink({ payment, children }: { payment: PortalPayment; children: React.ReactNode }) {
  const { basePath } = usePortal();
  return (
    <Link
      href={`${basePath}/pagador/${payment.contractId}`}
      className="flex items-center gap-3 border-t py-[11px] outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring"
    >
      {children}
    </Link>
  );
}

function PayerText({ payment, detail }: { payment: PortalPayment; detail: string }) {
  return (
    <span className="min-w-0 flex-1">
      <b className="block font-bold break-words">{payment.payerName}</b>
      <small className="block text-sm text-muted-foreground">
        {installmentLabel(payment)}, {detail}
      </small>
    </span>
  );
}
