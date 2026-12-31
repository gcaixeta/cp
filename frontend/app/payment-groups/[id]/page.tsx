"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { CopyPhone } from "@/components/copy-phone"
import { LoadError, Page, PageHeader } from "@/components/page"
import { PaymentDetailsSheet } from "@/components/payment-details-sheet"
import { PaymentGroupCancelDialog } from "@/components/payment-group-cancel-dialog"
import { PaymentGroupEditDialog } from "@/components/payment-group-edit-dialog"
import { PaymentGroupRenegotiateDialog } from "@/components/payment-group-renegotiate-dialog"
import { PaymentStatusTag, StatusTag } from "@/components/payment-status"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { fetchPaymentGroup, type PaymentGroupDetails, type PaymentResponse } from "@/lib/api"
import { getContractStatus } from "@/lib/contracts"
import { formatDate } from "@/lib/dates"
import { formatDisplayCurrency, formatDisplayDocument, formatRate } from "@/lib/format"
import { getCurrentValue, getDateNotes, getSurcharge, isOpen, isPaid, plural } from "@/lib/payments"
import { useLoad } from "@/lib/use-load"
import { cn } from "@/lib/utils"

export default function ContractPage() {
  // useSearchParams needs a boundary to be prerendered
  return (
    <Suspense>
      <Contract />
    </Suspense>
  )
}

function Contract() {
  const id = Number(useParams<{ id: string }>().id)
  const { data, failed, reload } = useLoad(`contract ${id}`, () => fetchPaymentGroup(id))
  const params = useSearchParams()
  const router = useRouter()
  const [selected, setSelected] = useState<PaymentResponse | null>(null)

  const back = { href: "/payment-groups", label: "Contratos" }
  if (!data) {
    return (
      <Page>
        <PageHeader title="Contrato" back={back} />
        {failed
          ? <LoadError onRetry={reload}>Não foi possível carregar este contrato.</LoadError>
          : <p className="text-muted-foreground">Carregando...</p>}
      </Page>
    )
  }

  const { contract, payments } = data
  const handleChange = () => {
    // The dialogs opened by the address must not come back after a reload
    if (params.size > 0) router.replace(`/payment-groups/${id}`)
    void reload()
  }

  return (
    <Page>
      <PageHeader
        title={contract.payerName ?? `Contrato ${contract.id}`}
        description={contract.clientName}
        back={back}
      >
        <div className="flex flex-wrap gap-2">
          {contract.openInstallments > 0 && (
            <PaymentGroupRenegotiateDialog group={contract} defaultOpen={params.has("renegotiate")} onSuccess={handleChange} />
          )}
          <PaymentGroupEditDialog group={contract} onSuccess={handleChange} />
          {contract.futureInstallments > 0 && (
            <PaymentGroupCancelDialog details={data} defaultOpen={params.has("cancel")} onSuccess={handleChange} />
          )}
        </div>
      </PageHeader>

      <Balances details={data} />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
        <ContractData details={data} />
        <Installments payments={payments} onSelect={setSelected} />
      </div>

      <PaymentDetailsSheet payment={selected} clientName={contract.clientName} onClose={() => setSelected(null)} onChange={handleChange} />
    </Page>
  )
}

const toCents = (value: number) => Math.round(value * 100)

function Balances({ details: { contract, initialBalance, payments } }: { details: PaymentGroupDetails }) {
  const canceled = payments.filter((p) => p.paymentStatus === "CANCELED").reduce((sum, p) => sum + p.originalValue, 0)
  // Whatever changed the debt besides payments: late fee, interest, agreements and termination fee
  const adjustment = (toCents(contract.totalRemaining) + toCents(contract.totalPaid) + toCents(canceled) - toCents(initialBalance)) / 100
  const hasFee = payments.some((p) => p.terminationFee && p.paymentStatus !== "CANCELED")
  const hasAgreement = payments.some((p) => p.paymentStatus === "RENEGOTIATED")
  const original = payments.filter((p) => !p.terminationFee && (!p.agreement || p.paymentStatus === "RENEGOTIATED"))

  const items = [
    { label: "Saldo inicial do contrato", value: initialBalance, detail: hasAgreement ? "antes do acordo" : plural(original.length, "parcela", "parcelas") },
    { label: "Pago até hoje", value: contract.totalPaid, detail: `${contract.paidInstallments} de ${plural(contract.totalInstallments, "parcela paga", "parcelas pagas")}` },
    ...(adjustment !== 0
      ? [{
          label: adjustment < 0 ? "Desconto em acordo" : hasAgreement ? "Multa, juros e acordo" : "Multa e juros",
          value: Math.abs(adjustment),
          detail: adjustment < 0 ? "já descontados multa e juros" : hasFee ? "com a multa de rescisão" : "somados ao contrato",
        }]
      : []),
    ...(canceled > 0 ? [{ label: "Cancelado", value: canceled, detail: "deixou de ser cobrado" }] : []),
  ]

  return (
    <dl className="grid gap-px overflow-hidden rounded-3xl bg-border sm:grid-cols-2 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
      {items.map((item) => (
        <div key={item.label} className="bg-card p-5">
          <dt className="text-sm font-semibold text-muted-foreground">{item.label}</dt>
          <dd className="text-2xl font-bold">{formatDisplayCurrency(item.value)}</dd>
          <dd className="text-[13px] text-muted-foreground">{item.detail}</dd>
        </div>
      ))}
      <div className={cn("bg-gold p-5 text-gold-foreground", items.length % 2 === 0 && "sm:max-xl:col-span-2")}>
        <dt className="text-sm font-semibold">Saldo devedor restante</dt>
        <dd className="text-2xl font-bold">{formatDisplayCurrency(contract.totalRemaining)}</dd>
        <dd className="text-[13px]">com multa e juros até hoje</dd>
      </div>
    </dl>
  )
}

