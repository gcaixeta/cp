"use client"

import { useState } from "react"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { CancelPaymentDialog } from "@/components/cancel-payment-dialog"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { CopyPhone } from "@/components/copy-phone"
import { DateField } from "@/components/date-field"
import { PaymentStatusTag } from "@/components/payment-status"
import { Button } from "@/components/ui/button"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import {
  fetchWhatsappMessages, getServerErrorMessage, reopenPayment, revertPaymentToPending, updatePayment, type PaymentResponse,
} from "@/lib/api"
import { addDaysIso, formatDate, formatInstant, todayIso } from "@/lib/dates"
import { formatDisplayCurrency, formatInputCurrency, parseInputCurrency, toInputCurrency } from "@/lib/format"
import { settlePayment } from "@/lib/payment-actions"
import { getCurrentValue, getDateNotes, getPaymentState, getSurcharge, installmentLabel, isOpen, isPaid } from "@/lib/payments"
import { useLoad } from "@/lib/use-load"

const CONTACT_DAYS = 90
const MAX_CONTACTS = 5

const formSchema = z.object({
  originalValue: z.string().refine((v) => parseInputCurrency(v) > 0, "Informe o valor"),
  dueDate: z.string().min(1, "Informe o vencimento"),
  paymentDate: z.string(),
  expectedPaymentDate: z.string(),
  observation: z.string().max(400, "Use no máximo 400 letras"),
})
type FormValues = z.infer<typeof formSchema>

interface PaymentDetailsSheetProps {
  payment: PaymentResponse | null
  clientName?: string
  onClose: () => void
  onChange: () => void
}

