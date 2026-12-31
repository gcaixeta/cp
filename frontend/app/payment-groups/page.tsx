"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Ban, Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { ClientFilter, SearchInput } from "@/components/filters"
import { LoadError, Page, PageHeader } from "@/components/page"
import { PaymentGroupEditDialog } from "@/components/payment-group-edit-dialog"
import { StatusTag } from "@/components/payment-status"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { deletePaymentGroup, fetchClients, fetchPaymentGroups, type PaymentGroupListItem } from "@/lib/api"
import { getContractStatus } from "@/lib/contracts"
import { formatDisplayCurrency } from "@/lib/format"
import { plural } from "@/lib/payments"
import { useLoad } from "@/lib/use-load"
import { normalizeText } from "@/lib/utils"

export default function ContractsPage() {
  // useSearchParams needs a boundary to be prerendered
  return (
    <Suspense>
      <Contracts />
    </Suspense>
  )
}

function Contracts() {
  const [client, setClient] = useState(useSearchParams().get("client") ?? "all")
  const [search, setSearch] = useState("")
  const { data: clients } = useLoad("clients", fetchClients)
  const { data, failed, loading, reload } = useLoad("contracts", () => fetchPaymentGroups())

  const term = normalizeText(search)
  const contracts = (data ?? [])
    .filter((c) => (client === "all" || String(c.clientId) === client) && normalizeText(c.payerName ?? "").includes(term))
    // Late ones first, then the ones still open, then by name
    .sort((a, b) =>
      Number(b.overdueInstallments > 0) - Number(a.overdueInstallments > 0) ||
      Number(b.openInstallments > 0) - Number(a.openInstallments > 0) ||
      (a.payerName ?? "").localeCompare(b.payerName ?? "")
    )

  return (
    <Page>
      <PageHeader title="Contratos">
        <Button asChild>
          <Link href="/payment-groups/new"><Plus />Novo contrato</Link>
        </Button>
      </PageHeader>

      <SearchInput label="Buscar pagador" value={search} onChange={setSearch} />
      {clients && <ClientFilter clients={clients} value={client} onChange={setClient} allLabel="Todos os clientes" />}

      {failed && <LoadError onRetry={reload}>Não foi possível carregar os contratos.</LoadError>}
      {loading && <p className="text-muted-foreground">Carregando...</p>}
      {data && contracts.length === 0 && (
        <div className="rounded-3xl bg-card p-6">
          <h2 className="text-xl font-bold">Nenhum contrato aqui</h2>
          <p className="text-muted-foreground">Mude os filtros ou crie um contrato novo.</p>
        </div>
      )}

      {contracts.length > 0 && (
        <>
          <div className="hidden rounded-3xl bg-card px-5 py-2 lg:block">
            <Table className="text-base">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Pagador</TableHead>
                  <TableHead>Parcelas pagas</TableHead>
                  <TableHead className="text-right">Mensal</TableHead>
                  <TableHead className="text-right">Pago</TableHead>
                  <TableHead className="text-right">Resta</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead><span className="sr-only">Ações</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contracts.map((c) => <ContractRow key={c.id} contract={c} onChange={reload} />)}
              </TableBody>
            </Table>
          </div>
          <ul className="grid gap-3 lg:hidden">
            {contracts.map((c) => <ContractCard key={c.id} contract={c} />)}
          </ul>
        </>
      )}
    </Page>
  )
}

const contractTitle = (c: PaymentGroupListItem) => c.payerName ?? `Contrato ${c.id}`

function Progress({ contract }: { contract: PaymentGroupListItem }) {
  const { paidInstallments: paid, totalInstallments: total } = contract
  return (
    <div>
      <div aria-hidden className="mb-1 h-2 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-primary" style={{ width: `${total > 0 ? (paid / total) * 100 : 0}%` }} />
      </div>
      <span className="text-[13px] text-muted-foreground">{paid} de {total}</span>
    </div>
  )
}

function ContractRow({ contract, onChange }: { contract: PaymentGroupListItem; onChange: () => void }) {
  const router = useRouter()
  const { label, tone } = getContractStatus(contract)
  const title = contractTitle(contract)

  return (
    <TableRow>
      <TableCell className="py-2.5 whitespace-normal">
        <Link href={`/payment-groups/${contract.id}`} className="group block min-h-11">
          <b className="block underline-offset-4 group-hover:underline">{title}</b>
          <span className="block text-[13px] text-muted-foreground">{contract.clientName}</span>
        </Link>
      </TableCell>
      <TableCell className="w-36"><Progress contract={contract} /></TableCell>
      <TableCell className="text-right">{formatDisplayCurrency(contract.monthlyValue)}</TableCell>
      <TableCell className="text-right">{formatDisplayCurrency(contract.totalPaid)}</TableCell>
      <TableCell className="text-right font-bold">{formatDisplayCurrency(contract.totalRemaining)}</TableCell>
      <TableCell><StatusTag tone={tone}>{label}</StatusTag></TableCell>
      <TableCell>
        <div className="flex justify-end">
          <PaymentGroupEditDialog
            group={contract}
            onSuccess={onChange}
            trigger={<Button variant="ghost" size="icon" title="Editar" aria-label={`Editar contrato de ${title}`}><Pencil /></Button>}
          />
          {contract.futureInstallments > 0 && (
            <Button
              variant="ghost"
              size="icon"
              title="Cancelar contrato"
              aria-label={`Cancelar contrato de ${title}`}
              onClick={() => router.push(`/payment-groups/${contract.id}?cancel=1`)}
            >
              <Ban />
            </Button>
          )}
          <ConfirmDialog
            trigger={<Button variant="ghost" size="icon" title="Excluir" aria-label={`Excluir contrato de ${title}`}><Trash2 /></Button>}
            title={`Excluir o contrato de ${title}?`}
            description="O contrato e todas as parcelas são apagados, inclusive as pagas, e os boletos em aberto são cancelados no banco. Não dá para desfazer. Para encerrar e manter o histórico, use Cancelar contrato."
            confirmLabel="Excluir contrato"
            destructive
            onConfirm={async () => { await deletePaymentGroup(contract.id); toast("Contrato excluído"); onChange() }}
          />
        </div>
      </TableCell>
    </TableRow>
  )
}

function ContractCard({ contract }: { contract: PaymentGroupListItem }) {
  const { label, tone } = getContractStatus(contract)
  return (
    <li>
      <Link href={`/payment-groups/${contract.id}`} className="grid gap-3 rounded-3xl bg-card p-5">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <b className="block">{contractTitle(contract)}</b>
            <span className="block text-[13px] text-muted-foreground">{contract.clientName}</span>
          </span>
          <StatusTag tone={tone}>{label}</StatusTag>
        </span>
        <Progress contract={contract} />
        <span className="flex justify-between gap-3">
          <span className="text-muted-foreground">Resta{contract.openInstallments > 0 && `, ${plural(contract.openInstallments, "cobrança", "cobranças")}`}</span>
          <b>{formatDisplayCurrency(contract.totalRemaining)}</b>
        </span>
      </Link>
    </li>
  )
}