function ContractData({ details: { contract, payments } }: { details: PaymentGroupDetails }) {
  const { label, tone } = getContractStatus(contract)
  const installments = payments.filter((p) => !p.terminationFee && p.paymentStatus !== "RENEGOTIATED")
  const rows = [
    { label: "Pagador", value: contract.payerName ?? "Não informado" },
    { label: "CPF ou CNPJ", value: formatDisplayDocument(contract.payerDocument) },
    { label: "Cliente", value: contract.clientName },
    { label: "Código do contrato", value: contract.groupName },
    ...(installments.length > 0
      ? [
          { label: "Primeiro vencimento", value: formatDate(installments[0].dueDate) },
          { label: "Último vencimento", value: formatDate(installments[installments.length - 1].dueDate) },
        ]
      : []),
    { label: "Valor mensal", value: formatDisplayCurrency(contract.monthlyValue) },
    { label: "Multa por atraso", value: formatRate(contract.lateFeeRate) },
    { label: "Juros ao mês", value: formatRate(contract.monthlyInterestRate) },
    { label: "Observação", value: contract.observation || "Nenhuma" },
  ]

  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-card p-6 max-xl:order-last">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Dados do contrato</h2>
        <StatusTag tone={tone}>{label}</StatusTag>
      </div>
      <div>
        <p className="text-[13px] font-semibold text-muted-foreground">Contato</p>
        <CopyPhone phone={contract.payerPhone} name={contract.payerName ?? "pagador"} />
      </div>
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-1">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="text-[13px] font-semibold text-muted-foreground">{row.label}</dt>
            <dd className="font-bold break-words">{row.value}</dd>
          </div>
        ))}
      </dl>
      <Button asChild variant="outline" className="self-start">
        <Link href={`/whatsapp?client=${contract.clientId}&contract=${contract.id}`}>Ver mensagens</Link>
      </Button>
    </section>
  )
}

function Installments({ payments, onSelect }: { payments: PaymentResponse[]; onSelect: (payment: PaymentResponse) => void }) {
  const replaced = payments.filter((p) => p.paymentStatus === "RENEGOTIATED")
  const current = payments.filter((p) => p.paymentStatus !== "RENEGOTIATED")

  const renderRow = (p: PaymentResponse) => (
    <TableRow key={p.id} onClick={() => onSelect(p)} className={cn("cursor-pointer border-dashed border-white/30 hover:bg-white/10", !isOpen(p) && !isPaid(p) && "opacity-75")}>
      <TableCell className="py-3 font-bold text-gold">{p.terminationFee ? "Multa" : p.installmentNumber}</TableCell>
      <TableCell>
        <button
          type="button"
          className="min-h-8 underline-offset-4 hover:underline"
          aria-label={`Abrir parcela com vencimento em ${formatDate(p.dueDate)}`}
          onClick={(e) => { e.stopPropagation(); onSelect(p) }}
        >
          {formatDate(p.dueDate)}
        </button>
        <span className="block sm:hidden"><PaymentStatusTag payment={p} /></span>
        {getDateNotes(p).map((note) => <span key={note} className="block max-w-52 text-[13px] whitespace-normal text-[#CFD3EC]">{note}</span>)}
      </TableCell>
      <TableCell>
        {formatDisplayCurrency(p.originalValue)}
        {isOpen(p) && getSurcharge(p) > 0 && (
          <span className="block text-[13px] text-[#CFD3EC]">{formatDisplayCurrency(getCurrentValue(p))} com multa e juros</span>
        )}
        {isPaid(p) && p.paymentDate && <span className="block text-[13px] text-[#CFD3EC] sm:hidden">pago em {formatDate(p.paymentDate)}</span>}
      </TableCell>
      <TableCell className="max-sm:hidden">{p.paymentDate && formatDate(p.paymentDate)}</TableCell>
      <TableCell className="font-bold max-sm:hidden">{isPaid(p) && formatDisplayCurrency(getCurrentValue(p))}</TableCell>
      <TableCell className="max-sm:hidden"><PaymentStatusTag payment={p} /></TableCell>
    </TableRow>
  )

  return (
    <section className="rounded-3xl bg-primary p-4 text-primary-foreground sm:p-6">
      <h2 className="px-2 text-xl font-bold">Parcelas e pagamentos</h2>
      <Table className="mt-3 text-base">
        <TableHeader>
          <TableRow className="border-white/20 hover:bg-transparent">
            {["Nº", "Vencimento", "Valor", "Pago em", "Valor pago", "Situação"].map((head) => (
              <TableHead key={head} className={cn("text-sm font-semibold text-[#CFD3EC]", ["Pago em", "Valor pago", "Situação"].includes(head) && "max-sm:hidden")}>{head}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {current.map(renderRow)}
          {replaced.length > 0 && (
            <TableRow className="border-white/20 hover:bg-transparent">
              <TableCell colSpan={6} className="pt-6 font-bold">Trocadas pelo acordo</TableCell>
            </TableRow>
          )}
          {replaced.map(renderRow)}
        </TableBody>
      </Table>
    </section>
  )
}
