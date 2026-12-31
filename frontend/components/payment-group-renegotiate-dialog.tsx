"use client"

import { useState } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { addMonths, format } from "date-fns"
import * as z from "zod"
import { Loader2, Minus, Plus } from "lucide-react"
import { toast } from "sonner"
import { DateField } from "@/components/date-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { getServerErrorMessage, renegotiatePaymentGroup, type PaymentGroupListItem } from "@/lib/api"
import { formatDisplayCurrency, formatInputCurrency, formatRate } from "@/lib/format"
import { todayIso } from "@/lib/dates"
import { plural } from "@/lib/payments"

const MAX_INSTALLMENTS = 60

const toCents = (value: string) => parseInt(value.replace(/\D/g, "") || "0", 10)

const formSchema = z.object({
  total: z.string().refine((value) => toCents(value) > 0, "Informe o total"),
  installments: z.array(z.object({
    dueDate: z.string().min(1, "Informe a data").refine((date) => !date || date >= todayIso(), "Use hoje ou uma data futura"),
    value: z.string().refine((value) => toCents(value) > 0, "Informe o valor"),
  })),
  reason: z.string().max(400, "Observação deve ter no máximo 400 caracteres"),
})

type FormValues = z.infer<typeof formSchema>

/** Equal values, with the leftover cents in the first one; monthly dates from the first */
function buildInstallments(count: number, totalCents: number, firstDate: string): FormValues["installments"] {
  const base = Math.floor(totalCents / count)
  const [year, month, day] = (firstDate || todayIso()).split("-").map(Number)
  const first = new Date(year, month - 1, day)
  return Array.from({ length: count }, (_, i) => ({
    dueDate: i === 0 ? firstDate : format(addMonths(first, i), "yyyy-MM-dd"),
    value: formatInputCurrency(String(i === 0 ? totalCents - base * (count - 1) : base)),
  }))
}

const initialValues = (balanceCents: number): FormValues => ({
  total: formatInputCurrency(String(balanceCents)),
  installments: buildInstallments(1, balanceCents, ""),
  reason: "",
})

interface PaymentGroupRenegotiateDialogProps {
  group: PaymentGroupListItem
  /** Opens as soon as the page loads */
  defaultOpen?: boolean
  onSuccess: () => void
}

