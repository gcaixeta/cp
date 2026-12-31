"use client"

import { useState } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { addMonths, format } from "date-fns"
import * as z from "zod"
import { Handshake, Loader2 } from "lucide-react"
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
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getServerErrorMessage, renegotiatePaymentGroup, type PaymentGroupListItem } from "@/lib/api"
import { formatDisplayCurrency, formatInputCurrency, formatInputPercentage } from "@/lib/format"

const MAX_INSTALLMENTS = 60

const today = () => format(new Date(), "yyyy-MM-dd")
const toCents = (value: string) => parseInt(value.replace(/\D/g, "") || "0", 10)

const toRate = (value: string) => parseInt(value.replace(/\D/g, "") || "0", 10) / 10000
const fromRate = (rate: number | null) => formatInputPercentage(String(Math.round((rate ?? 0) * 10000)))
const percentage = z.string().refine((value) => toRate(value) <= 1, "Use no máximo 100%")

const formSchema = z.object({
  total: z.string().refine((value) => toCents(value) > 0, "Informe o total"),
  installments: z.array(z.object({
    dueDate: z.string().min(1, "Informe a data").refine((date) => !date || date >= today(), "Use hoje ou uma data futura"),
    value: z.string().refine((value) => toCents(value) > 0, "Informe o valor"),
  })),
  lateFeeRate: percentage,
  monthlyInterestRate: percentage,
  reason: z.string().max(400, "Observação deve ter no máximo 400 caracteres"),
})

type FormValues = z.infer<typeof formSchema>

/** Equal values, with the leftover cents in the first one; monthly dates from the first */
function buildInstallments(count: number, totalCents: number, firstDate: string): FormValues["installments"] {
  const base = Math.floor(totalCents / count)
  const [year, month, day] = (firstDate || today()).split("-").map(Number)
  const first = new Date(year, month - 1, day)
  return Array.from({ length: count }, (_, i) => ({
    dueDate: i === 0 ? firstDate : format(addMonths(first, i), "yyyy-MM-dd"),
    value: formatInputCurrency(String(i === 0 ? totalCents - base * (count - 1) : base)),
  }))
}

interface PaymentGroupRenegotiateDialogProps {
  group: PaymentGroupListItem
  onSuccess: () => void
}

export function PaymentGroupRenegotiateDialog({ group, onSuccess }: PaymentGroupRenegotiateDialogProps) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const balanceCents = Math.round(group.totalRemaining * 100)

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { total: "", installments: [], lateFeeRate: "", monthlyInterestRate: "", reason: "" },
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
      form.reset({
        total: formatInputCurrency(String(balanceCents)),
        installments: buildInstallments(1, balanceCents, ""),
        lateFeeRate: fromRate(group.lateFeeRate),
        monthlyInterestRate: fromRate(group.monthlyInterestRate),
        reason: "",
      })
    }
    setOpen(next)
  }

  const handleCountChange = (count: string) => {
    replace(buildInstallments(Number(count), totalCents, form.getValues("installments.0.dueDate")))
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
        lateFeeRate: toRate(values.lateFeeRate),
        monthlyInterestRate: toRate(values.monthlyInterestRate),
        reason: values.reason.trim() || undefined,
      })
      setOpen(false)
      onSuccess()
    } catch (e) {
      console.error("Failed to renegotiate contract:", e)
      setError(getServerErrorMessage(e, "Erro ao renegociar. Por favor, tente novamente."))
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label="Renegociar contrato">
          <Handshake className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Renegociar contrato</DialogTitle>
          <DialogDescription>
            O acordo substitui todas as parcelas em aberto de {group.payerName ?? "este contrato"}. As antigas ficam no
            histórico como renegociadas.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <dl className="space-y-1 rounded-md border bg-muted/50 p-3 text-sm">
              <div className="flex justify-between">
                <dt>Devido hoje, com multa e juros</dt>
                <dd>{formatDisplayCurrency(group.totalOverdue)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>A vencer</dt>
                <dd>{formatDisplayCurrency(group.totalRemaining - group.totalOverdue)}</dd>
              </div>
              <div className="flex justify-between font-semibold">
                <dt>Saldo devedor</dt>
                <dd>{formatDisplayCurrency(group.totalRemaining)}</dd>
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
                      ? "Igual ao saldo devedor. Altere para dar desconto ou acréscimo."
                      : `${differenceCents > 0 ? "Acréscimo" : "Desconto"} de ${formatDisplayCurrency(Math.abs(differenceCents) / 100)} sobre o saldo devedor.`}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-2">
              <Label htmlFor="installment-count">Como fica o acordo</Label>
              <Select value={String(fields.length || 1)} onValueChange={handleCountChange}>
                <SelectTrigger id="installment-count" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: MAX_INSTALLMENTS }, (_, i) => i + 1).map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n === 1 ? "Parcela única" : `${n} parcelas`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {fields.map((item, index) => (
              <div key={item.id} className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name={`installments.${index}.dueDate`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{fields.length > 1 ? `${index + 1}º vencimento` : "Novo vencimento"}</FormLabel>
                      <FormControl>
                        <Input type="date" min={today()} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`installments.${index}.value`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Valor (R$)</FormLabel>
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

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="lateFeeRate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Multa por atraso (%)</FormLabel>
                    <FormControl>
                      <Input
                        inputMode="numeric"
                        {...field}
                        onChange={(e) => field.onChange(formatInputPercentage(e.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="monthlyInterestRate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Juros ao mês (%)</FormLabel>
                    <FormControl>
                      <Input
                        inputMode="numeric"
                        {...field}
                        onChange={(e) => field.onChange(formatInputPercentage(e.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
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

            {missingCents !== 0 && (
              <p className="text-sm text-destructive">
                {missingCents > 0
                  ? `Faltam ${formatDisplayCurrency(missingCents / 100)} para fechar o total do acordo.`
                  : `A soma passa ${formatDisplayCurrency(-missingCents / 100)} do total do acordo.`}
              </p>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>
                Voltar
              </Button>
              <Button type="submit" disabled={isSubmitting || missingCents !== 0}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Confirmar acordo
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
