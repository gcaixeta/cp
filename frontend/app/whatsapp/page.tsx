"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { ClientFilter, FilterChips, MonthNav } from "@/components/filters"
import { LoadError, Page, PageHeader } from "@/components/page"
import { StatusTag } from "@/components/payment-status"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  fetchClients, fetchWhatsappMessages, fetchWhatsappStats,
  type Client, type WhatsappContractStats, type WhatsappMessageItem, type WhatsappStatsSummary,
} from "@/lib/api"
import { currentMonth, formatDate, formatInstant, monthRange } from "@/lib/dates"
import { formatPhone } from "@/lib/format"
import { plural } from "@/lib/payments"
import { useLoad } from "@/lib/use-load"
import { cn } from "@/lib/utils"

const PAGE_SIZE = 50

type Direction = "all" | "OUT" | "IN"
const DIRECTIONS: { value: Direction; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "OUT", label: "Enviadas" },
  { value: "IN", label: "Respostas" },
]
const DELIVERY = { SENT: "Enviada", DELIVERED: "Entregue", READ: "Lida" }

export default function WhatsappPage() {
  // useSearchParams needs a boundary to be prerendered
  return (
    <Suspense>
      <Whatsapp />
    </Suspense>
  )
}

function Whatsapp() {
  const { data: clients, failed, reload } = useLoad("clients", fetchClients)
  return (
    <Page>
      <PageHeader title="WhatsApp" description="Mensagens trocadas com os pagadores. O sistema só acompanha, não envia nada." />
      {failed && <LoadError onRetry={reload}>Não foi possível carregar os clientes.</LoadError>}
      {!clients && !failed && <p className="text-muted-foreground">Carregando...</p>}
      {clients?.length === 0 && <p>Cadastre um cliente para acompanhar as mensagens.</p>}
      {clients && clients.length > 0 && <ClientMessages clients={clients} />}
    </Page>
  )
}

function ClientMessages({ clients }: { clients: Client[] }) {
  const params = useSearchParams()
  const [clientId, setClientId] = useState(params.get("client") ?? String(clients[0].id))
  const [month, setMonth] = useState(currentMonth)
  const [contract, setContract] = useState(params.get("contract") ?? "all")
  const { from, to } = monthRange(month)
  const { data: stats, failed, loading, reload } = useLoad(`stats ${clientId} ${from}`, () => fetchWhatsappStats(Number(clientId), from, to))

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ClientFilter clients={clients} value={clientId} onChange={(id) => { setClientId(id); setContract("all") }} />
        <MonthNav month={month} onChange={setMonth} />
      </div>
      {failed && <LoadError onRetry={reload}>Não foi possível carregar os números do mês.</LoadError>}
      {loading && !stats && <p className="text-muted-foreground">Carregando...</p>}
      {stats && (
        <>
          <Summary summary={stats.summary} />
          <Contracts contracts={stats.contracts} />
        </>
      )}
      <Messages
        key={`${clientId} ${from} ${contract}`}
        clientId={Number(clientId)}
        from={from}
        to={to}
        contracts={stats?.contracts ?? []}
        contract={contract}
        onContractChange={setContract}
      />
    </>
  )
}