export function PaymentDetailsSheet({ payment, clientName, onClose, onChange }: PaymentDetailsSheetProps) {
  return (
    <Sheet open={payment !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-[540px]">
        {payment && (
          <Details key={payment.id} payment={payment} clientName={clientName} onDone={() => { onClose(); onChange() }} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function Details({ payment, clientName, onDone }: { payment: PaymentResponse; clientName?: string; onDone: () => void }) {
  const [settling, setSettling] = useState(false)
  const open = isOpen(payment)
  const closed = !open && !isPaid(payment)
  const surcharge = getSurcharge(payment)
  const notes = getDateNotes(payment)
  const undoesAgreement = payment.paymentStatus === "RENEGOTIATED"

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      originalValue: toInputCurrency(payment.originalValue),
      dueDate: payment.dueDate,
      paymentDate: payment.paymentDate ?? "",
      expectedPaymentDate: payment.expectedPaymentDate ?? "",
      observation: payment.observation ?? "",
    },
  })
  const saving = form.formState.isSubmitting

  const onSubmit = async (values: FormValues) => {
    try {
      await updatePayment(payment.id, {
        originalValue: parseInputCurrency(values.originalValue),
        dueDate: values.dueDate,
        paymentDate: values.paymentDate || undefined,
        observation: values.observation,
        expectedPaymentDate: values.expectedPaymentDate || undefined,
        clearExpectedPaymentDate: !values.expectedPaymentDate,
      })
      toast("Parcela atualizada")
      onDone()
    } catch (error) {
      console.error("Failed to update payment:", error)
      toast.error(getServerErrorMessage(error, "Não foi possível salvar. Tente de novo."))
    }
  }

  const settle = async () => {
    setSettling(true)
    await settlePayment(payment, onDone)
    setSettling(false)
  }

  return (
    <>
      <div className="flex flex-col px-6 pt-6 pr-14">
        <SheetTitle className="text-xl font-bold">{payment.payerName}</SheetTitle>
        <SheetDescription>{[clientName, installmentLabel(payment)].filter(Boolean).join(", ")}</SheetDescription>
        <div><CopyPhone phone={payment.payerPhone} name={payment.payerName} /></div>
      </div>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-4">
        <Button asChild variant="outline" className="self-start">
          <Link href={`/payment-groups/${payment.paymentGroupId}`}>Ver contrato completo</Link>
        </Button>

        <section className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-primary p-5 text-primary-foreground">
          <div>
            <p className="text-[32px] leading-tight font-bold tracking-tight">{formatDisplayCurrency(getCurrentValue(payment))}</p>
            <p>{open && getPaymentState(payment) !== "OVERDUE" ? "Vence" : "Venceu"} em {formatDate(payment.dueDate)}</p>
            {payment.paymentDate && <p>Pago em {formatDate(payment.paymentDate)}</p>}
            {notes.map((note) => <p key={note} className="text-sm text-white/80">{note}</p>)}
            {open && payment.expectedPaymentDate && (
              <p className="text-sm font-bold text-gold">Previsão {formatDate(payment.expectedPaymentDate)}</p>
            )}
          </div>
          <PaymentStatusTag payment={payment} />
          {surcharge > 0 && (
            <p className="basis-full text-sm text-white/80">
              Original {formatDisplayCurrency(payment.originalValue)} mais {formatDisplayCurrency(surcharge)} de multa e juros.
            </p>
          )}
        </section>

        {closed && (
          <p className="rounded-lg bg-muted p-4">
            {undoesAgreement ? "Renegociada" : "Cancelada"}
            {payment.closedAt && ` em ${formatDate(payment.closedAt)}`}
            {payment.closedReason && `: ${payment.closedReason}`}.
          </p>
        )}
        {payment.agreement && (
          <p className="rounded-lg bg-muted p-4">
            Acordo de {formatDate(payment.agreement.date)}: total devido de {formatDisplayCurrency(payment.agreement.balanceValue)},
            {" "}total acordado de {formatDisplayCurrency(payment.agreement.totalValue)}.
          </p>
        )}
        {payment.termination && (
          <p className="rounded-lg bg-muted p-4">
            Cancelamento de {formatDate(payment.termination.date)}: multa de rescisão de
            {" "}{(payment.termination.feeRate * 100).toLocaleString("pt-BR")}% sobre {formatDisplayCurrency(payment.termination.baseValue)},
            {" "}{formatDisplayCurrency(payment.termination.feeValue)}.
          </p>
        )}

        <Form {...form}>
          <form id="payment-form" onSubmit={form.handleSubmit(onSubmit)}>
            <fieldset disabled={closed} className="grid gap-4 sm:grid-cols-2 disabled:opacity-60">
              <FormField
                control={form.control}
                name="originalValue"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Valor original (R$)</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" {...field} onChange={(e) => field.onChange(formatInputCurrency(e.target.value || "0"))} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DateField control={form.control} name="dueDate" label="Vencimento" />
              <DateField control={form.control} name="paymentDate" label="Data de recebimento" placeholder="Aguardando" />
              <DateField control={form.control} name="expectedPaymentDate" label="Previsão de pagamento" placeholder="Sem previsão" clearable />
              <FormField
                control={form.control}
                name="observation"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Observações</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </fieldset>
          </form>
        </Form>

        <Contacts payment={payment} />

        <div className="flex flex-wrap gap-2">
          {open && (
            <>
              <Button asChild variant="outline"><Link href={`/payment-groups/${payment.paymentGroupId}?renegotiate=1`}>Renegociar contrato</Link></Button>
              <CancelPaymentDialog payment={payment} onSuccess={onDone} />
            </>
          )}
          {isPaid(payment) && (
            <ConfirmDialog
              trigger={<Button variant="outline">Desfazer pagamento</Button>}
              title="Desfazer pagamento?"
              description="A data de recebimento é removida, e a parcela volta a ficar em aberto."
              confirmLabel="Desfazer pagamento"
              onConfirm={async () => { await revertPaymentToPending(payment.id); toast("Pagamento desfeito"); onDone() }}
            />
          )}
          {closed && (
            <ConfirmDialog
              trigger={<Button variant="outline">{undoesAgreement ? "Desfazer acordo" : "Reabrir parcela"}</Button>}
              title={undoesAgreement ? "Desfazer acordo?" : payment.termination ? "Desfazer cancelamento?" : "Reabrir parcela?"}
              description={
                undoesAgreement
                  ? "O acordo inteiro é desfeito: as parcelas criadas por ele são excluídas, e todas as que ele substituiu voltam a ser cobradas."
                  : payment.termination
                    ? "O cancelamento inteiro é desfeito: a multa de rescisão é excluída, e todas as parcelas canceladas com ela voltam a ser cobradas."
                    : "A parcela volta a ser cobrada."
              }
              confirmLabel={undoesAgreement ? "Desfazer acordo" : "Reabrir"}
              onConfirm={async () => { await reopenPayment(payment.id); toast("Parcela reaberta"); onDone() }}
            />
          )}
        </div>
      </div>

      {!closed && (
        <div className="flex justify-end gap-2 border-t px-6 py-4">
          <Button type="submit" form="payment-form" variant={open ? "outline" : "default"} disabled={saving || settling}>
            {saving && <Loader2 className="animate-spin" />}
            Salvar
          </Button>
          {open && (
            <Button type="button" disabled={saving || settling} onClick={settle}>
              {settling && <Loader2 className="animate-spin" />}
              Dar baixa
            </Button>
          )}
        </div>
      )}
    </>
  )
}

const MESSAGE_STATUS = { SENT: "enviada", DELIVERED: "entregue", READ: "lida" } as const

function Contacts({ payment }: { payment: PaymentResponse }) {
  const today = todayIso()
  const { data, failed, loading } = useLoad(`contacts ${payment.id}`, () =>
    fetchWhatsappMessages(payment.clientId, {
      from: addDaysIso(today, -CONTACT_DAYS), to: today, paymentGroupId: payment.paymentGroupId, size: MAX_CONTACTS,
    })
  )

  return (
    <section>
      <h3 className="font-bold">Últimos contatos</h3>
      {loading && <p className="py-2 text-muted-foreground">Carregando...</p>}
      {failed && <p className="py-2 text-muted-foreground">Não foi possível carregar os contatos.</p>}
      {data?.items.length === 0 && <p className="py-2 text-muted-foreground">Nenhum contato nos últimos {CONTACT_DAYS} dias.</p>}
      <ul>
        {data?.items.map((m) => (
          <li key={m.id} className="border-t py-2 first:border-t-0">
            <b>{formatInstant(m.sentAt)}</b>{" "}
            {m.direction === "OUT" ? <>Mensagem enviada <span className="text-muted-foreground">({MESSAGE_STATUS[m.status]})</span></> : "O pagador respondeu"}
          </li>
        ))}
      </ul>
    </section>
  )
}
