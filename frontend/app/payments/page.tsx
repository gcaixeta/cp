"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Plus, X } from "lucide-react"
import { CopyPhone } from "@/components/copy-phone"
import { ClientFilter, FilterChips, MonthNav, SearchInput } from "@/components/filters"
import { LoadError, Page, PageHeader } from "@/components/page"
import { PaymentDetailsSheet } from "@/components/payment-details-sheet"
import { PaymentStatusTag } from "@/components/payment-status"
import { Button } from "@/components/ui/button"
import { fetchClients, fetchGroupedPayments, type PaymentResponse } from "@/lib/api"
import { currentMonth, formatDate, formatDayMonth, formatWeekday, isMonth, monthOf, splitMonth, todayIso } from "@/lib/dates"
import { formatDisplayCurrency } from "@/lib/format"
import { settlePayment } from "@/lib/payment-actions"
import { flattenGroups, getCurrentValue, getDateNotes, getPaymentState, getSurcharge, installmentLabel, isOpen, isPaid, plural } from "@/lib/payments"
import { useLoad } from "@/lib/use-load"
import { cn, normalizeText } from "@/lib/utils"

const STATUSES = [
  { value: "all", label: "Todas" },
  { value: "open", label: "Pendentes" },
  { value: "paid", label: "Pagas" },
  { value: "late", label: "Atrasadas" },
  { value: "renegotiated", label: "Renegociadas" },
  { value: "canceled", label: "Canceladas" },
] as const
type Status = (typeof STATUSES)[number]["value"]

const SORTS = [
  { value: "dueDate", label: "Vencimento" },
  { value: "payer", label: "Pagador" },
  { value: "value", label: "Maior valor" },
] as const
type Sort = (typeof SORTS)[number]["value"]

function matchesStatus(payment: PaymentResponse, status: Status) {
  const state = getPaymentState(payment)
  switch (status) {
    case "all": return true
    case "open": return state === "PENDING" || state === "TODAY"
    case "paid": return isPaid(payment)
    case "late": return state === "OVERDUE"
    case "renegotiated": return state === "RENEGOTIATED"
    case "canceled": return state === "CANCELED"
  }
}

export default function PaymentsPage() {
  // useSearchParams needs a boundary to be prerendered
  return (
    <Suspense>
      <Payments />
    </Suspense>
  )
}

function Payments() {
  const params = useSearchParams()
  const monthParam = params.get("month")
  const statusParam = params.get("status")
  const today = todayIso()

  const [month, setMonth] = useState(isMonth(monthParam) ? monthParam : currentMonth())
  const [day, setDay] = useState(params.get("day"))
  const [status, setStatus] = useState<Status>(STATUSES.find((s) => s.value === statusParam)?.value ?? "all")
  const [client, setClient] = useState("all")
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState<Sort>("dueDate")
  const [selected, setSelected] = useState<PaymentResponse | null>(null)

  const { data: clients } = useLoad("clients", fetchClients)
  const { data, failed, loading, reload } = useLoad(`payments ${month}`, async () => flattenGroups(await fetchGroupedPayments(splitMonth(month))))

  const clientNames = new Map(clients?.map((c) => [c.id, c.name]))
  const term = normalizeText(search)
  const matching = (data ?? []).filter(
    (p) =>
      (client === "all" || String(p.clientId) === client) &&
      matchesStatus(p, status) &&
      normalizeText(p.payerName).includes(term)
  )
  const inMonth = matching.filter((p) => monthOf(p.dueDate) === month && (!day || p.dueDate === day || p.effectiveDueDate === day))
  // Late ones of any month come along, so that nothing is forgotten
  const earlier = day ? [] : matching.filter((p) => p.dueDate < `${month}-01`)

  const byDay = new Map<string, PaymentResponse[]>()
  for (const p of inMonth) byDay.set(p.dueDate, [...(byDay.get(p.dueDate) ?? []), p])
  const sorted = [...inMonth].sort((a, b) =>
    sort === "payer" ? a.payerName.localeCompare(b.payerName) : getCurrentValue(b) - getCurrentValue(a)
  )

  const renderRow = (p: PaymentResponse, showDate = false) => (
    <PaymentRow
      key={p.id}
      payment={p}
      showDate={showDate}
      clientName={clientNames.get(p.clientId)}
      onOpen={() => setSelected(p)}
      onSettle={() => settlePayment(p, reload)}
    />
  )

  return (
    <Page>
      <PageHeader title="Pagamentos">
        <MonthNav month={month} onChange={(next) => { setMonth(next); setDay(null) }} />
        <Button asChild>
          <Link href="/payment-groups/new"><Plus />Novo contrato</Link>
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput label="Buscar pagador" value={search} onChange={setSearch} />
        <FilterChips label="Situação" options={[...STATUSES]} value={status} onChange={setStatus} />
        {day && (
          <Button type="button" size="sm" onClick={() => setDay(null)}>
            Dia {formatDayMonth(day)}
            <X aria-hidden />
            <span className="sr-only">Mostrar o mês inteiro</span>
          </Button>
        )}
      </div>
      {clients && <ClientFilter clients={clients} value={client} onChange={setClient} allLabel="Todos os clientes" />}

      {data && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-semibold text-muted-foreground">
          <span>{plural(inMonth.length, "parcela", "parcelas")} {day ? "no dia" : "no mês"}. Ordenar por</span>
          <FilterChips label="Ordenar por" options={[...SORTS]} value={sort} onChange={setSort} />
        </div>
      )}

      {failed && <LoadError onRetry={reload}>Não foi possível carregar os pagamentos.</LoadError>}
      {loading && <p className="text-muted-foreground">Carregando...</p>}

      {earlier.length > 0 && (
        <DaySection day="!" detail="antes" tone="late">
          <h2 className="pt-3 font-bold text-destructive">Atrasadas de meses anteriores</h2>
          {earlier.map((p) => renderRow(p, true))}
        </DaySection>
      )}
      {sort === "dueDate"
        ? [...byDay].map(([date, payments]) => (
            <DaySection key={date} day={date.slice(8)} detail={formatWeekday(date)} label={formatDate(date)} tone={date === today ? "today" : undefined}>
              {payments.map((p) => renderRow(p))}
            </DaySection>
          ))
        : sorted.length > 0 && <div className="rounded-[22px] bg-card px-4 py-1 sm:px-5">{sorted.map((p) => renderRow(p, true))}</div>}

      {data && inMonth.length === 0 && earlier.length === 0 && (
        <div className="flex flex-col items-start gap-2 rounded-3xl bg-card p-6">
          <h2 className="text-xl font-bold">Nenhuma parcela aqui</h2>
          <p className="text-muted-foreground">Mude os filtros ou o mês, ou crie um contrato novo.</p>
        </div>
      )}

      <PaymentDetailsSheet
        payment={selected}
        clientName={selected ? clientNames.get(selected.clientId) : undefined}
        onClose={() => setSelected(null)}
        onChange={reload}
      />
    </Page>
  )
}