function formatDuration(seconds: number | null) {
  if (seconds === null) return "Sem respostas"
  if (seconds < 60) return `${Math.round(seconds)} s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  return [`${Math.floor(minutes / 60)} h`, minutes % 60 > 0 && `${minutes % 60} min`].filter(Boolean).join(" ")
}

function Summary({ summary }: { summary: WhatsappStatsSummary }) {
  const items = [
    { label: "Mensagens enviadas", value: summary.messagesSent, detail: `${summary.messagesDelivered} entregues, ${summary.messagesRead} lidas` },
    { label: "Respostas", value: summary.repliesReceived, detail: "recebidas no mês" },
    { label: "Tempo médio de resposta", value: formatDuration(summary.averageResponseSeconds) },
    {
      label: "Atrasados contatados",
      value: `${summary.debtorsContacted} de ${summary.debtorsOverdue}`,
      detail: summary.coveragePercent !== null ? `${summary.coveragePercent.toFixed(0)}% dos atrasados` : "ninguém em atraso",
    },
    { label: "Pagas após contato", value: summary.installmentsPaidAfterContact, detail: "parcelas" },
  ]
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-border xl:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="bg-card p-5 max-xl:last:col-span-2">
          <dt className="text-sm font-semibold text-muted-foreground">{item.label}</dt>
          <dd className="text-2xl font-bold">{item.value}</dd>
          {item.detail && <dd className="text-[13px] text-muted-foreground">{item.detail}</dd>}
        </div>
      ))}
    </dl>
  )
}

function Contracts({ contracts }: { contracts: WhatsappContractStats[] }) {
  return (
    <section className="rounded-3xl bg-card p-5 sm:p-6">
      <h2 className="mb-2 text-xl font-bold">Contato por contrato</h2>
      {contracts.length === 0 ? <p className="text-muted-foreground">Nenhum contato neste mês.</p> : (
        <Table className="text-base">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Pagador</TableHead>
              <TableHead className="text-right">Enviadas</TableHead>
              <TableHead className="text-right">Lidas</TableHead>
              <TableHead className="text-right">Respostas</TableHead>
              <TableHead>Último contato</TableHead>
              <TableHead className="text-right">Pagas após contato</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {contracts.map((c) => (
              <TableRow key={c.paymentGroupId}>
                <TableCell>
                  <Link href={`/payment-groups/${c.paymentGroupId}`} className="group block min-h-11">
                    <b className="block underline-offset-4 group-hover:underline">{c.payerName}</b>
                  </Link>
                </TableCell>
                <TableCell className="text-right">{c.messagesSent}</TableCell>
                <TableCell className="text-right">{c.messagesRead}</TableCell>
                <TableCell className="text-right">{c.repliesReceived}</TableCell>
                <TableCell>
                  {c.lastContact ? formatDate(c.lastContact) : "Nenhum"}
                  {c.daysSinceLastContact !== null && (
                    <span className="block text-[13px] text-muted-foreground">
                      {c.daysSinceLastContact === 0 ? "hoje" : `há ${plural(c.daysSinceLastContact, "dia", "dias")}`}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-right">{c.installmentsPaidAfterContact}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  )
}

interface MessagesProps {
  clientId: number
  from: string
  to: string
  contracts: WhatsappContractStats[]
  contract: string
  onContractChange: (contract: string) => void
}

function Messages({ clientId, from, to, contracts, contract, onContractChange }: MessagesProps) {
  const [direction, setDirection] = useState<Direction>("all")
  const [page, setPage] = useState(0)
  const { data, failed, loading, reload } = useLoad(`messages ${clientId} ${from} ${contract} ${direction} ${page}`, () =>
    fetchWhatsappMessages(clientId, {
      from,
      to,
      paymentGroupId: contract === "all" ? undefined : Number(contract),
      direction: direction === "all" ? undefined : direction,
      page,
      size: PAGE_SIZE,
    })
  )
  // Opened from a contract that had no contact in the month
  const isListed = contract === "all" || contracts.some((c) => String(c.paymentGroupId) === contract)

  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 sm:p-6">
      <h2 className="text-xl font-bold">Mensagens</h2>
      <div className="flex flex-wrap items-center gap-3">
        <FilterChips label="Tipo" options={DIRECTIONS} value={direction} onChange={(d) => { setDirection(d); setPage(0) }} />
        <Select value={contract} onValueChange={onContractChange}>
          <SelectTrigger aria-label="Contrato" className="w-full sm:w-72"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os contratos</SelectItem>
            {!isListed && <SelectItem value={contract}>Contrato escolhido</SelectItem>}
            {contracts.map((c) => (
              <SelectItem key={c.paymentGroupId} value={String(c.paymentGroupId)}>{c.payerName}, {c.groupName}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {failed && <LoadError onRetry={reload}>Não foi possível carregar as mensagens.</LoadError>}
      {loading && !data && <p className="text-muted-foreground">Carregando...</p>}
      {data?.items.length === 0 && <p className="text-muted-foreground">Nenhuma mensagem com estes filtros.</p>}
      {data && data.items.length > 0 && (
        <>
          <ul className={cn(loading && "opacity-60")}>
            {data.items.map((m) => <Message key={m.id} message={m} />)}
          </ul>
          {data.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-muted-foreground">{plural(data.totalElements, "mensagem", "mensagens")}, página {page + 1} de {data.totalPages}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Anterior</Button>
                <Button variant="outline" size="sm" disabled={page + 1 >= data.totalPages || loading} onClick={() => setPage(page + 1)}>Próxima</Button>
              </div>
            </div>
          )}
        </>
      )}
      <p className="text-sm text-muted-foreground">&quot;Lida&quot; só aparece quando o pagador deixa ligada a confirmação de leitura.</p>
    </section>
  )
}

function Message({ message: m }: { message: WhatsappMessageItem }) {
  const sent = m.direction === "OUT"
  const times = [m.deliveredAt && `entregue ${formatInstant(m.deliveredAt)}`, m.readAt && `lida ${formatInstant(m.readAt)}`].filter(Boolean).join(", ")
  return (
    <li className="grid gap-x-4 gap-y-1 border-t py-3 sm:grid-cols-[120px_minmax(0,1fr)_auto] sm:items-center">
      <span className="text-sm font-semibold text-muted-foreground">{formatInstant(m.sentAt)}</span>
      <span>
        <b className="block">{m.payerName}</b>
        <span className="text-[13px] text-muted-foreground">{formatPhone(m.phone.replace(/^55(?=\d{10,11}$)/, ""))}</span>
      </span>
      <span className="sm:text-right">
        <StatusTag tone={sent ? (m.status === "READ" ? "success" : "neutral") : "today"}>{sent ? DELIVERY[m.status] : "Resposta"}</StatusTag>
        {sent && times && <span className="block text-[13px] text-muted-foreground">{times}</span>}
      </span>
    </li>
  )
}