export function PaymentGroupRenegotiateDialog({ group, defaultOpen = false, onSuccess }: PaymentGroupRenegotiateDialogProps) {
  const [open, setOpen] = useState(defaultOpen)
  const [error, setError] = useState<string | null>(null)
  const balanceCents = Math.round(group.totalRemaining * 100)

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: initialValues(balanceCents),
  })
  const { fields, replace } = useFieldArray({ control: form.control, name: "installments" })
  const installments = useWatch({ control: form.control, name: "installments" })
  const totalCents = toCents(useWatch({ control: form.control, name: "total" }))
  const differenceCents = totalCents - balanceCents
  const isSubmitting = form.formState.isSubmitting
  const missingCents = totalCents - installments.reduce((sum, i) => sum + toCents(i.value), 0)

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setError(null)
      form.reset(initialValues(balanceCents))
    }
    setOpen(next)
  }

  const handleCountChange = (count: number) => {
    replace(buildInstallments(count, totalCents, form.getValues("installments.0.dueDate")))
  }

  const handleTotalChange = (value: string) => {
    const cents = toCents(value)
    form.setValue("total", formatInputCurrency(String(cents)), { shouldValidate: form.formState.isSubmitted })
    // Keeps the dates already chosen
    buildInstallments(fields.length, cents, "").forEach((installment, index) => {
      form.setValue(`installments.${index}.value`, installment.value)
    })
  }

  const onSubmit = async (values: FormValues) => {
    setError(null)
    try {
      await renegotiatePaymentGroup(group.id, {
        totalValue: toCents(values.total) / 100,
        installments: values.installments.map((i) => ({ dueDate: i.dueDate, value: toCents(i.value) / 100 })),
        reason: values.reason.trim() || undefined,
      })
      setOpen(false)
      toast("Acordo registrado")
      onSuccess()
    } catch (e) {
      console.error("Failed to renegotiate contract:", e)
      setError(getServerErrorMessage(e, "Erro ao renegociar. Por favor, tente novamente."))
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>Renegociar</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Renegociar contrato</DialogTitle>
          <DialogDescription>
            {group.payerName}, {group.clientName}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <dl className="rounded-lg bg-muted px-4 py-2">
              <div className="flex items-center justify-between gap-3 py-2">
                <dt>Valor devido hoje<span className="block text-sm text-muted-foreground">o que já venceu, com multa e juros</span></dt>
                <dd className="font-bold">{formatDisplayCurrency(group.totalOverdue)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt>Saldo devedor restante<span className="block text-sm text-muted-foreground">o que ainda vai vencer</span></dt>
                <dd className="font-bold">{formatDisplayCurrency(group.totalRemaining - group.totalOverdue)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-input py-2 font-bold">
                <dt>Total devido</dt>
                <dd className="text-2xl">{formatDisplayCurrency(group.totalRemaining)}</dd>
              </div>
            </dl>

            <FormField
              control={form.control}
              name="total"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Total do acordo (R$)</FormLabel>
                  <FormControl>
                    <Input inputMode="numeric" {...field} onChange={(e) => handleTotalChange(e.target.value)} />
                  </FormControl>
                  <FormDescription>
                    {differenceCents === 0
                      ? "Igual ao total devido. Mude para dar desconto ou acréscimo."
                      : `${differenceCents > 0 ? "Acréscimo" : "Desconto"} de ${formatDisplayCurrency(Math.abs(differenceCents) / 100)} sobre o total devido.`}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div role="group" aria-label="Número de parcelas" className="flex items-center justify-between rounded-lg border-[1.5px] border-input p-1">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Menos parcelas" disabled={fields.length <= 1} onClick={() => handleCountChange(fields.length - 1)}>
                <Minus />
              </Button>
              <strong aria-live="polite">Em {plural(fields.length || 1, "parcela", "parcelas")}</strong>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Mais parcelas" disabled={fields.length >= MAX_INSTALLMENTS} onClick={() => handleCountChange(fields.length + 1)}>
                <Plus />
              </Button>
            </div>

            <div className="grid gap-2">
              <div aria-hidden className="grid grid-cols-[24px_minmax(0,1.2fr)_minmax(0,1fr)] gap-2.5 text-sm font-semibold">
                <span />
                <span>Vencimento</span>
                <span>Valor (R$)</span>
              </div>
              {fields.map((item, index) => (
                <div key={item.id} className="grid grid-cols-[24px_minmax(0,1.2fr)_minmax(0,1fr)] items-start gap-2.5">
                  <b className="pt-2.5">{index + 1}</b>
                  <DateField control={form.control} name={`installments.${index}.dueDate`} label={`${index + 1}º vencimento`} min={todayIso()} placeholder="Escolha" hideLabel />
                  <FormField
                    control={form.control}
                    name={`installments.${index}.value`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="sr-only">Valor da {index + 1}ª parcela</FormLabel>
                        <FormControl>
                          <Input
                            inputMode="numeric"
                            readOnly={fields.length === 1}
                            {...field}
                            onChange={(e) => field.onChange(formatInputCurrency(e.target.value || "0"))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              ))}
            </div>

            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observação do acordo (opcional)</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <p className="text-sm text-muted-foreground">
              As parcelas em aberto ficam no histórico como renegociadas, e as já pagas não mudam. A multa e os juros do contrato
              continuam valendo: {formatRate(group.lateFeeRate)} de multa e {formatRate(group.monthlyInterestRate)} de juros ao mês.
            </p>

            {missingCents !== 0 && (
              <p className="font-semibold text-destructive">
                {missingCents > 0
                  ? `Faltam ${formatDisplayCurrency(missingCents / 100)} para fechar o total do acordo.`
                  : `A soma passa ${formatDisplayCurrency(-missingCents / 100)} do total do acordo.`}
              </p>
            )}
            {error && <p role="alert" className="font-semibold text-destructive">{error}</p>}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>
                Voltar
              </Button>
              <Button type="submit" disabled={isSubmitting || missingCents !== 0}>
                {isSubmitting && <Loader2 className="animate-spin" />}
                Confirmar acordo
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