interface DaySectionProps {
  day: string
  detail: string
  label?: string
  tone?: "today" | "late"
  children: React.ReactNode
}

function DaySection({ day, detail, label, tone, children }: DaySectionProps) {
  return (
    <section aria-label={label} className="grid grid-cols-[48px_minmax(0,1fr)] gap-2.5 sm:grid-cols-[64px_minmax(0,1fr)] sm:gap-3.5">
      <div className={cn("pt-3.5 text-center", tone === "today" && "rounded-[20px] bg-gold pb-3.5 text-gold-foreground")}>
        <strong className={cn("block text-2xl leading-none tracking-tight sm:text-[30px]", tone === "late" && "text-destructive")}>{day}</strong>
        <span className={cn("text-sm font-semibold text-muted-foreground", tone === "today" && "text-inherit")}>{detail}</span>
      </div>
      <div className="rounded-[22px] bg-card px-4 py-1 sm:px-5">{children}</div>
    </section>
  )
}

interface PaymentRowProps {
  payment: PaymentResponse
  clientName?: string
  showDate: boolean
  onOpen: () => void
  onSettle: () => Promise<void>
}

function PaymentRow({ payment, clientName, showDate, onOpen, onSettle }: PaymentRowProps) {
  const [settling, setSettling] = useState(false)
  const surcharge = getSurcharge(payment)
  const details = [clientName, installmentLabel(payment)].filter(Boolean).join(", ")

  const settle = async () => {
    setSettling(true)
    await onSettle()
    setSettling(false)
  }

  return (
    <article className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t py-3 first:border-t-0 md:grid-cols-[minmax(0,1fr)_170px_150px] xl:grid-cols-[minmax(0,1fr)_170px_150px_148px_112px]">
      <button type="button" onClick={onOpen} className="group min-h-11 min-w-0 text-left">
        <b className="block underline-offset-4 group-hover:underline">{payment.payerName}</b>
        <span className="block text-[13px] text-muted-foreground">{details}</span>
        {showDate && <span className="block text-[13px] text-muted-foreground">vencimento {formatDate(payment.dueDate)}</span>}
        {getDateNotes(payment).map((note) => <span key={note} className="block text-[13px] text-muted-foreground">{note}</span>)}
        {isOpen(payment) && payment.expectedPaymentDate && (
          <span className="block text-[13px] font-bold text-[#7A5600]">previsão {formatDayMonth(payment.expectedPaymentDate)}</span>
        )}
      </button>
      <div className="max-md:col-start-1 max-md:row-start-2"><CopyPhone phone={payment.payerPhone} name={payment.payerName} /></div>
      <div className="text-right max-md:col-start-2 max-md:row-start-1">
        <b className="text-[17px] whitespace-nowrap">{formatDisplayCurrency(getCurrentValue(payment))}</b>
        {surcharge > 0 && <span className="block text-[13px] text-muted-foreground">{formatDisplayCurrency(surcharge)} de multa e juros</span>}
      </div>
      <div className="max-md:col-start-2 max-md:row-start-2 max-md:justify-self-end">
        <PaymentStatusTag payment={payment} />
        {payment.paymentDate && <span className="mt-0.5 block text-[13px] text-muted-foreground">pago em {formatDayMonth(payment.paymentDate)}</span>}
      </div>
      {isOpen(payment) && (
        <Button type="button" variant="outline" disabled={settling} onClick={settle} aria-label={`Dar baixa: ${payment.payerName}`} className="max-xl:col-span-full max-xl:justify-self-end">
          Dar baixa
        </Button>
      )}
    </article>
  )
}
