"use client"

import Link from "next/link"
import { Plus } from "lucide-react"
import { ClientEditDialog } from "@/components/client-edit-dialog"
import { CopyPhone } from "@/components/copy-phone"
import { LoadError, Page, PageHeader } from "@/components/page"
import { Button } from "@/components/ui/button"
import { createPreviewApi, fetchClients, fetchPaymentGroups, type Client, type PortalSummary } from "@/lib/api"
import { formatDate } from "@/lib/dates"
import { formatDisplayCurrency, formatDisplayDocument, formatRate } from "@/lib/format"
import { plural } from "@/lib/payments"
import { useLoad } from "@/lib/use-load"

async function loadClients() {
  const [clients, contracts] = await Promise.all([fetchClients(), fetchPaymentGroups()])
  const summaries = await Promise.all(clients.map((c) => createPreviewApi(c.id).summary()))
  return clients
    .map((client, i) => ({ client, summary: summaries[i], contracts: contracts.filter((c) => c.clientId === client.id).length }))
    .sort((a, b) => a.client.name.localeCompare(b.client.name))
}

export default function ClientsPage() {
  const { data, failed, loading, reload } = useLoad("clients with figures", loadClients)

  return (
    <Page>
      <PageHeader title="Clientes">
        <Button asChild>
          <Link href="/clients/new"><Plus />Novo cliente</Link>
        </Button>
      </PageHeader>
      {failed && <LoadError onRetry={reload}>Não foi possível carregar os clientes.</LoadError>}
      {loading && <p className="text-muted-foreground">Carregando...</p>}
      {data?.length === 0 && (
        <div className="rounded-3xl bg-card p-6">
          <h2 className="text-xl font-bold">Nenhum cliente ainda</h2>
          <p className="text-muted-foreground">Cadastre o primeiro para começar a criar contratos.</p>
        </div>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        {data?.map((item) => <ClientCard key={item.client.id} {...item} onChange={reload} />)}
      </div>
    </Page>
  )
}

const initials = (name: string) => name.split(/\s+/).filter((word) => word.length > 2).slice(0, 2).map((word) => word[0].toUpperCase()).join("")

interface ClientCardProps {
  client: Client
  summary: PortalSummary
  contracts: number
  onChange: () => void
}

function ClientCard({ client, summary, contracts, onChange }: ClientCardProps) {
  const month = [
    { label: "Recebido no mês", value: summary.received.value },
    { label: "A receber", value: summary.receivable.value - summary.overdue.value },
    { label: "Em atraso no mês", value: summary.overdue.value },
  ]
  return (
    <article className="flex flex-col gap-4 rounded-3xl bg-card p-5 sm:p-6">
      <header className="flex items-center gap-3.5">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-[18px] bg-gold text-lg font-bold text-gold-foreground">{initials(client.name)}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl leading-tight font-bold break-words">{client.name}</h2>
          <p className="text-[13px] text-muted-foreground">{formatDisplayDocument(client.document)}</p>
        </div>
        <ClientEditDialog client={client} onSuccess={onChange} />
      </header>
      <dl className="grid grid-cols-3 gap-3">
        <Fact label="Banco" value={client.bank || "Não informado"} />
        <Fact label="Multa" value={formatRate(client.lateFeeRate)} />
        <Fact label="Juros ao mês" value={formatRate(client.monthlyInterestRate)} />
      </dl>
      <div><CopyPhone phone={client.phone} name={client.name} /></div>
      {client.contractEndDate && (
        <p className="text-sm text-muted-foreground">Contrato com a CP vence em <b className="text-foreground">{formatDate(client.contractEndDate)}</b></p>
      )}
      <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-muted p-4 sm:grid-cols-3">
        {month.map((m) => <Fact key={m.label} label={m.label} value={formatDisplayCurrency(m.value)} />)}
      </dl>
      <footer className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><Link href={`/payment-groups?client=${client.id}`}>{plural(contracts, "contrato", "contratos")}</Link></Button>
        <Button asChild variant="ghost"><Link href={`/reports?client=${client.id}`}>Relatório</Link></Button>
        <Button asChild variant="ghost"><Link href={`/clients/${client.id}/preview`}>Ver como o cliente</Link></Button>
      </footer>
    </article>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] font-semibold text-muted-foreground">{label}</dt>
      <dd className="font-bold break-words">{value}</dd>
    </div>
  )
}
