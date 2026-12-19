"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Loader2, MessageCircle } from "lucide-react"
import {
  fetchAllClients,
  fetchWhatsappStats,
  fetchWhatsappMessages,
  type Client,
  type WhatsappStats,
  type WhatsappMessagesPage,
} from "@/lib/api"

const MONTHS = [
  "Janeiro", "Fevereiro", "Marco", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
]

const PAGE_SIZE = 50

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
})

function formatDateTime(iso: string | null): string {
  if (!iso) return "-"
  const d = new Date(iso)
  if (isNaN(d.getTime())) return "-"
  return dateTimeFormatter.format(d).replace(",", "")
}

function formatDate(date: string | null): string {
  if (!date) return "-"
  const [y, m, d] = date.split("-")
  return `${d}/${m}/${y}`
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds === undefined) return "-"
  if (seconds < 60) return `${Math.round(seconds)} s`
  const totalMinutes = Math.round(seconds / 60)
  if (totalMinutes < 60) return `${totalMinutes} min`
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "")
  const local = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits
  if (local.length === 11) return `+55 (${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`
  if (local.length === 10) return `+55 (${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`
  return phone
}

function monthRange(month: number, year: number) {
  const mm = String(month).padStart(2, "0")
  const last = new Date(year, month, 0).getDate()
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${String(last).padStart(2, "0")}` }
}

const STATUS_LABEL = { SENT: "Enviada", DELIVERED: "Entregue", READ: "Lida" } as const

function SummaryCard({ title, value, hint }: { title: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

export default function WhatsappPage() {
  const now = new Date()
  const [clients, setClients] = useState<Client[]>([])
  const [loadingClients, setLoadingClients] = useState(true)
  const [selectedClient, setSelectedClient] = useState("")
  const [month, setMonth] = useState(String(now.getMonth() + 1))
  const [year, setYear] = useState(String(now.getFullYear()))
  const [contractFilter, setContractFilter] = useState("all")
  const [directionFilter, setDirectionFilter] = useState("all")
  const [page, setPage] = useState(0)

  type Result<T> = { key: string; data: T | null; error: boolean }
  const [statsRes, setStatsRes] = useState<Result<WhatsappStats> | null>(null)
  const [messagesRes, setMessagesRes] = useState<Result<WhatsappMessagesPage> | null>(null)

  const currentYear = now.getFullYear()
  const years = [currentYear, currentYear - 1, currentYear - 2]
  const { from, to } = monthRange(Number(month), Number(year))

  useEffect(() => {
    fetchAllClients()
      .then(setClients)
      .catch((err) => console.error("Failed to load clients:", err))
      .finally(() => setLoadingClients(false))
  }, [])

  const statsKey = `${selectedClient}|${from}|${to}`
  const messagesKey = `${statsKey}|${contractFilter}|${directionFilter}|${page}`

  useEffect(() => {
    if (!selectedClient) return
    let cancelled = false
    fetchWhatsappStats(Number(selectedClient), from, to)
      .then((data) => { if (!cancelled) setStatsRes({ key: statsKey, data, error: false }) })
      .catch((err) => {
        console.error("Failed to load whatsapp stats:", err)
        if (!cancelled) setStatsRes({ key: statsKey, data: null, error: true })
      })
    return () => { cancelled = true }
  }, [selectedClient, from, to, statsKey])

  useEffect(() => {
    if (!selectedClient) return
    let cancelled = false
    fetchWhatsappMessages(Number(selectedClient), {
      from,
      to,
      paymentGroupId: contractFilter !== "all" ? Number(contractFilter) : undefined,
      direction: directionFilter !== "all" ? (directionFilter as "OUT" | "IN") : undefined,
      page,
      size: PAGE_SIZE,
    })
      .then((data) => { if (!cancelled) setMessagesRes({ key: messagesKey, data, error: false }) })
      .catch((err) => {
        console.error("Failed to load whatsapp messages:", err)
        if (!cancelled) setMessagesRes({ key: messagesKey, data: null, error: true })
      })
    return () => { cancelled = true }
  }, [selectedClient, from, to, contractFilter, directionFilter, page, messagesKey])

  const statsLoading = !!selectedClient && statsRes?.key !== statsKey
  const messagesLoading = !!selectedClient && messagesRes?.key !== messagesKey
  const stats = statsRes?.data ?? null
  const messages = messagesRes?.data ?? null
  const statsError = statsRes?.key === statsKey && statsRes.error ? "Falha ao carregar os dados do WhatsApp. Tente novamente." : null
  const messagesError = messagesRes?.key === messagesKey && messagesRes.error ? "Falha ao carregar as mensagens. Tente novamente." : null

  const onClientChange = (v: string) => {
    setSelectedClient(v)
    setStatsRes(null)
    setMessagesRes(null)
    setContractFilter("all")
    setPage(0)
  }
  const onMonthChange = (v: string) => { setMonth(v); setContractFilter("all"); setPage(0) }
  const onYearChange = (v: string) => { setYear(v); setContractFilter("all"); setPage(0) }
  const onContractChange = (v: string) => { setContractFilter(v); setPage(0) }
  const onDirectionChange = (v: string) => { setDirectionFilter(v); setPage(0) }

  const summary = stats?.summary

  return (
    <main className="sm:ml-14 p-4">
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          <MessageCircle className="h-6 w-6" />
          WhatsApp - Cobrancas
        </h1>

        <Card>
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-gray-700">Cliente</label>
                <Select value={selectedClient} onValueChange={onClientChange} disabled={loadingClients}>
                  <SelectTrigger>
                    <SelectValue placeholder={loadingClients ? "Carregando..." : "Selecione um cliente"} />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-gray-700">Mes</label>
                <Select value={month} onValueChange={onMonthChange}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((label, i) => (
                      <SelectItem key={i} value={String(i + 1)}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-gray-700">Ano</label>
                <Select value={year} onValueChange={onYearChange}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {years.map((y) => (
                      <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {!selectedClient && (
          <p className="text-sm text-muted-foreground">Selecione um cliente para ver os contatos de cobranca.</p>
        )}

        {selectedClient && statsError && <p className="text-sm text-red-600">{statsError}</p>}

        {selectedClient && statsLoading && !stats && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
          </div>
        )}

        {selectedClient && summary && (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <SummaryCard title="Mensagens enviadas" value={String(summary.messagesSent)} />
              <SummaryCard title="Entregues" value={String(summary.messagesDelivered)} />
              <SummaryCard title="Lidas" value={String(summary.messagesRead)} hint="Depende da confirmacao de leitura do devedor" />
              <SummaryCard title="Respostas" value={String(summary.repliesReceived)} />
              <SummaryCard
                title="Devedores contatados"
                value={`${summary.debtorsContacted} / ${summary.debtorsOverdue}`}
                hint={summary.coveragePercent !== null ? `Cobertura de ${summary.coveragePercent.toFixed(0)}%` : "Cobertura indisponivel"}
              />
              <SummaryCard title="Tempo medio de resposta" value={formatDuration(summary.averageResponseSeconds)} />
              <SummaryCard title="Parcelas pagas apos contato" value={String(summary.installmentsPaidAfterContact)} />
            </div>

            <Card>
              <CardHeader><CardTitle>Contratos</CardTitle></CardHeader>
              <CardContent>
                {stats.contracts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum contato no periodo</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Contrato</TableHead>
                        <TableHead>Pagador</TableHead>
                        <TableHead className="text-right">Enviadas</TableHead>
                        <TableHead className="text-right">Entregues</TableHead>
                        <TableHead className="text-right">Lidas</TableHead>
                        <TableHead className="text-right">Respostas</TableHead>
                        <TableHead>Primeiro contato</TableHead>
                        <TableHead>Ultimo contato</TableHead>
                        <TableHead className="text-right">Dias desde o ultimo</TableHead>
                        <TableHead className="text-right">Pagas apos contato</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {stats.contracts.map((c) => (
                        <TableRow key={c.paymentGroupId}>
                          <TableCell className="font-medium">{c.groupName}</TableCell>
                          <TableCell>{c.payerName}</TableCell>
                          <TableCell className="text-right">{c.messagesSent}</TableCell>
                          <TableCell className="text-right">{c.messagesDelivered}</TableCell>
                          <TableCell className="text-right">{c.messagesRead}</TableCell>
                          <TableCell className="text-right">{c.repliesReceived}</TableCell>
                          <TableCell>{formatDate(c.firstContact)}</TableCell>
                          <TableCell>{formatDate(c.lastContact)}</TableCell>
                          <TableCell className="text-right">{c.daysSinceLastContact ?? "-"}</TableCell>
                          <TableCell className="text-right">{c.installmentsPaidAfterContact}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Historico de mensagens</CardTitle></CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 max-w-xl">
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium text-gray-700">Contrato</label>
                    <Select value={contractFilter} onValueChange={onContractChange}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos</SelectItem>
                        {stats.contracts.map((c) => (
                          <SelectItem key={c.paymentGroupId} value={String(c.paymentGroupId)}>
                            {c.groupName} - {c.payerName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium text-gray-700">Tipo</label>
                    <Select value={directionFilter} onValueChange={onDirectionChange}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos</SelectItem>
                        <SelectItem value="OUT">Enviadas</SelectItem>
                        <SelectItem value="IN">Respostas</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {messagesError && <p className="text-sm text-red-600">{messagesError}</p>}

                {messagesLoading && !messages ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
                  </div>
                ) : messages && messages.items.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum contato no periodo</p>
                ) : messages ? (
                  <div className={messagesLoading ? "opacity-60" : undefined}>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Data/Hora</TableHead>
                          <TableHead>Contrato / Pagador</TableHead>
                          <TableHead>Telefone</TableHead>
                          <TableHead>Tipo</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Entregue em</TableHead>
                          <TableHead>Lida em</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {messages.items.map((m) => (
                          <TableRow key={m.id}>
                            <TableCell className="whitespace-nowrap">{formatDateTime(m.sentAt)}</TableCell>
                            <TableCell>
                              <div className="font-medium">{m.groupName}</div>
                              <div className="text-xs text-muted-foreground">{m.payerName}</div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">{formatPhone(m.phone)}</TableCell>
                            <TableCell>
                              <Badge variant={m.direction === "OUT" ? "default" : "secondary"}>
                                {m.direction === "OUT" ? "Enviada" : "Resposta"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {m.direction === "OUT" ? (
                                <Badge variant={m.status === "READ" ? "default" : "outline"}>
                                  {STATUS_LABEL[m.status]}
                                </Badge>
                              ) : "-"}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {m.direction === "OUT" ? formatDateTime(m.deliveredAt) : "-"}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {m.direction === "OUT" ? formatDateTime(m.readAt) : "-"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>

                    <div className="flex items-center justify-between pt-4">
                      <span className="text-sm text-muted-foreground">
                        {messages.totalElements} mensagem(ns) - pagina {messages.page + 1} de {Math.max(messages.totalPages, 1)}
                      </span>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" disabled={page === 0 || messagesLoading} onClick={() => setPage(page - 1)}>
                          Anterior
                        </Button>
                        <Button variant="outline" size="sm" disabled={page + 1 >= messages.totalPages || messagesLoading} onClick={() => setPage(page + 1)}>
                          Proxima
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}

                <p className="text-xs text-muted-foreground">
                  Nota: o status &quot;Lida&quot; depende da confirmacao de leitura ativada pelo devedor no WhatsApp.
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </main>
  )
}
