"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Check } from "lucide-react"
import { LoadError, Page } from "@/components/page"
import { PaymentDetailsSheet } from "@/components/payment-details-sheet"
import {
  createPreviewApi, fetchClients, fetchContractExpirations, fetchGroupedPayments, fetchWhatsappStats, type Client, type ContractExpiration, type PaymentResponse, type PortalSummary,
} from "@/lib/api"
import { addDaysIso, addMonth, currentMonth, formatDate, formatDayMonth, formatWeekday, monthName, monthOf, splitMonth, todayIso } from "@/lib/dates"
import { formatDisplayCurrency } from "@/lib/format"
import { flattenGroups, getCurrentValue, getPaymentState, installmentLabel, isOpen, plural, sumValues } from "@/lib/payments"
import { useLoad } from "@/lib/use-load"
import { useMarks } from "@/lib/use-marks"
import { cn } from "@/lib/utils"

const CONTACT_DAYS = 90
const BOLETO_DAYS = 7

/** Last contact of each contract. A client whose messages fail to load does not stop the page. */
async function loadLastContacts(clients: Client[], today: string) {
  const stats = await Promise.allSettled(clients.map((c) => fetchWhatsappStats(c.id, addDaysIso(today, -CONTACT_DAYS), today)))
  const lastContacts = new Map<number, string | null>()
  for (const result of stats) {
    if (result.status === "rejected") {
      console.error("Failed to load contacts:", result.reason)
      continue
    }
    for (const contract of result.value.contracts) lastContacts.set(contract.paymentGroupId, contract.lastContact)
  }
  return { lastContacts, complete: stats.every((r) => r.status === "fulfilled") }
}

async function loadToday(today: string) {
  const month = monthOf(today)
  const [clients, expirations, current, next] = await Promise.all([
    fetchClients(),
    fetchContractExpirations(),
    fetchGroupedPayments(splitMonth(month)),
    fetchGroupedPayments(splitMonth(addMonth(month, 1))),
  ])
  const [summaries, contacts] = await Promise.all([
    Promise.all(clients.map((c) => createPreviewApi(c.id).summary())),
    loadLastContacts(clients, today),
  ])
  return { clients, expirations, payments: flattenGroups([...current, ...next]), summaries, ...contacts }
}

