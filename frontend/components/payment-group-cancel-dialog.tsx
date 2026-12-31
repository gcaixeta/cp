"use client"

import { useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Ban, Loader2 } from "lucide-react"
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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { cancelPaymentGroup, getServerErrorMessage, type PaymentGroupDetails } from "@/lib/api"
import { addDaysIso, formatDate, todayIso } from "@/lib/dates"
import { formatDisplayCurrency, formatInputPercentage } from "@/lib/format"
import { getCurrentValue, getPaymentState, plural } from "@/lib/payments"

/** Suggested due date of the fee, which the user can change */
const FEE_DUE_IN_DAYS = 15
/** Hundredths of a percent: "10,00" is 1000 */
const toBasisPoints = (value: string) => parseInt(value.replace(/\D/g, "") || "0", 10)

const buildSchema = (hasOverdue: boolean) =>
  z.object({
    overdue: z.enum(["", "keep", "cancel"]),
    feeRate: z.string().refine((value) => toBasisPoints(value) <= 10000, "Use no máximo 100%"),
    feeDueDate: z.string(),
    reason: z.string().max(400, "Motivo deve ter no máximo 400 caracteres"),
  }).superRefine((values, ctx) => {
    if (hasOverdue && !values.overdue) {
      ctx.addIssue({ code: "custom", path: ["overdue"], message: "Escolha o que fazer com as parcelas atrasadas" })
    }
    if (toBasisPoints(values.feeRate) > 0 && values.feeDueDate < todayIso()) {
      ctx.addIssue({
        code: "custom",
        path: ["feeDueDate"],
        message: values.feeDueDate ? "Use hoje ou uma data futura" : "Informe o vencimento da multa",
      })
    }
  })

type FormValues = z.infer<ReturnType<typeof buildSchema>>

const OVERDUE_CHOICES = [
  { value: "keep", label: "Continuar cobrando", detail: "Seguem na agenda, com multa e juros" },
  { value: "cancel", label: "Cancelar também", detail: "Deixam de ser cobradas e ficam no histórico" },
]

const initialValues = (): FormValues => ({
  overdue: "",
  feeRate: "",
  feeDueDate: addDaysIso(todayIso(), FEE_DUE_IN_DAYS),
  reason: "",
})

interface PaymentGroupCancelDialogProps {
  details: PaymentGroupDetails
  /** Opens as soon as the page loads */
  defaultOpen?: boolean
  onSuccess: () => void
}

/** Cancels what is still to fall due. The user decides about the late installments and the termination fee */
export function PaymentGroupCancelDialog({ details, defaultOpen = false, onSuccess }: PaymentGroupCancelDialogProps) {
  const { contract: group, payments } = details
  const [open, setOpen] = useState(defaultOpen)
  const [error, setError] = useState<string | null>(null)
  const hasOverdue = group.overdueInstallments > 0
  const overduePayments = payments.filter((p) => !p.terminationFee && getPaymentState(p) === "OVERDUE")
  const canCharge = group.futureInstallments > 0

  const form = useForm<FormValues>({ resolver: zodResolver(buildSchema(hasOverdue)), defaultValues: initialValues() })
  const basisPoints = toBasisPoints(useWatch({ control: form.control, name: "feeRate" }))
  const feeCents = Math.round((Math.round(group.futureInstallmentsValue * 100) * basisPoints) / 10000)
  const isSubmitting = form.formState.isSubmitting

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setError(null)
      form.reset(initialValues())
    }
    setOpen(next)
  }

  const onSubmit = async (values: FormValues) => {
    setError(null)
    const rate = toBasisPoints(values.feeRate)
    try {
      await cancelPaymentGroup(group.id, {
        reason: values.reason.trim() || undefined,
        cancelOverdue: hasOverdue ? values.overdue === "cancel" : undefined,
        terminationFeeRate: rate > 0 ? rate / 10000 : undefined,
        terminationFeeDueDate: rate > 0 ? values.feeDueDate : undefined,
      })
      setOpen(false)
      toast(rate > 0 ? `Contrato cancelado, com multa de ${formatDisplayCurrency(feeCents / 100)}` : "Contrato cancelado")
      onSuccess()
    } catch (e) {
      console.error("Failed to cancel contract:", e)
      setError(getServerErrorMessage(e, "Não foi possível cancelar. Tente de novo."))
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="text-destructive"><Ban />Cancelar contrato</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar contrato de {group.payerName}</DialogTitle>
          <DialogDescription>
            As parcelas a vencer são canceladas, e as já pagas continuam no histórico.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            <dl className="grid gap-2 rounded-lg bg-muted p-4">
              <div className="flex justify-between gap-3">
                <dt>{plural(group.futureInstallments, "parcela a vencer", "parcelas a vencer")}</dt>
                <dd className="font-bold">{formatDisplayCurrency(group.futureInstallmentsValue)}</dd>
              </div>
            </dl>

            {hasOverdue && (
              <section className="space-y-3">
                <h3 className="font-bold">
                  {plural(group.overdueInstallments, "parcela atrasada", "parcelas atrasadas")}, {formatDisplayCurrency(group.overdueInstallmentsValue)}
                </h3>
                <ul>
                  {overduePayments.map((p) => (
                    <li key={p.id} className="flex justify-between gap-3 py-1">
                      Venceu em {formatDate(p.dueDate)}
                      <b>{formatDisplayCurrency(getCurrentValue(p))}</b>
                    </li>
                  ))}
                </ul>
                <FormField
                  control={form.control}
                  name="overdue"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>O que fazer com o que está atrasado?</FormLabel>
                      <FormControl>
                        <RadioGroup value={field.value} onValueChange={field.onChange} className="gap-2">
                          {OVERDUE_CHOICES.map((choice) => (
                            <Label
                              key={choice.value}
                              className="flex cursor-pointer items-start gap-3 rounded-lg border-[1.5px] border-input p-3.5 hover:bg-muted has-data-[state=checked]:border-foreground has-data-[state=checked]:bg-muted"
                            >
                              <RadioGroupItem value={choice.value} className="mt-0.5" />
                              <span>
                                <b className="block text-base">{choice.label}</b>
                                <span className="leading-snug font-normal text-muted-foreground">{choice.detail}</span>
                              </span>
                            </Label>
                          ))}
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </section>
            )}

            {canCharge && (
              <div className="space-y-3">
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="feeRate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Multa de rescisão (%)</FormLabel>
                        <FormControl>
                          <Input
                            inputMode="numeric"
                            placeholder="Sem multa"
                            {...field}
                            onChange={(e) => field.onChange(formatInputPercentage(e.target.value))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {basisPoints > 0 && <DateField control={form.control} name="feeDueDate" label="Vencimento da multa" min={todayIso()} />}
                </div>
                <p className="text-sm text-muted-foreground">
                  Calculada sobre {formatDisplayCurrency(group.futureInstallmentsValue)}, a soma das parcelas a vencer.
                </p>
                {basisPoints > 0 && (
                  <p role="status" className="flex items-center justify-between gap-3 rounded-lg bg-muted p-4">
                    Valor da multa
                    <strong className="text-2xl">{formatDisplayCurrency(feeCents / 100)}</strong>
                  </p>
                )}
              </div>
            )}

            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Motivo (opcional)</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {error && <p role="alert" className="font-semibold text-destructive">{error}</p>}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>
                Voltar
              </Button>
              <Button type="submit" variant="destructive" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="animate-spin" />}
                Cancelar contrato
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
