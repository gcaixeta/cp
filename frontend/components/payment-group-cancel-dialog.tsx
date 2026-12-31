"use client"

import { useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { addDays, format } from "date-fns"
import * as z from "zod"
import { Ban, Loader2 } from "lucide-react"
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { cancelPaymentGroup, getServerErrorMessage, type PaymentGroupListItem } from "@/lib/api"
import { formatDisplayCurrency, formatInputPercentage } from "@/lib/format"

const today = () => format(new Date(), "yyyy-MM-dd")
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
    if (toBasisPoints(values.feeRate) > 0 && values.feeDueDate < today()) {
      ctx.addIssue({
        code: "custom",
        path: ["feeDueDate"],
        message: values.feeDueDate ? "Use hoje ou uma data futura" : "Informe o vencimento da multa",
      })
    }
  })

type FormValues = z.infer<ReturnType<typeof buildSchema>>

const EMPTY: FormValues = { overdue: "", feeRate: "", feeDueDate: "", reason: "" }

interface PaymentGroupCancelDialogProps {
  group: PaymentGroupListItem
  onSuccess: () => void
}

/** Cancels what is still to fall due. The user decides about the late installments and the termination fee */
export function PaymentGroupCancelDialog({ group, onSuccess }: PaymentGroupCancelDialogProps) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasOverdue = group.overdueInstallments > 0
  const canCharge = group.futureInstallments > 0

  const form = useForm<FormValues>({ resolver: zodResolver(buildSchema(hasOverdue)), defaultValues: EMPTY })
  const basisPoints = toBasisPoints(useWatch({ control: form.control, name: "feeRate" }))
  const feeCents = Math.round((Math.round(group.futureInstallmentsValue * 100) * basisPoints) / 10000)
  const isSubmitting = form.formState.isSubmitting

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setError(null)
      form.reset({ ...EMPTY, feeDueDate: format(addDays(new Date(), FEE_DUE_IN_DAYS), "yyyy-MM-dd") })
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
      onSuccess()
    } catch (e) {
      console.error("Failed to cancel contract:", e)
      setError(getServerErrorMessage(e, "Erro ao cancelar. Por favor, tente novamente."))
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label="Cancelar contrato">
          <Ban className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Cancelar contrato</DialogTitle>
          <DialogDescription>
            As parcelas a vencer são canceladas, e as já pagas continuam no histórico.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <dl className="space-y-1 rounded-md border bg-muted/50 p-3 text-sm">
              <div className="flex justify-between">
                <dt>A vencer ({group.futureInstallments})</dt>
                <dd>{formatDisplayCurrency(group.futureInstallmentsValue)}</dd>
              </div>
              {hasOverdue && (
                <div className="flex justify-between">
                  <dt>Atrasadas, com multa e juros ({group.overdueInstallments})</dt>
                  <dd>{formatDisplayCurrency(group.overdueInstallmentsValue)}</dd>
                </div>
              )}
            </dl>

            {hasOverdue && (
              <FormField
                control={form.control}
                name="overdue"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>O que fazer com as parcelas atrasadas?</FormLabel>
                    <FormControl>
                      <RadioGroup value={field.value} onValueChange={field.onChange}>
                        <FormItem className="flex items-center gap-2 space-y-0">
                          <FormControl>
                            <RadioGroupItem value="keep" />
                          </FormControl>
                          <FormLabel className="font-normal">Continuar cobrando</FormLabel>
                        </FormItem>
                        <FormItem className="flex items-center gap-2 space-y-0">
                          <FormControl>
                            <RadioGroupItem value="cancel" />
                          </FormControl>
                          <FormLabel className="font-normal">Cancelar também</FormLabel>
                        </FormItem>
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {canCharge && (
              <div className="grid grid-cols-2 items-start gap-4">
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
                      <FormDescription>
                        {basisPoints > 0
                          ? `${formatDisplayCurrency(feeCents / 100)} sobre o valor a vencer`
                          : "Opcional, sobre o valor a vencer"}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {basisPoints > 0 && (
                  <FormField
                    control={form.control}
                    name="feeDueDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Vencimento da multa</FormLabel>
                        <FormControl>
                          <Input type="date" min={today()} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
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
                    <Input placeholder="Ex.: desistência" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>
                Voltar
              </Button>
              <Button type="submit" variant="destructive" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Cancelar contrato
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