export default function TodayPage() {
  const today = todayIso()
  const { data, failed, reload } = useLoad(`today ${today}`, () => loadToday(today))
  const { marks, toggle } = useMarks(`cp:agenda:${today}`)
  const [selected, setSelected] = useState<PaymentResponse | null>(null)

  const now = new Date()
  const open = data?.payments.filter(isOpen) ?? []
  const late = open.filter((p) => getPaymentState(p) === "OVERDUE")
  const dueToday = open.filter((p) => getPaymentState(p) === "TODAY")
  const upcoming = open.filter((p) => p.effectiveDueDate > today && p.effectiveDueDate <= addDaysIso(today, BOLETO_DAYS))
  const clientNames = new Map(data?.clients.map((c) => [c.id, c.name]))

  const pending = (kind: string, payments: PaymentResponse[]) => payments.filter((p) => !marks.has(`${kind}-${p.id}`)).length
  const todo = [
    [pending("late", late), "conversa", "conversas"],
    [pending("today", dueToday), "lembrete", "lembretes"],
    [pending("boleto", upcoming), "boleto para enviar", "boletos para enviar"],
  ] as const
  const todoText = new Intl.ListFormat("pt-BR").format(todo.filter(([n]) => n > 0).map(([n, one, many]) => plural(n, one, many)))

  const describeLate = (p: PaymentResponse) => {
    const days = Math.round((Date.parse(today) - Date.parse(p.effectiveDueDate)) / 86_400_000)
    const last = data?.lastContacts.get(p.paymentGroupId)
    const contact = last ? `último contato em ${formatDayMonth(last)}` : data?.complete ? "sem contato recente" : null
    return [`${plural(days, "dia", "dias")} de atraso`, contact].filter(Boolean).join(", ")
  }
  const describeClient = (p: PaymentResponse, detail: string) => [clientNames.get(p.clientId), detail].filter(Boolean).join(", ")

  const renderTask = (kind: string, doneLabel: string, description: (p: PaymentResponse) => string) =>
    function renderPayment(p: PaymentResponse) {
      const id = `${kind}-${p.id}`
      return (
        <Task
          key={id}
          payment={p}
          description={description(p)}
          done={marks.has(id)}
          doneLabel={doneLabel}
          onToggle={() => toggle(id)}
          onOpen={() => setSelected(p)}
        />
      )
    }

  return (
    <Page>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <p className="text-[17px] font-semibold text-muted-foreground first-letter:uppercase">{format(now, "EEEE", { locale: ptBR })}</p>
          <h1 className="text-4xl leading-none font-bold tracking-tight sm:text-[46px]">{format(now, "d 'de' MMMM", { locale: ptBR })}</h1>
        </div>
        {data && <p className="text-[17px] text-muted-foreground">{todoText ? `${todoText}.` : "Tudo feito por hoje."}</p>}
      </header>

      {failed && <LoadError onRetry={reload}>Não foi possível carregar o dia de hoje.</LoadError>}
      {!data && !failed && <p className="text-muted-foreground">Carregando...</p>}

      {data && (
        <>
          <Week today={today} payments={open} />
          <div className="grid items-start gap-5 xl:grid-cols-2">
            <section className="rounded-[28px] bg-card p-5 sm:p-6">
              <h2 className="text-xl font-bold">Para fazer hoje</h2>
              {data.expirations.length > 0 && (
                <TaskGroup title="Renovar o contrato com o cliente" count={data.expirations.length} empty="">
                  {data.expirations.map((e) => <Expiration key={e.clientId} expiration={e} />)}
                </TaskGroup>
              )}
              <TaskGroup title="Conversar com quem atrasou" count={late.length} empty="Ninguém está em atraso.">
                {late.map(renderTask("late", "Conversa feita", describeLate))}
              </TaskGroup>
              <TaskGroup title="Lembrar quem vence hoje" count={dueToday.length} empty="Nada vence hoje.">
                {dueToday.map(renderTask("today", "Lembrete enviado", (p) => describeClient(p, installmentLabel(p))))}
              </TaskGroup>
              <TaskGroup title={`Enviar boletos dos próximos ${BOLETO_DAYS} dias`} count={upcoming.length} empty="Nenhum vencimento nos próximos dias.">
                {upcoming.map(renderTask("boleto", "Boleto enviado", (p) => describeClient(p, `vence ${formatDayMonth(p.effectiveDueDate)}`)))}
              </TaskGroup>
            </section>
            <MonthCard summaries={data.summaries} late={late} />
          </div>
        </>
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

/** On the phone the week does not fit: start with today in the middle */
function scrollToCenter(day: HTMLElement | null) {
  const week = day?.parentElement
  if (week) week.scrollLeft = day.offsetLeft - week.offsetLeft - (week.clientWidth - day.clientWidth) / 2
}

function Week({ today, payments }: { today: string; payments: PaymentResponse[] }) {
  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(today, i - 3))
  return (
    <nav aria-label="Vencimentos em aberto da semana" className="-mx-4 grid auto-cols-[minmax(128px,1fr)] grid-flow-col gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {days.map((day) => {
        const due = payments.filter((p) => p.effectiveDueDate === day)
        const isToday = day === today
        return (
          <Link
            key={day}
            href={`/payments?month=${monthOf(day)}&day=${day}`}
            aria-label={`${formatDate(day)}, ${due.length ? `${formatDisplayCurrency(sumValues(due))} em aberto` : "sem vencimento em aberto"}`}
            aria-current={isToday ? "date" : undefined}
            ref={isToday ? scrollToCenter : undefined}
            className={cn("flex flex-col rounded-[18px] bg-card px-3.5 py-3 transition-colors hover:bg-secondary", isToday && "bg-gold text-gold-foreground hover:bg-gold/85")}
          >
            <span className={cn("font-semibold text-muted-foreground", isToday && "text-inherit")}>{formatWeekday(day)}</span>
            <strong className="text-[26px] leading-tight">{day.slice(8)}</strong>
            <span className={cn("text-[13px] whitespace-nowrap text-muted-foreground", isToday && "text-inherit")}>
              {due.length ? formatDisplayCurrency(sumValues(due)) : "sem vencimento"}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}

function TaskGroup({ title, count, empty, children }: { title: string; count: number; empty: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-1 flex items-center justify-between font-bold text-primary">
        {title}
        <span className="grid h-6.5 min-w-6.5 place-items-center rounded-full bg-secondary px-1.5 text-sm">{count}</span>
      </h3>
      {count === 0 ? <p className="border-t py-3 text-muted-foreground">{empty}</p> : <ul>{children}</ul>}
    </section>
  )
}

/** Stays on the list until the date changes in the client's record */
function Expiration({ expiration: { clientName, contractEndDate, expired } }: { expiration: ContractExpiration }) {
  return (
    <li className="border-t py-2">
      <Link href="/clients" className="group block min-h-11">
        <b className="block underline-offset-4 group-hover:underline">{clientName}</b>
        <span className={cn("block text-[13px] text-muted-foreground", expired && "font-bold text-destructive")}>
          {expired ? "venceu" : "vence"} em {formatDate(contractEndDate)}. Combine a renovação e mude a data no cadastro.
        </span>
      </Link>
    </li>
  )
}

interface TaskProps {
  payment: PaymentResponse
  description: string
  done: boolean
  doneLabel: string
  onToggle: () => void
  onOpen: () => void
}

function Task({ payment, description, done, doneLabel, onToggle, onOpen }: TaskProps) {
  return (
    <li className="flex items-center gap-2 border-t py-2">
      <button type="button" aria-pressed={done} aria-label={`${doneLabel}: ${payment.payerName}`} onClick={onToggle} className="group -ml-1.5 grid size-11 shrink-0 place-items-center">
        <span className={cn("grid size-7 place-items-center rounded-full border-2 border-[#A9AECF] text-transparent transition-colors group-hover:text-[#A9AECF]", done && "border-[#1F7A57] bg-[#1F7A57] text-white group-hover:text-white")}>
          <Check className="size-4" strokeWidth={3} aria-hidden />
        </span>
      </button>
      <button type="button" onClick={onOpen} className="group min-h-11 min-w-0 flex-1 text-left">
        <b className={cn("block underline-offset-4 group-hover:underline", done && "text-muted-foreground line-through")}>{payment.payerName}</b>
        <span className="block text-[13px] text-muted-foreground">{description}</span>
        {payment.expectedPaymentDate && (
          <span className="block text-[13px] font-bold text-[#7A5600]">previsão {formatDayMonth(payment.expectedPaymentDate)}</span>
        )}
      </button>
      <b className={cn("whitespace-nowrap", done && "text-muted-foreground line-through")}>{formatDisplayCurrency(getCurrentValue(payment))}</b>
    </li>
  )
}

const RING_LENGTH = 310 // degrees drawn, the rest is the gap of the logo's "C"

function MonthCard({ summaries, late }: { summaries: PortalSummary[]; late: PaymentResponse[] }) {
  const month = currentMonth()
  const total = (key: "received" | "receivable" | "overdue" | "nextMonth") => ({
    count: summaries.reduce((sum, s) => sum + s[key].count, 0),
    value: summaries.reduce((sum, s) => sum + s[key].value, 0),
  })
  const received = total("received")
  const receivable = total("receivable")
  const overdueInMonth = total("overdue")
  const nextMonth = total("nextMonth")
  const toReceive = { count: receivable.count - overdueInMonth.count, value: receivable.value - overdueInMonth.value }
  const expected = received.value + receivable.value
  const percent = expected > 0 ? Math.floor((received.value / expected) * 100) : 0

  const rows = [
    { label: "Recebido", detail: `${plural(received.count, "pagamento", "pagamentos")} no mês`, value: received.value, status: "paid" },
    { label: "A receber", detail: `${plural(toReceive.count, "parcela", "parcelas")} até o fim do mês`, value: toReceive.value, status: "open" },
    { label: "Em atraso", detail: `${plural(late.length, "parcela", "parcelas")} de todos os meses, com multa e juros`, value: sumValues(late), status: "late" },
  ]

  return (
    <section className="flex flex-col gap-4 rounded-[28px] bg-primary p-5 text-primary-foreground sm:p-6">
      <h2 className="text-xl font-bold">{monthName(month)}</h2>
      <div className="relative mx-auto w-full max-w-[250px]">
        <svg viewBox="0 0 200 200" aria-hidden className="block w-full" fill="none" strokeWidth={17}>
          <circle cx="100" cy="100" r="80" pathLength={360} strokeDasharray={`${RING_LENGTH} 360`} transform="rotate(25 100 100)" className="stroke-white/20" />
          {percent > 0 && (
            <circle cx="100" cy="100" r="80" pathLength={360} strokeDasharray={`${(RING_LENGTH * percent) / 100} 360`} transform="rotate(25 100 100)" className="stroke-gold" />
          )}
        </svg>
        <p className="absolute inset-0 grid place-content-center text-center font-semibold">
          <strong className="text-5xl leading-none tracking-tight">{percent}%</strong>
          recebido
        </p>
      </div>
      <div>
        {rows.map((row) => (
          <Link key={row.label} href={`/payments?status=${row.status}`} className="group flex items-center justify-between gap-3 border-t border-white/20 py-3">
            <span className="font-semibold">
              {row.label}
              <span className="block text-[13px] font-medium text-[#CFD3EC]">{row.detail}</span>
            </span>
            <b className={cn("text-[19px] whitespace-nowrap group-hover:underline", row.status === "late" && row.value > 0 && "text-[#FFB4A3]")}>{formatDisplayCurrency(row.value)}</b>
          </Link>
        ))}
      </div>
      <p className="flex flex-wrap justify-between gap-x-3 rounded-2xl bg-white/10 px-4 py-3.5 font-semibold">
        {monthName(addMonth(month, 1))}, já contratado
        <b>{formatDisplayCurrency(nextMonth.value)}</b>
      </p>
    </section>
  )
}
