"use client"

import { Suspense, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Check, Copy, Download, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { ClientFilter, MonthNav } from "@/components/filters"
import { LoadError, Page, PageHeader } from "@/components/page"
import { Button } from "@/components/ui/button"
import { createPreviewApi, downloadMonthlyReport, fetchClients, type Client } from "@/lib/api"
import { copyText } from "@/lib/clipboard"
import { addMonth, currentMonth, monthName, splitMonth } from "@/lib/dates"
import { formatDisplayCurrency } from "@/lib/format"
import { plural } from "@/lib/payments"
import { useLoad } from "@/lib/use-load"
import { useMarks } from "@/lib/use-marks"

export default function ReportsPage() {
  // useSearchParams needs a boundary to be prerendered
  return (
    <Suspense>
      <Reports />
    </Suspense>
  )
}

function Reports() {
  const { data: clients, failed, reload } = useLoad("clients", fetchClients)
  return (
    <Page>
      <PageHeader title="Relatórios" />
      {failed && <LoadError onRetry={reload}>Não foi possível carregar os clientes.</LoadError>}
      {!clients && !failed && <p className="text-muted-foreground">Carregando...</p>}
      {clients && (
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <MonthlyReport clients={clients} />
          <NextMonthNotice clients={clients} />
        </div>
      )}
    </Page>
  )
}

const REPORT_DAYS = 3 // the report goes out in the first days, about the month that ended

function MonthlyReport({ clients }: { clients: Client[] }) {
  const [clientId, setClientId] = useState(useSearchParams().get("client") ?? (clients.length > 0 ? String(clients[0].id) : ""))
  const [month, setMonth] = useState(() => new Date().getDate() <= REPORT_DAYS ? addMonth(currentMonth(), -1) : currentMonth())
  const [loading, setLoading] = useState(false)

  const download = async () => {
    setLoading(true)
    try {
      const { year, month: number } = splitMonth(month)
      const url = URL.createObjectURL(await downloadMonthlyReport(Number(clientId), number, year))
      const link = document.createElement("a")
      link.href = url
      link.download = `relatorio_${clientId}_${month}.pdf`
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error("Failed to generate report:", error)
      toast.error("Não foi possível gerar o relatório. Tente de novo.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 sm:p-6">
      <div>
        <h2 className="text-xl font-bold">Relatório mensal do cliente</h2>
        <p className="text-muted-foreground">Para enviar entre os dias 1 e 3, com o mês anterior.</p>
      </div>
      <ClientFilter clients={clients} value={clientId} onChange={setClientId} />
      <MonthNav month={month} onChange={setMonth} />
      <Button size="lg" onClick={download} disabled={!clientId || loading}>
        {loading ? <Loader2 className="animate-spin" /> : <Download />}
        Gerar PDF
      </Button>
    </section>
  )
}

function NextMonthNotice({ clients }: { clients: Client[] }) {
  const next = addMonth(currentMonth(), 1)
  const name = monthName(next).toLowerCase()
  const { data, failed, reload } = useLoad(`next month ${next}`, () => Promise.all(clients.map((c) => createPreviewApi(c.id).summary())))
  const { marks, toggle } = useMarks(`cp:notice:${next}`)

  const notices = (data ?? [])
    .map((summary, i) => ({ client: clients[i], ...summary.nextMonth }))
    .filter((n) => n.count > 0)
  const total = notices.reduce((sum, n) => sum + n.value, 0)

  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 sm:p-6">
      <div>
        <h2 className="text-xl font-bold">Aviso do próximo mês</h2>
        <p className="text-muted-foreground">Depois de gerar os boletos, copie a mensagem de cada cliente e envie pelo seu WhatsApp.</p>
      </div>
      {failed && <LoadError onRetry={reload}>Não foi possível carregar os valores.</LoadError>}
      {!data && !failed && <p className="text-muted-foreground">Carregando...</p>}
      {data && notices.length === 0 && <p>Nenhuma parcela vence em {name}.</p>}
      {notices.length > 0 && (
        <>
          <p>
            <strong className="block text-[34px] leading-tight tracking-tight">{formatDisplayCurrency(total)}</strong>
            a receber em {name}, somando todos os clientes
          </p>
          <ul>
            {notices.map(({ client, count, value }) => {
              const sent = marks.has(String(client.id))
              const message =
                `Olá! Os boletos de ${name} de ${client.name} já foram gerados. ` +
                `${count === 1 ? "É 1 parcela" : `São ${count} parcelas`}, no total de ${formatDisplayCurrency(value)} a receber.`
              return (
                <li key={client.id} className="border-t py-4">
                  <p className="flex flex-wrap justify-between gap-x-3">
                    <b>{client.name}</b>
                    <span>{plural(count, "parcela", "parcelas")}, {formatDisplayCurrency(value)}</span>
                  </p>
                  <p className="my-3 rounded-2xl bg-muted px-4 py-3">{message}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => copyText(message, "Mensagem copiada")}><Copy />Copiar mensagem</Button>
                    <Button variant="ghost" size="sm" aria-pressed={sent} onClick={() => toggle(String(client.id))}>
                      {sent && <Check />}
                      {sent ? "Enviado" : "Marcar como enviado"}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
